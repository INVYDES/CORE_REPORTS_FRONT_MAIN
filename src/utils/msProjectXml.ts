/**
 * Utilidad para importar, generar plantilla de ejemplo y exportar cronogramas
 * en formato XML estándar de Microsoft Project (MSPDI - schemas.microsoft.com/project).
 */

export interface MsProjectImportedTask {
  uid: string
  outlineNumber: string
  fase: string
  include: boolean
  asunto: string
  descripcion: string
  categoria: 'preventivo' | 'correctivo' | 'instalacion' | 'mejora' | 'diagnostico'
  prioridad: 'Alta' | 'Media' | 'Baja'
  fechaAsignacion: string // YYYY-MM-DDTHH:mm
  fechaVencimiento: string // YYYY-MM-DDTHH:mm
  usuarioAsignadoId: number | ''
  areaId: number | null
  contratoId: number | null
  partidaNumero: number | null
  solicitante: string
  recursoOriginal: string
}

export interface MsProjectExportItem {
  folio: string
  tipo: 'Reporte' | 'Servicio' | 'Ticket'
  titulo: string
  descripcion?: string
  estatus: string
  fechaInicio: string // YYYY-MM-DD o ISO
  fechaFin?: string
  prioridad?: string
  responsable?: string
  area?: string
}

const normalizeText = (v: string) =>
  String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

const escapeXml = (s: string) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

const toLocalDatetimeInput = (isoOrStr: string): string => {
  const s = String(isoOrStr || '').trim()
  if (!s) return ''
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/)
  if (m) return `${m[1]}T${m[2]}`
  const d = s.match(/^(\d{4}-\d{2}-\d{2})/)
  if (d) return `${d[1]}T09:00`
  return ''
}

const toMsProjectIso = (dateOrIso: string, defaultHour = '09:00:00'): string => {
  const s = String(dateOrIso || '').trim()
  if (!s) return `${new Date().toISOString().slice(0, 10)}T${defaultHour}`
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/)
  if (m) return `${m[1]}T${m[2]}:${m[3] || '00'}`
  const d = s.match(/^(\d{4}-\d{2}-\d{2})/)
  if (d) return `${d[1]}T${defaultHour}`
  return `${new Date().toISOString().slice(0, 10)}T${defaultHour}`
}

const textOf = (parent: Element, tagName: string): string => {
  const el = parent.getElementsByTagName(tagName)[0]
  return el?.textContent?.trim() || ''
}

const detectCategoria = (
  rawCat: string,
  title: string,
  notes: string
): MsProjectImportedTask['categoria'] => {
  const hay = normalizeText(`${rawCat} ${title} ${notes}`)
  if (hay.includes('correctiv') || hay.includes('falla') || hay.includes('reparac')) return 'correctivo'
  if (hay.includes('instalac') || hay.includes('montaje')) return 'instalacion'
  if (hay.includes('mejor') || hay.includes('actualiz')) return 'mejora'
  if (hay.includes('diagnostic') || hay.includes('inspecc') || hay.includes('revision')) return 'diagnostico'
  return 'preventivo'
}

const mapPriority = (raw: string): 'Alta' | 'Media' | 'Baja' => {
  const n = Number(raw)
  if (!Number.isFinite(n) || raw === '') return 'Media'
  if (n >= 700) return 'Alta'
  if (n < 400) return 'Baja'
  return 'Media'
}

export function parseMsProjectXml(
  xmlText: string,
  catalogs: {
    techs: Array<{ idUsuario: number; nombre: string; apellidos?: string; email?: string }>
    areas: Array<{ idSubdependencia: number; nombre: string }>
    contratos: Array<{ id: number; numero?: string; tipo?: string; cantidad_partidas?: number }>
  }
): MsProjectImportedTask[] {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('El archivo XML no es válido o está dañado.')
  }

  // 1. Definiciones de ExtendedAttributes (FieldID -> Alias/FieldName)
  const attrDefs = new Map<string, string>()
  for (const ea of Array.from(doc.getElementsByTagName('ExtendedAttribute'))) {
    if (ea.parentElement?.tagName === 'ExtendedAttributes') {
      const fid = textOf(ea, 'FieldID')
      const alias = textOf(ea, 'Alias') || textOf(ea, 'FieldName')
      if (fid && alias) attrDefs.set(fid, normalizeText(alias))
    }
  }

  // 2. Recursos (UID -> nombre/email)
  const resources = new Map<string, { name: string; email: string }>()
  for (const res of Array.from(doc.getElementsByTagName('Resource'))) {
    if (res.parentElement?.tagName !== 'Resources') continue
    const uid = textOf(res, 'UID')
    const name = textOf(res, 'Name')
    const email = textOf(res, 'EmailAddress')
    if (uid && uid !== '0' && (name || email)) {
      resources.set(uid, { name, email })
    }
  }

  // 3. Asignaciones (TaskUID -> primer ResourceUID)
  const taskResourceMap = new Map<string, string[]>()
  for (const asg of Array.from(doc.getElementsByTagName('Assignment'))) {
    if (asg.parentElement?.tagName !== 'Assignments') continue
    const tUid = textOf(asg, 'TaskUID')
    const rUid = textOf(asg, 'ResourceUID')
    if (tUid && rUid) {
      const arr = taskResourceMap.get(tUid) || []
      arr.push(rUid)
      taskResourceMap.set(tUid, arr)
    }
  }

  // 4. Tareas (ignorar raíz UID=0 y tareas resumen Summary=1, conservando nombre de fase)
  const phasesByOutline = new Map<string, string>()
  const result: MsProjectImportedTask[] = []

  for (const task of Array.from(doc.getElementsByTagName('Task'))) {
    if (task.parentElement?.tagName !== 'Tasks') continue
    const uid = textOf(task, 'UID')
    const id = textOf(task, 'ID')
    const name = textOf(task, 'Name')
    if (!name || uid === '0' || id === '0') continue

    const summary = textOf(task, 'Summary') === '1'
    const outline = textOf(task, 'OutlineNumber')

    if (summary) {
      if (outline) phasesByOutline.set(outline, name)
      continue
    }

    // Buscar fase padre por OutlineNumber (ej. "1.2.3" -> "1.2" o "1")
    let fase = ''
    if (outline && outline.includes('.')) {
      const parts = outline.split('.')
      while (parts.length > 1) {
        parts.pop()
        const parentOutline = parts.join('.')
        if (phasesByOutline.has(parentOutline)) {
          fase = phasesByOutline.get(parentOutline) || ''
          break
        }
      }
    }

    const notes = textOf(task, 'Notes')
    const startRaw = textOf(task, 'Start')
    const finishRaw = textOf(task, 'Finish')
    const priorityRaw = textOf(task, 'Priority')

    // Leer ExtendedAttributes de la tarea (FieldID estándar o alias)
    let extCat = ''
    let extArea = ''
    let extContrato = ''
    let extPartida = ''
    let extSolicitante = ''

    for (const ea of Array.from(task.children)) {
      if (ea.tagName !== 'ExtendedAttribute') continue
      const fid = textOf(ea, 'FieldID')
      const val = textOf(ea, 'Value')
      if (!val) continue
      const label = attrDefs.get(fid) || ''
      if (fid === '188743731' || label.includes('categ')) extCat = val
      else if (fid === '188743734' || label.includes('area') || label.includes('sucursal')) extArea = val
      else if (fid === '188743737' || label.includes('contrat') || label.includes('oc') || label.includes('ot')) extContrato = val
      else if (fid === '188743767' || label.includes('partid')) extPartida = val
      else if (fid === '188743740' || label.includes('solicit')) extSolicitante = val
    }

    // Match técnico desde <Assignment>
    const assignedResourceUids = taskResourceMap.get(uid) || []
    let matchedTechId: number | '' = ''
    let recursoOriginal = ''
    for (const rUid of assignedResourceUids) {
      const res = resources.get(rUid)
      if (!res) continue
      if (!recursoOriginal) recursoOriginal = res.name || res.email
      const rName = normalizeText(res.name)
      const rEmail = normalizeText(res.email)
      const found = catalogs.techs.find(t => {
        const full = normalizeText(`${t.nombre} ${t.apellidos || ''}`)
        const mail = normalizeText(t.email || '')
        return (rEmail && mail && mail === rEmail) || (rName && (full === rName || full.includes(rName) || rName.includes(full)))
      })
      if (found) {
        matchedTechId = found.idUsuario
        break
      }
    }

    // Match Área
    let matchedAreaId: number | null = null
    if (extArea) {
      const normArea = normalizeText(extArea)
      const foundArea = catalogs.areas.find(a => {
        const an = normalizeText(a.nombre)
        return an === normArea || an.includes(normArea) || normArea.includes(an)
      })
      if (foundArea) matchedAreaId = foundArea.idSubdependencia
    }

    // Match Contrato + Partida
    let matchedContratoId: number | null = null
    if (extContrato) {
      const normCon = normalizeText(extContrato)
      const foundCon = catalogs.contratos.find(c => {
        const cn = normalizeText(c.numero || '')
        return cn !== '' && (cn === normCon || cn.includes(normCon) || normCon.includes(cn))
      })
      if (foundCon) matchedContratoId = foundCon.id
    }
    const parsedPartida = Number(extPartida)
    const partidaNumero = Number.isFinite(parsedPartida) && parsedPartida >= 1 ? Math.floor(parsedPartida) : null

    const fullDesc = [fase ? `Fase: ${fase}` : '', notes].filter(Boolean).join('\n')

    result.push({
      uid,
      outlineNumber: outline,
      fase,
      include: true,
      asunto: name.slice(0, 200),
      descripcion: fullDesc,
      categoria: detectCategoria(extCat, name, notes),
      prioridad: mapPriority(priorityRaw),
      fechaAsignacion: toLocalDatetimeInput(startRaw),
      fechaVencimiento: toLocalDatetimeInput(finishRaw || startRaw),
      usuarioAsignadoId: matchedTechId,
      areaId: matchedAreaId,
      contratoId: matchedContratoId,
      partidaNumero,
      solicitante: extSolicitante,
      recursoOriginal,
    })
  }

  return result
}

export function buildSampleMsProjectXml(): string {
  const hoy = new Date()
  const y = hoy.getFullYear()
  const m = String(hoy.getMonth() + 1).padStart(2, '0')
  const d1 = String(Math.min(28, hoy.getDate() + 1)).padStart(2, '0')
  const d2 = String(Math.min(28, hoy.getDate() + 2)).padStart(2, '0')
  const d3 = String(Math.min(28, hoy.getDate() + 4)).padStart(2, '0')
  const created = `${y}-${m}-${String(hoy.getDate()).padStart(2, '0')}T09:00:00`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>Programa_Trabajo_Ejemplo_coreReports.xml</Name>
  <Title>Programa de Mantenimiento Ejemplo</Title>
  <CreationDate>${created}</CreationDate>
  <StartDate>${y}-${m}-${d1}T08:00:00</StartDate>
  <ScheduleFromStart>1</ScheduleFromStart>
  <ExtendedAttributes>
    <ExtendedAttribute>
      <FieldID>188743731</FieldID>
      <FieldName>Text1</FieldName>
      <Alias>Categoría</Alias>
    </ExtendedAttribute>
    <ExtendedAttribute>
      <FieldID>188743734</FieldID>
      <FieldName>Text2</FieldName>
      <Alias>Área</Alias>
    </ExtendedAttribute>
    <ExtendedAttribute>
      <FieldID>188743737</FieldID>
      <FieldName>Text3</FieldName>
      <Alias>Contrato</Alias>
    </ExtendedAttribute>
    <ExtendedAttribute>
      <FieldID>188743767</FieldID>
      <FieldName>Number1</FieldName>
      <Alias>Partida</Alias>
    </ExtendedAttribute>
    <ExtendedAttribute>
      <FieldID>188743740</FieldID>
      <FieldName>Text4</FieldName>
      <Alias>Solicitante</Alias>
    </ExtendedAttribute>
  </ExtendedAttributes>
  <Tasks>
    <Task>
      <UID>0</UID>
      <ID>0</ID>
      <Name>Programa de Trabajo Ejemplo</Name>
      <OutlineLevel>0</OutlineLevel>
      <Summary>1</Summary>
      <Start>${y}-${m}-${d1}T08:00:00</Start>
      <Finish>${y}-${m}-${d3}T18:00:00</Finish>
    </Task>
    <Task>
      <UID>1</UID>
      <ID>1</ID>
      <Name>Fase 1 - Mantenimiento Preventivo HVAC</Name>
      <OutlineNumber>1</OutlineNumber>
      <OutlineLevel>1</OutlineLevel>
      <Summary>1</Summary>
      <Start>${y}-${m}-${d1}T08:00:00</Start>
      <Finish>${y}-${m}-${d2}T18:00:00</Finish>
    </Task>
    <Task>
      <UID>2</UID>
      <ID>2</ID>
      <Name>Limpieza de filtros y condensadores Unidad 1</Name>
      <OutlineNumber>1.1</OutlineNumber>
      <OutlineLevel>2</OutlineLevel>
      <Summary>0</Summary>
      <Priority>750</Priority>
      <Start>${y}-${m}-${d1}T09:00:00</Start>
      <Finish>${y}-${m}-${d1}T13:00:00</Finish>
      <Notes>Revisar presión de refrigerante, amperaje de compresor y limpiar serpentín.</Notes>
      <ExtendedAttribute><FieldID>188743731</FieldID><Value>preventivo</Value></ExtendedAttribute>
      <ExtendedAttribute><FieldID>188743734</FieldID><Value>Área General</Value></ExtendedAttribute>
      <ExtendedAttribute><FieldID>188743740</FieldID><Value>Gerencia de Mantenimiento</Value></ExtendedAttribute>
    </Task>
    <Task>
      <UID>3</UID>
      <ID>3</ID>
      <Name>Revisión eléctrica de tablero principal</Name>
      <OutlineNumber>1.2</OutlineNumber>
      <OutlineLevel>2</OutlineLevel>
      <Summary>0</Summary>
      <Priority>500</Priority>
      <Start>${y}-${m}-${d2}T09:00:00</Start>
      <Finish>${y}-${m}-${d2}T17:00:00</Finish>
      <Notes>Termografía en interruptores termomagnéticos y reapriete de bornes.</Notes>
      <ExtendedAttribute><FieldID>188743731</FieldID><Value>diagnostico</Value></ExtendedAttribute>
      <ExtendedAttribute><FieldID>188743734</FieldID><Value>Subestación</Value></ExtendedAttribute>
    </Task>
    <Task>
      <UID>4</UID>
      <ID>4</ID>
      <Name>Instalación de sensor de temperatura en cuarto frío</Name>
      <OutlineNumber>2</OutlineNumber>
      <OutlineLevel>1</OutlineLevel>
      <Summary>0</Summary>
      <Priority>300</Priority>
      <Start>${y}-${m}-${d3}T10:00:00</Start>
      <Finish>${y}-${m}-${d3}T16:00:00</Finish>
      <Notes>Calibrar rango -5°C a 10°C y validar alarma en tablero.</Notes>
      <ExtendedAttribute><FieldID>188743731</FieldID><Value>instalacion</Value></ExtendedAttribute>
    </Task>
  </Tasks>
  <Resources>
    <Resource>
      <UID>1</UID>
      <ID>1</ID>
      <Name>Técnico Asignado</Name>
    </Resource>
  </Resources>
  <Assignments>
    <Assignment>
      <UID>1</UID>
      <TaskUID>2</TaskUID>
      <ResourceUID>1</ResourceUID>
    </Assignment>
  </Assignments>
</Project>
`
}

export function buildHistoryMsProjectXml(options: {
  projectName: string
  startDate: string
  endDate: string
  items: MsProjectExportItem[]
}): string {
  const { projectName, startDate, endDate, items } = options
  const created = `${new Date().toISOString().slice(0, 19)}`

  // Recursos únicos
  const resourceMap = new Map<string, number>()
  const resourceXml: string[] = []
  let resUid = 1
  for (const item of items) {
    const resp = (item.responsable || '').trim()
    if (resp && !resourceMap.has(resp)) {
      resourceMap.set(resp, resUid)
      resourceXml.push(`    <Resource>
      <UID>${resUid}</UID>
      <ID>${resUid}</ID>
      <Name>${escapeXml(resp)}</Name>
    </Resource>`)
      resUid++
    }
  }

  const tasksXml: string[] = [
    `    <Task>
      <UID>0</UID>
      <ID>0</ID>
      <Name>${escapeXml(projectName)}</Name>
      <OutlineLevel>0</OutlineLevel>
      <Summary>1</Summary>
      <Start>${toMsProjectIso(startDate, '08:00:00')}</Start>
      <Finish>${toMsProjectIso(endDate, '18:00:00')}</Finish>
    </Task>`,
  ]
  const assignmentsXml: string[] = []

  let taskUid = 1
  let asgUid = 1
  for (const item of items) {
    const st = normalizeText(item.estatus)
    const pct =
      st.includes('finaliz') || st.includes('realiz') || st.includes('resuelt') || st.includes('cerrad')
        ? 100
        : st.includes('proceso') || st.includes('progreso') || st.includes('parcial')
          ? 50
          : 0

    const pr = normalizeText(item.prioridad || '')
    const priorityNum = pr.includes('alta') ? 800 : pr.includes('baja') ? 300 : 500
    const startIso = toMsProjectIso(item.fechaInicio, '09:00:00')
    const finishIso = toMsProjectIso(item.fechaFin || item.fechaInicio, '18:00:00')

    const notesParts = [
      `Tipo: ${item.tipo}`,
      `Folio: ${item.folio}`,
      `Estatus: ${item.estatus}`,
      item.area ? `Área: ${item.area}` : '',
      item.descripcion ? `Detalle: ${item.descripcion}` : '',
    ].filter(Boolean)

    tasksXml.push(`    <Task>
      <UID>${taskUid}</UID>
      <ID>${taskUid}</ID>
      <Name>${escapeXml(`[${item.folio}] ${item.titulo}`.slice(0, 200))}</Name>
      <OutlineNumber>${taskUid}</OutlineNumber>
      <OutlineLevel>1</OutlineLevel>
      <Summary>0</Summary>
      <Priority>${priorityNum}</Priority>
      <PercentComplete>${pct}</PercentComplete>
      <Start>${startIso}</Start>
      <Finish>${finishIso}</Finish>
      <Notes>${escapeXml(notesParts.join('\n'))}</Notes>
    </Task>`)

    const resp = (item.responsable || '').trim()
    if (resp && resourceMap.has(resp)) {
      assignmentsXml.push(`    <Assignment>
      <UID>${asgUid}</UID>
      <TaskUID>${taskUid}</TaskUID>
      <ResourceUID>${resourceMap.get(resp)}</ResourceUID>
    </Assignment>`)
      asgUid++
    }

    taskUid++
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${escapeXml(projectName)}</Name>
  <Title>${escapeXml(projectName)}</Title>
  <CreationDate>${created}</CreationDate>
  <StartDate>${toMsProjectIso(startDate, '08:00:00')}</StartDate>
  <ScheduleFromStart>1</ScheduleFromStart>
  <Tasks>
${tasksXml.join('\n')}
  </Tasks>
  <Resources>
${resourceXml.join('\n')}
  </Resources>
  <Assignments>
${assignmentsXml.join('\n')}
  </Assignments>
</Project>
`
}

export function downloadXmlFile(xmlContent: string, filename: string): void {
  const blob = new Blob([xmlContent], { type: 'application/xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

