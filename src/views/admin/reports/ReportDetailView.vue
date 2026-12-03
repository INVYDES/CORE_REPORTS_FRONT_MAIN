<script setup lang="ts">
  // Escapa texto para HTML, incluido dentro de atributos (src="...").
  const escapeHtml = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  import { ref, onMounted, reactive, computed, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useToast } from 'vue-toastification'
  import {
    ArrowLeft,
    User,
    Calendar,
    Clock,
    CheckCircle2,
    FileText,
    Wrench,
    Building2,
    Eye,
    Mail,
    Send,
    X,
  } from 'lucide-vue-next'

  // Import Data
  import client from '../../../api/client'
  import { getAllPages } from '../../../api/paginate'
  import { downloadBlob } from '../../../utils/download'
  import {
    packReportDesarrollo,
    unpackReportDesarrollo,
    formatLocalDateTime,
    formatLocalDateShort,
    parseLocalDate,
    toInputDatetimeLocal,
    calcNetHoursText,
    calcDragHoursText,
    type ReportExtraMeta,
  } from '../../../utils/reportMeta'
  import { toMysqlDatetime } from '../../../api/mapper'
  import { Upload, Trash2, Plus, Pencil } from 'lucide-vue-next'
  import EvidenceImageEditorModal from '../../../components/shared/EvidenceImageEditorModal.vue'

  // Pinia store
  import { useAuthStore } from '../../../stores/authStore'
  import { storeToRefs } from 'pinia'

  const authStore = useAuthStore()
  const { currentUser } = storeToRefs(authStore)


  const route = useRoute()
  const router = useRouter()
  const toast = useToast()

  const goBack = () => {
    router.back()
  }

  const reportId = Number(route.params.id)
  const report = ref<any>(null)
  const reportExtraMeta = ref<ReportExtraMeta>({})
  const users = ref<any[]>([])
  const areas = ref<any[]>([])

  const fileNameFromUrl = (url: string) => {
    if (!url) return ''
    try {
      const path = new URL(url, window.location.origin).pathname
      const name = decodeURIComponent(path.split('/').pop() || '')
      return name
    } catch {
      return url.split('/').pop() || ''
    }
  }

  const isImageEvidence = (item: any) =>
    String(item.tipoArchivo || '').startsWith('image/') ||
    /\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(String(item.url || ''))

  const tipoLabel = (code: string) =>
    (({ ticket: 'Ticket', servicio: 'Servicio Programado', libre: 'Libre' }) as any)[code] || code
  const catLabel = (code: string) =>
    (
      ({
        preventivo: 'Mantenimiento Preventivo',
        correctivo: 'Mantenimiento Correctivo',
        instalacion: 'Instalación',
        mejora: 'Mejora',
        diagnostico: 'Diagnóstico',
      }) as any
    )[code] || code
  const estatusLabel = (code: string) =>
    (
      ({
        finalizado: 'Cerrado / Trabajo Finalizado',
        abierto: 'Abierto / Trabajo Parcial',
        parcial: 'Abierto / Trabajo Parcial',
        descartado: 'Descartado / Cancelado',
      }) as any
    )[code] || code

  const applyReport = (raw: any) => {
    if (!raw) {
      report.value = null
      return
    }
    const dep =
      (currentUser.value as any)?.dependencia_id ?? (currentUser.value as any)?.idDependencia
    if (raw.dependencia_id !== undefined && dep !== undefined && Number(raw.dependencia_id) !== Number(dep)) {
      console.warn('Advertencia de dependencia:', raw.dependencia_id, 'vs usuario:', dep)
    }
    const origen = raw.ticket || raw.servicio || null
    const unpacked = unpackReportDesarrollo(raw.desarrollo || '')
    reportExtraMeta.value = unpacked.meta || {}
    const dbMateriales = (raw.materiales || []).map((m: any) => ({
      idItem: m.id,
      material: m.material?.nombre || m.nombre || 'Material',
      cantidad: Number(m.cantidad) || 1,
      unidad: m.material?.unidad_base || m.unidad || 'pza',
    }))
    const metaMateriales = (unpacked.meta.materiales || []).map((m, idx) => ({
      idItem: idx + 1,
      material: m.material || 'Material',
      cantidad: Number(m.cantidad) || 1,
      unidad: m.unidad || 'pza',
    }))

    report.value = {
      id: raw.id,
      idReporte: raw.id,
      folio: raw.folio,
      idDependencia: raw.dependencia_id,
      idSubdependencia: raw.area_id ?? undefined,
      creadoPor: raw.creado_por,
      creadorNombre: raw.creador
        ? `${raw.creador.nombre || ''} ${raw.creador.apellidos || ''}`.trim()
        : '',
      responsableNombre: raw.responsable
        ? `${raw.responsable.nombre || ''} ${raw.responsable.apellidos || ''}`.trim()
        : '',
      tipoReporte: tipoLabel(raw.tipo),
      origenDatosId: raw.ticket_id ?? raw.servicio_id ?? null,
      originFolio: origen?.folio || '',
      originAsunto: origen?.asunto || '',
      categoria: catLabel(raw.categoria),
      fechaElaboracion: raw.fecha_inicio,
      fechaHoraInicio: raw.fecha_inicio,
      fechaHoraFin: raw.fecha_fin,
      esEnTercero:
        typeof unpacked.meta.esEnTercero === 'boolean'
          ? unpacked.meta.esEnTercero
          : Boolean(raw.hora_salida || raw.hora_llegada || raw.hora_regreso),
      horaSalidaBase: raw.hora_salida,
      horaLlegadaSitio: raw.hora_llegada,
      horaRegresoABase: raw.hora_regreso,
      fallaReportada:
        unpacked.meta.falla ||
        unpacked.meta.fallaLibre ||
        (origen?.descripcion
          ? (String(origen.descripcion).match(/(?:📋)?\s*Descripción de la Falla:\s*([\s\S]*?)(?=\n\n(?:📷)?\s*Evidencias|\n\n--|$)/iu)?.[1] || '').trim() ||
            origen?.asunto
          : origen?.asunto) ||
        undefined,
      areaTexto: unpacked.meta.areaTexto || undefined,
      desarrolloActividades: unpacked.text || '',
      conclusionTrabajo: unpacked.meta.conclusion || undefined,
      responsableTexto: unpacked.meta.responsable || '',
      cargoTexto: unpacked.meta.cargo || '',
      esRetrabajo: !!raw.es_retrabajo,
      responsableId: raw.responsable_id,
      ejecutoresIds:
        Array.isArray(raw.ejecutores) && raw.ejecutores.length > 0
          ? raw.ejecutores.map((e: any) => Number(e.usuario_id || e.id)).filter(Boolean)
          : (raw.creado_por ? [Number(raw.creado_por)] : []),
      ejecutores: (Array.isArray(raw.ejecutores) ? raw.ejecutores : []).map((e: any) => ({
        id: Number(e.usuario_id || e.id),
        nombre: e.usuario ? `${e.usuario.nombre || ''} ${e.usuario.apellidos || ''}`.trim() : '',
        cargo: e.usuario?.cargo || '',
        numeroEmpleado: e.usuario?.numero_empleado || '',
      })),
      materiales: metaMateriales.length > 0 ? metaMateriales : dbMateriales,
      evidenciaFotografica: (raw.evidencias || [])
        .map((ev: any, idx: number) => ({
          id: ev.id,
          url: ev.url || ev.ruta_archivo || ev.path || '',
          comentario:
            ev.comentario ||
            ev.descripcion ||
            unpacked.meta.evidenciaComentarios?.[idx] ||
            '',
          tipoArchivo: ev.tipo_archivo || ev.tipoArchivo || '',
          nombre: fileNameFromUrl(ev.url || ev.ruta_archivo || ev.path || ''),
        }))
        .filter((ev: any) => ev.url),
      historialModificaciones: [],
      estatusReporte: estatusLabel(raw.estatus),
    }
  }

  const loadReport = async () => {
    try {
      const [resRep, resTec, resAreas] = await Promise.allSettled([
        client.get(`/reportes/${reportId}`),
        client.get('/tecnicos'),
        getAllPages('/areas'),
      ])
      if (resTec.status === 'fulfilled') {
        const list = resTec.value.data?.data || resTec.value.data || []
        if (Array.isArray(list)) users.value = list
      }
      if (resAreas.status === 'fulfilled') {
        const list = resAreas.value.data
        if (Array.isArray(list)) areas.value = list
      }
      if (resRep.status === 'fulfilled') {
        applyReport(resRep.value.data?.data || resRep.value.data)
      } else {
        throw resRep.reason
      }
    } catch (err: any) {
      console.error('Error cargando reporte:', err)
      const msg = err?.response?.data?.message || err?.message || 'Error del servidor al obtener reporte'
      toast.error(`Error al cargar reporte: ${msg}`)
      report.value = null
    }
  }
  onMounted(() => {
    loadReport()
    loadEmpresa()
  })

  const getUserName = (id: number | null) => {
    if (!id) return 'Sin Asignar'
    const user = users.value.find((u: any) => Number(u.id) === Number(id))
    if (user) return `${user.nombre || ''} ${user.apellidos || ''}`.trim()
    const ej = (report.value?.ejecutores || []).find(
      (e: any) => Number(e.id) === Number(id) && e.nombre
    )
    if (ej?.nombre) return ej.nombre
    if (Number(id) === Number(report.value?.creadoPor) && report.value?.creadorNombre) {
      return report.value.creadorNombre
    }
    if (Number(id) === Number(report.value?.responsableId) && report.value?.responsableNombre) {
      return report.value.responsableNombre
    }
    return 'Técnico archivado'
  }

  const getEjecutoresNames = (ids: number[]) => {
    if (report.value?.ejecutores && report.value.ejecutores.length > 0) {
      const names = report.value.ejecutores
        .map((e: any) => e.nombre || getUserName(e.id))
        .filter((n: string) => n && n !== 'Usuario Desconocido' && n !== 'Sin Asignar')
      if (names.length > 0) return names.join(', ')
    }
    if (!ids || ids.length === 0) {
      if (report.value?.creadoPor) return getUserName(report.value.creadoPor)
      return 'Ninguno'
    }
    return ids.map(id => getUserName(id)).join(', ')
  }

  const formatDate = (dateString: string) => {
    return formatLocalDateTime(dateString)
  }

  const getOrigenDetails = () => {
    if (!report.value) return { folio: 'N/A', asunto: '' }
    if (report.value.tipoReporte === 'Libre' || !report.value.origenDatosId) {
      return { folio: 'Reporte Libre', asunto: report.value.fallaReportada || 'Independiente' }
    }
    const rawFolio = report.value.originFolio || `#${report.value.origenDatosId}`
    const cleanFolio = rawFolio.replace(/^(Ticket|Servicio):\s*/i, '')
    return {
      folio: cleanFolio,
      asunto: report.value.originAsunto || report.value.fallaReportada || '',
    }
  }

  const splitParagraphs = (raw?: string | null): string[] => {
    if (!raw) return []
    const lines = String(raw)
      .split(/\r?\n/)
      .map(l => l.trim())

    const paragraphs: string[] = []
    let current = ''

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line) {
        if (current) {
          paragraphs.push(current)
          current = ''
        }
        continue
      }

      if (!current) {
        current = line
        continue
      }

      // Si el renglón anterior no termina en signo de cierre (. : ; ! ?)
      // y el siguiente empieza con minúscula (texto copiado de PDF partido a mitad de oración),
      // unirlo al mismo párrafo con un espacio.
      const prevEndsSentence = /[.!?:;]$/.test(current)
      const nextStartsLower = /^[a-záéíóúñü]/.test(line)
      const nextIsBullet = /^([-•*]|\d+[.)]|[A-Z]:\s)/.test(line)

      if (!prevEndsSentence && nextStartsLower && !nextIsBullet) {
        current += ' ' + line
      } else {
        paragraphs.push(current)
        current = line
      }
    }

    if (current) {
      paragraphs.push(current)
    }

    return paragraphs.length > 0 ? paragraphs : [String(raw).trim()]
  }

  // -- Full Edit Modal Logic (#13) --
  const showEditModal = ref(false)
  const isSavingEdit = ref(false)
  const editFileInput = ref<HTMLInputElement | null>(null)
  const editNewFiles = ref<File[]>([])

  const availableTechniciansForEdit = computed(() =>
    users.value.filter((x: any) => [1, 3].includes(Number(x.rol)))
  )

  const editForm = reactive({
    categoria: 'Mantenimiento Correctivo',
    esRetrabajo: false,
    esEnTercero: false,
    idSubdependencia: null as number | null,
    responsableTexto: '',
    cargoTexto: '',
    ejecutoresIds: [] as number[],
    horaSalidaBase: '',
    horaLlegadaSitio: '',
    fechaHoraInicio: '',
    fechaHoraFin: '',
    horaRegresoABase: '',
    fallaReportada: '',
    desarrolloActividades: '',
    conclusionTrabajo: '',
    estatusReporte: 'Abierto / Trabajo Parcial',
    materiales: [] as Array<{ idItem: number; material: string; cantidad: number; unidad: string }>,
    evidenciaFotografica: [] as Array<{
      id?: number
      url: string
      comentario: string
      tipoArchivo: string
      nombre: string
      isNew?: boolean
      fileIndex?: number
    }>,
  })

  const editTotalHours = computed(() =>
    calcNetHoursText(editForm.fechaHoraInicio, editForm.fechaHoraFin)
  )

  const editDragHours = computed(() => {
    if (!editForm.esEnTercero) return '0h 0m'
    return calcDragHoursText(
      editForm.horaSalidaBase,
      editForm.horaLlegadaSitio,
      editForm.fechaHoraFin,
      editForm.horaRegresoABase
    )
  })

  watch(
    () => editForm.esEnTercero,
    val => {
      if (!val) {
        editForm.horaSalidaBase = ''
        editForm.horaLlegadaSitio = ''
        editForm.horaRegresoABase = ''
      }
    }
  )

  const addEditEjecutor = () => {
    if (editForm.ejecutoresIds.length < 4) {
      editForm.ejecutoresIds.push(0)
    }
  }

  const removeEditEjecutor = (idx: number) => {
    editForm.ejecutoresIds.splice(idx, 1)
  }

  const addEditMaterialRow = () => {
    editForm.materiales.push({
      idItem: editForm.materiales.length + 1,
      material: '',
      cantidad: 1,
      unidad: 'Pieza',
    })
  }

  const removeEditMaterialRow = (idx: number) => {
    editForm.materiales.splice(idx, 1)
    editForm.materiales.forEach((m, i) => {
      m.idItem = i + 1
    })
  }

  const triggerEditFileInput = () => editFileInput.value?.click()

  const onEditFileChange = (event: Event) => {
    const input = event.target as HTMLInputElement
    if (!input.files) return
    const remaining = 20 - editForm.evidenciaFotografica.length
    if (remaining <= 0) {
      toast.warning('Máximo 20 evidencias por reporte.')
      input.value = ''
      return
    }
    const filesToAdd = Array.from(input.files).slice(0, remaining)
    for (const file of filesToAdd) {
      const ext = (file.name.split('.').pop() || '').toLowerCase()
      const isImg =
        file.type.startsWith('image/') ||
        ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)
      const blobUrl = isImg ? URL.createObjectURL(file) : ''
      const fileIdx = editNewFiles.value.length
      editNewFiles.value.push(file)
      editForm.evidenciaFotografica.push({
        url: blobUrl,
        comentario: '',
        tipoArchivo: file.type || ext,
        nombre: file.name,
        isNew: true,
        fileIndex: fileIdx,
      })
    }
    input.value = ''
  }

  const removeEditEvidence = (idx: number) => {
    const item = editForm.evidenciaFotografica[idx]
    if (item && item.url && item.url.startsWith('blob:')) {
      URL.revokeObjectURL(item.url)
    }
    editForm.evidenciaFotografica.splice(idx, 1)
  }

  const showEditImageEditor = ref(false)
  const editingImageIndex = ref<number | null>(null)
  const editingImageSrc = ref('')
  const editingImageName = ref('')

  const openEditImageEditor = (idx: number) => {
    const item = editForm.evidenciaFotografica[idx]
    if (!item || !item.url) return
    editingImageIndex.value = idx
    editingImageSrc.value = item.url
    editingImageName.value = item.nombre || `evidencia-${idx + 1}.jpg`
    showEditImageEditor.value = true
  }

  const onEditImageSaved = ({ file, blobUrl }: { file: File; blobUrl: string }) => {
    const idx = editingImageIndex.value
    if (idx === null) return
    const item = editForm.evidenciaFotografica[idx]
    if (!item) return
    if (item.url && item.url.startsWith('blob:')) {
      URL.revokeObjectURL(item.url)
    }
    item.url = blobUrl
    item.nombre = file.name
    item.tipoArchivo = file.type
    if (item.isNew && item.fileIndex !== undefined) {
      editNewFiles.value[item.fileIndex] = file
    } else {
      const fileIdx = editNewFiles.value.length
      editNewFiles.value.push(file)
      item.isNew = true
      item.fileIndex = fileIdx
      delete item.id
    }
    toast.success('Imagen editada lista para guardar')
  }

  const openEditModal = () => {
    if (!report.value) return
    editNewFiles.value = []
    editForm.categoria = report.value.categoria || 'Mantenimiento Correctivo'
    editForm.esRetrabajo = !!report.value.esRetrabajo
    editForm.idSubdependencia = report.value.idSubdependencia ?? null
    editForm.responsableTexto =
      report.value.responsableTexto || displayResponsableNombre.value || ''
    editForm.cargoTexto =
      report.value.cargoTexto ||
      (displayResponsableCargo.value !== '---' ? displayResponsableCargo.value : '')
    editForm.ejecutoresIds =
      Array.isArray(report.value.ejecutoresIds) && report.value.ejecutoresIds.length > 0
        ? [...report.value.ejecutoresIds]
        : (report.value.creadoPor ? [Number(report.value.creadoPor)] : [])
    editForm.esEnTercero = !!report.value.esEnTercero
    editForm.horaSalidaBase = report.value.esEnTercero
      ? toInputDatetimeLocal(report.value.horaSalidaBase)
      : ''
    editForm.horaLlegadaSitio = report.value.esEnTercero
      ? toInputDatetimeLocal(report.value.horaLlegadaSitio)
      : ''
    editForm.fechaHoraInicio = toInputDatetimeLocal(report.value.fechaHoraInicio)
    editForm.fechaHoraFin = toInputDatetimeLocal(report.value.fechaHoraFin)
    editForm.horaRegresoABase = report.value.esEnTercero
      ? toInputDatetimeLocal(report.value.horaRegresoABase)
      : ''
    editForm.fallaReportada = report.value.fallaReportada || ''
    editForm.desarrolloActividades = report.value.desarrolloActividades || ''
    editForm.conclusionTrabajo = report.value.conclusionTrabajo || ''
    editForm.estatusReporte = report.value.estatusReporte || 'Abierto / Trabajo Parcial'
    editForm.materiales = (report.value.materiales || []).map((m: any, idx: number) => ({
      idItem: idx + 1,
      material: m.material || '',
      cantidad: Number(m.cantidad) || 1,
      unidad: m.unidad || 'Pieza',
    }))
    editForm.evidenciaFotografica = (report.value.evidenciaFotografica || []).map((ev: any) => ({
      id: ev.id,
      url: ev.url,
      comentario: ev.comentario || '',
      tipoArchivo: ev.tipoArchivo || '',
      nombre: ev.nombre || '',
      isNew: false,
    }))
    showEditModal.value = true
  }

  const saveReportEdit = async () => {
    if (!report.value || !currentUser.value || isSavingEdit.value) return
    if (!editForm.fechaHoraInicio || !editForm.fechaHoraFin) {
      toast.error('Las horas de inicio y fin de trabajo son obligatorias.')
      return
    }
    const rawEstatus =
      (
        {
          'Cerrado / Trabajo Finalizado': 'finalizado',
          'Abierto / Trabajo Parcial': 'parcial',
          'Descartado / Cancelado': 'descartado',
        } as any
      )[editForm.estatusReporte] || 'parcial'

    if (editForm.esEnTercero && rawEstatus === 'finalizado' && !editForm.horaRegresoABase) {
      toast.error('La hora de regreso a base es obligatoria al cerrar (finalizar) en instalaciones de un tercero.')
      return
    }

    const rawCategoria =
      (
        {
          'Mantenimiento Preventivo': 'preventivo',
          'Mantenimiento Correctivo': 'correctivo',
          Instalación: 'instalacion',
          Mejora: 'mejora',
          Diagnóstico: 'diagnostico',
        } as any
      )[editForm.categoria] || 'correctivo'

    const materialesLimpios = editForm.materiales
      .filter(m => m && String(m.material || '').trim() !== '')
      .map((m, idx) => ({
        idItem: idx + 1,
        material: String(m.material).trim(),
        cantidad: Number(m.cantidad) || 1,
        unidad: String(m.unidad || 'Pieza'),
      }))

    const evidenciaComentarios = editForm.evidenciaFotografica.map(ev =>
      String(ev.comentario || '').trim()
    )

    const updatedMeta: ReportExtraMeta = {
      ...reportExtraMeta.value,
      conclusion: String(editForm.conclusionTrabajo || '').trim() || undefined,
      responsable: String(editForm.responsableTexto || '').trim() || undefined,
      cargo: String(editForm.cargoTexto || '').trim() || undefined,
      esEnTercero: !!editForm.esEnTercero,
      falla: String(editForm.fallaReportada || '').trim() || undefined,
      fallaLibre: String(editForm.fallaReportada || '').trim() || undefined,
      materiales: materialesLimpios,
      evidenciaComentarios,
    }

    const packedDesarrollo = packReportDesarrollo(editForm.desarrolloActividades, updatedMeta)
    const cleanEjecutores = editForm.ejecutoresIds.filter(id => id && Number(id) > 0)
    const keepEvidenciaIds = editForm.evidenciaFotografica
      .filter(ev => !ev.isNew && ev.id)
      .map(ev => Number(ev.id))
    const newFilesToUpload = editForm.evidenciaFotografica
      .filter(ev => ev.isNew && ev.fileIndex !== undefined)
      .map(ev => editNewFiles.value[ev.fileIndex!])
      .filter((f): f is File => Boolean(f))

    isSavingEdit.value = true
    try {
      const fd = new FormData()
      fd.append('_method', 'PUT')
      fd.append('categoria', rawCategoria)
      fd.append('estatus', rawEstatus)
      fd.append('es_retrabajo', editForm.esRetrabajo ? '1' : '0')
      if (editForm.idSubdependencia) {
        fd.append('area_id', String(editForm.idSubdependencia))
      }
      const fInicio = toMysqlDatetime(editForm.fechaHoraInicio)
      const fFin = toMysqlDatetime(editForm.fechaHoraFin)
      const hSalida = editForm.esEnTercero ? toMysqlDatetime(editForm.horaSalidaBase) : null
      const hLlegada = editForm.esEnTercero ? toMysqlDatetime(editForm.horaLlegadaSitio) : null
      const hRegreso = editForm.esEnTercero ? toMysqlDatetime(editForm.horaRegresoABase) : null
      if (fInicio) fd.append('fecha_inicio', fInicio)
      if (fFin) fd.append('fecha_fin', fFin)
      fd.append('hora_salida', hSalida || '')
      fd.append('hora_llegada', hLlegada || '')
      fd.append('hora_regreso', hRegreso || '')
      fd.append('desarrollo', packedDesarrollo)

      fd.append('sync_ejecutores', '1')
      cleanEjecutores.forEach(uid => fd.append('ejecutores[]', String(uid)))

      fd.append('sync_evidencias', '1')
      keepEvidenciaIds.forEach(eid => fd.append('keep_evidencias[]', String(eid)))
      newFilesToUpload.forEach(file => fd.append('evidencias[]', file))

      const res = await client.post(`/reportes/${report.value.idReporte}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      const updatedRaw = res.data?.data || res.data
      if (updatedRaw && updatedRaw.id) {
        applyReport(updatedRaw)
      } else {
        await loadReport()
      }

      toast.success('Reporte actualizado correctamente')
      showEditModal.value = false
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || 'No se pudo guardar el reporte. Intenta de nuevo.'
      )
    } finally {
      isSavingEdit.value = false
    }
  }



  const previewUrl = ref<string | null>(null)
  const isDownloading = ref(false)
  const isExporting = ref(false)
  const showPdfPreviewModal = ref(false)
  const previewHtml = ref('')
  const previewScrollContainer = ref<HTMLElement | null>(null)

  // Geometría exacta Hoja Carta (215.9 x 279.4 mm) con 1 cm (10 mm) de margen por los 4 lados
  const PDF_SHEET_W_PX = 780 // 215.9 mm
  const PDF_SHEET_H_PX = 1009 // 279.4 mm (780 * 279.4 / 215.9)
  const PDF_MARGIN_1CM_PX = 36 // 10.0 mm = 1 cm exacto en cada lado (36.13 px)
  const PDF_INNER_W_PX = PDF_SHEET_W_PX - PDF_MARGIN_1CM_PX * 2 // 708 px (195.9 mm)
  const PDF_INNER_H_PX = PDF_SHEET_H_PX - PDF_MARGIN_1CM_PX * 2 // 937 px (259.4 mm)

  const formatReportShortFolio = (val?: string | null) =>
    String(val || 'REP-0000').replace(/^(TKT|REP|SRV)-20(\d{2}\d*-)/i, '$1-$2')

  const formatCategoriaTrabajoUpper = (cat?: string | null) => {
    const raw = String(cat || '').trim()
    if (!raw) return ''
    const mapped =
      (
        {
          preventivo: 'Mantenimiento Preventivo',
          correctivo: 'Mantenimiento Correctivo',
          instalacion: 'Instalación',
          mejora: 'Mejora',
          diagnostico: 'Diagnóstico',
        } as Record<string, string>
      )[raw.toLowerCase()] || raw
    return mapped.toUpperCase()
  }

  const waitForImagesInEl = async (root: HTMLElement, timeoutMs = 2500) => {
    const imgs = Array.from(root.querySelectorAll('img'))
    if (imgs.length === 0) return
    await Promise.all(
      imgs.map(
        img =>
          new Promise<void>(resolve => {
            if (img.complete && img.naturalHeight !== 0) return resolve()
            img.onload = () => resolve()
            img.onerror = () => resolve()
            setTimeout(resolve, timeoutMs)
          })
      )
    )
  }

  const chunkLongParagraph = (text: string, maxChars = 620): string[] => {
    const clean = text.trim()
    if (clean.length <= maxChars) return [clean]
    const sentences = clean.split(/(?<=[.!?])\s+/)
    const chunks: string[] = []
    let cur = ''
    for (const s of sentences) {
      if (s.length > maxChars) {
        if (cur) {
          chunks.push(cur)
          cur = ''
        }
        const words = s.split(/\s+/)
        let wCur = ''
        for (const w of words) {
          if (wCur && wCur.length + 1 + w.length > maxChars) {
            chunks.push(wCur)
            wCur = w
          } else {
            wCur = wCur ? `${wCur} ${w}` : w
          }
        }
        if (wCur) cur = wCur
        continue
      }
      if (cur && cur.length + 1 + s.length > maxChars) {
        chunks.push(cur)
        cur = s
      } else {
        cur = cur ? `${cur} ${s}` : s
      }
    }
    if (cur) chunks.push(cur)
    return chunks.length > 0 ? chunks : [clean]
  }

  const buildReportHeaderHtml = (pageNum: number, totalPages: number) => {
    const r = report.value
    const esc = escapeHtml
    const shortFolio = formatReportShortFolio(r?.folio)
    const catUpper = formatCategoriaTrabajoUpper(r?.categoria)
    const subtitleText = catUpper
      ? `REPORTE DE SERVICIO / ${catUpper}`
      : 'REPORTE DE SERVICIO'

    return `
<table class="report-running-header" style="width:100%;border-collapse:collapse;table-layout:fixed;border:1.5px solid #475569;margin:0 0 12px 0;background:#ffffff;box-sizing:border-box;">
  <tr>
    <td rowspan="2" style="width:26%;height:68px;border-right:1.5px solid #475569;text-align:center;vertical-align:middle;padding:4px 8px;overflow:hidden;background:#ffffff;">
      ${
        companyLogo.value
          ? `<img src="${esc(companyLogo.value)}" style="max-height:58px;max-width:168px;width:auto;height:auto;object-fit:contain;display:block;margin:0 auto;" alt="Logo" />`
          : `<div style="font-family:Arial,Helvetica,sans-serif;font-size:18pt;font-weight:800;color:#0f172a;letter-spacing:1px;">${esc(companyName.value.substring(0, 4).toUpperCase())}</div>`
      }
    </td>
    <td style="width:55%;height:28px;border-right:1.5px solid #475569;border-bottom:1.5px solid #475569;padding:4px 8px;text-align:center;vertical-align:middle;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:10pt;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:0.2px;line-height:1.15;">
      ${esc(companyName.value)}
    </td>
    <td style="width:19%;height:28px;border-bottom:1.5px solid #475569;padding:4px 6px;text-align:center;vertical-align:middle;background:#edf3f8;font-family:Arial,Helvetica,sans-serif;font-size:8.5pt;font-weight:600;color:#0f172a;white-space:nowrap;line-height:1.15;">
      PÁGINA: ${pageNum} de ${totalPages}
    </td>
  </tr>
  <tr>
    <td style="height:40px;border-right:1.5px solid #475569;padding:5px 8px;text-align:center;vertical-align:middle;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:0.15px;line-height:1.2;">
      ${esc(subtitleText)}
    </td>
    <td style="height:40px;padding:5px 6px;text-align:center;vertical-align:middle;background:#1e293b;font-family:Arial,Helvetica,sans-serif;font-size:8.5pt;font-weight:700;color:#ffffff;letter-spacing:0.25px;white-space:nowrap;line-height:1.2;">
      ${esc(shortFolio)}
    </td>
  </tr>
</table>`
  }

  const buildReportBodyUnits = (): string[] => {
    const r = report.value
    const esc = escapeHtml
    const units: string[] = []

    const wrapUnit = (innerHtml: string, keepNext = false) =>
      `<div class="pdf-unit-wrap"${keepNext ? ' data-keep-next="1"' : ''} style="display:flow-root;width:100%;margin:0;padding:0;box-sizing:border-box;">${innerHtml}</div>`

    const pushParagraphUnits = (text?: string | null, fallback = 'Sin información.') => {
      const rawList = splitParagraphs(text)
      if (rawList.length === 0) {
        units.push(
          wrapUnit(
            `<p style="font-family:Arial,Helvetica,sans-serif;font-size:9pt;line-height:1.38;color:#0f172a;margin:0 0 8px 0;text-align:justify;">${esc(fallback)}</p>`
          )
        )
        return
      }
      for (const p of rawList) {
        for (const piece of chunkLongParagraph(p, 620)) {
          units.push(
            wrapUnit(
              `<p style="font-family:Arial,Helvetica,sans-serif;font-size:9pt;line-height:1.38;color:#0f172a;margin:0 0 8px 0;text-align:justify;text-justify:inter-word;">${esc(piece)}</p>`
            )
          )
        }
      }
    }

    const pushSectionTitle = (title: string) => {
      units.push(
        wrapUnit(
          `<div style="font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:9.5pt;margin:8px 0 4px 0;color:#0f172a;text-transform:uppercase;letter-spacing:0.25px;">${esc(title)}</div>`,
          true
        )
      )
    }

    const orig = getOrigenDetails()
    const conclusionText =
      r.conclusionTrabajo ||
      (r.estatusReporte === 'Cerrado / Trabajo Finalizado'
        ? 'Trabajo finalizado satisfactoriamente.'
        : 'Trabajo en proceso, pendiente de finalización.')

    const tecUser = users.value.find((u: any) => u.id === r.creadoPor) || null
    const tecNombre = tecUser
      ? `${tecUser.nombre} ${tecUser.apellidos}`.trim()
      : getUserName(r.creadoPor) || 'Técnico Especialista'
    const tecPuesto =
      tecUser?.puesto ||
      (tecUser ? getRoleText(tecUser.rol) : displayResponsableCargo.value || 'Especialista Técnico')
    const tecNum =
      tecUser?.numero_empleado ||
      tecUser?.num_empleado ||
      String(tecUser?.id || r.creadoPor || '001').padStart(3, '0')
    const tecFecha = formatDateShort(r.fechaElaboracion || r.fechaHoraInicio)
    const tecEmail = tecUser?.email || empresa.value?.email || '—'

    const origFolio = formatReportShortFolio(orig.folio || '0000')
    const origArea = areaName.value || 'Área General'
    const origRespArea = displayResponsableNombre.value || '—'

    // 1. DATOS GENERALES + separador
    units.push(
      wrapUnit(`
        <div style="font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:9.5pt;margin:2px 0 4px 0;color:#0f172a;text-transform:uppercase;letter-spacing:0.25px;">
          DATOS GENERALES
        </div>
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-family:Arial,Helvetica,sans-serif;font-size:8.5pt;line-height:1.42;margin:0 0 8px 0;">
          <tr>
            <td style="width:50%;padding:2px 8px 2px 0;vertical-align:top;color:#0f172a;">
              <strong>Responsable:</strong> ${esc(tecNombre)}
            </td>
            <td style="width:50%;padding:2px 0 2px 8px;vertical-align:top;color:#0f172a;">
              <strong>OT/OC/Ticket:</strong> ${esc(origFolio)}
            </td>
          </tr>
          <tr>
            <td style="padding:2px 8px 2px 0;vertical-align:top;color:#0f172a;">
              <strong>Puesto:</strong> ${esc(tecPuesto)}
            </td>
            <td style="padding:2px 0 2px 8px;vertical-align:top;color:#0f172a;">
              <strong>Área:</strong> ${esc(origArea)}
            </td>
          </tr>
          <tr>
            <td style="padding:2px 8px 2px 0;vertical-align:top;color:#0f172a;">
              <strong>No. Empleado:</strong> ${esc(tecNum)}
            </td>
            <td style="padding:2px 0 2px 8px;vertical-align:top;color:#0f172a;">
              <strong>Responsable de Área:</strong> ${esc(origRespArea)}
            </td>
          </tr>
          <tr>
            <td style="padding:2px 8px 2px 0;vertical-align:top;color:#0f172a;">
              <strong>Fecha:</strong> ${esc(tecFecha)}
            </td>
            <td style="padding:2px 0 2px 8px;vertical-align:top;color:#0f172a;">
              <strong>Correos:</strong> ${esc(tecEmail)}
            </td>
          </tr>
        </table>
        <div style="border-top:1.5px solid #334155;margin:6px 0 8px 0;width:100%;"></div>
      `)
    )

    // 2. FALLA REPORTADA
    pushSectionTitle('DESCRIPCIÓN DE LA FALLA REPORTADA')
    pushParagraphUnits(r.fallaReportada, 'Sin falla reportada.')

    // 3. DESCRIPCIÓN DEL SERVICIO
    pushSectionTitle('DESCRIPCIÓN DEL SERVICIO')
    pushParagraphUnits(r.desarrolloActividades, 'Sin descripción de actividades.')

    // 4. CONCLUSIÓN DEL SERVICIO
    pushSectionTitle('CONCLUSIÓN DEL SERVICIO')
    pushParagraphUnits(conclusionText, 'Trabajo en proceso, pendiente de finalización.')

    // 5. TIEMPOS
    units.push(
      wrapUnit(
        r.esEnTercero
          ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:8.8pt;margin:6px 0 10px 0;color:#0f172a;line-height:1.55;">
               <div>
                 <strong>Tiempos:</strong> &nbsp;&nbsp;&nbsp;
                 Salida Base: ${esc(formatTimeOnly(r.horaSalidaBase))} &nbsp;&nbsp;&nbsp;
                 Llegada a Sitio: ${esc(formatTimeOnly(r.horaLlegadaSitio))} &nbsp;&nbsp;&nbsp;
                 Inicio: ${esc(formatTimeOnly(r.fechaHoraInicio))} &nbsp;&nbsp;&nbsp;
                 Fin: ${esc(formatTimeOnly(r.fechaHoraFin))} &nbsp;&nbsp;&nbsp;
                 Regreso a Base: ${esc(formatTimeOnly(r.horaRegresoABase))}
               </div>
               <div>
                 <strong>Trabajo Neto:</strong> ${esc(totalHours.value)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                 <strong>Tiempo de Arrastre:</strong> ${esc(dragHours.value)}
               </div>
             </div>`
          : `<div style="font-family:Arial,Helvetica,sans-serif;font-size:9pt;margin:6px 0 10px 0;color:#0f172a;">
               <strong>Tiempos:</strong> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
               Inicio: ${esc(formatTimeOnly(r.fechaHoraInicio))} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
               Fin: ${esc(formatTimeOnly(r.fechaHoraFin))} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
               Total: ${esc(totalHours.value)}
             </div>`
      )
    )

    // 6. MATERIALES UTILIZADOS (fragmentado de 10 en 10 para evitar descuadres si la lista es extensa)
    if (r.materiales && r.materiales.length > 0) {
      pushSectionTitle('MATERIALES UTILIZADOS')
      const chunkSize = 10
      for (let start = 0; start < r.materiales.length; start += chunkSize) {
        const slice = r.materiales.slice(start, start + chunkSize)
        const rowsHtml = slice
          .map(
            (m: any, idx: number) => `
              <tr>
                <td style="padding:4px 6px;border:1px solid #475569;text-align:center;">${start + idx + 1}</td>
                <td style="padding:4px 8px;border:1px solid #475569;">${esc(m.material)}</td>
                <td style="padding:4px 6px;border:1px solid #475569;text-align:center;">${esc(m.cantidad)}</td>
                <td style="padding:4px 6px;border:1px solid #475569;text-align:center;">${esc(m.unidad)}</td>
              </tr>`
          )
          .join('')

        units.push(
          wrapUnit(`
            <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-family:Arial,Helvetica,sans-serif;font-size:8.5pt;margin:0 0 10px 0;color:#0f172a;">
              <thead>
                <tr style="background:#edf3f8;">
                  <th style="border:1px solid #475569;padding:4px 6px;width:44px;text-align:center;">Item</th>
                  <th style="border:1px solid #475569;padding:4px 8px;text-align:left;">Descripción</th>
                  <th style="border:1px solid #475569;padding:4px 6px;width:78px;text-align:center;">Cantidad</th>
                  <th style="border:1px solid #475569;padding:4px 6px;width:78px;text-align:center;">Unidad</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          `)
        )
      }
    }

    // 7. EVIDENCIA FOTOGRÁFICA (cada fila de 2 fotos es un bloque independiente para paginar sin cortes)
    pushSectionTitle('EVIDENCIA FOTOGRÁFICA')
    if (r.evidenciaFotografica && r.evidenciaFotografica.length > 0) {
      for (let i = 0; i < r.evidenciaFotografica.length; i += 2) {
        const left = r.evidenciaFotografica[i]
        const right = r.evidenciaFotografica[i + 1]
        const renderCell = (ev: any) => {
          if (!ev) return ''
          const mediaHtml = isImageEvidence(ev)
            ? `<div style="border:1px solid #cbd5e1;border-radius:2px;padding:3px;background:#ffffff;text-align:center;">
                 <img src="${esc(ev.url)}" style="width:100%;max-height:156px;height:auto;object-fit:contain;display:block;margin:0 auto;" />
               </div>`
            : `<div style="padding:10px;background:#f1f5f9;border:1px solid #cbd5e1;font-size:8.5pt;color:#0f172a;">Documento: ${esc(ev.nombre || ev.url)}</div>`
          const capHtml = ev.comentario
            ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:8pt;color:#0f172a;line-height:1.3;margin-top:4px;text-align:left;">${esc(ev.comentario)}</div>`
            : ''
          return mediaHtml + capHtml
        }

        units.push(
          wrapUnit(`
            <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin:2px 0 8px 0;">
              <tr>
                <td style="width:50%;padding:0 6px 0 0;vertical-align:top;">${renderCell(left)}</td>
                <td style="width:50%;padding:0 0 0 6px;vertical-align:top;">${renderCell(right)}</td>
              </tr>
            </table>
          `)
        )
      }
    } else {
      units.push(
        wrapUnit(
          `<p style="font-family:Arial,Helvetica,sans-serif;font-size:8.5pt;color:#64748b;font-style:italic;margin:0 0 10px 0;">No se registraron evidencias fotográficas.</p>`
        )
      )
    }

    // 8. FIRMAS
    units.push(
      wrapUnit(`
        <div class="signatures-block" style="margin:22px 0 0 0;">
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
            <tr>
              <td style="width:44%;vertical-align:bottom;">
                <div style="font-family:Arial,Helvetica,sans-serif;font-size:9pt;font-weight:700;margin-bottom:38px;color:#0f172a;">Revisó:</div>
                <div style="border-top:1px solid #0f172a;width:100%;"></div>
                <div style="font-family:Arial,Helvetica,sans-serif;text-align:center;font-size:8pt;font-weight:700;letter-spacing:0.5px;margin-top:4px;color:#0f172a;">NOMBRE Y FIRMA</div>
              </td>
              <td style="width:12%;"></td>
              <td style="width:44%;vertical-align:bottom;">
                <div style="font-family:Arial,Helvetica,sans-serif;font-size:9pt;font-weight:700;margin-bottom:38px;color:#0f172a;">Elaboró:</div>
                <div style="border-top:1px solid #0f172a;width:100%;"></div>
                <div style="font-family:Arial,Helvetica,sans-serif;text-align:center;font-size:8pt;font-weight:700;letter-spacing:0.5px;margin-top:4px;color:#0f172a;">NOMBRE Y FIRMA</div>
              </td>
            </tr>
          </table>
        </div>
      `)
    )

    return units
  }

  /**
   * Mide en DOM real las unidades del reporte y construye hojas Carta discretas
   * con 1 cm de margen por cada lado y cabecera repetida en todas las páginas
   * incluyendo el folio y "PÁGINA: X de N".
   */
  const buildPaginatedReportHtml = async (forExport = false): Promise<string> => {
    const unitsHtml = buildReportBodyUnits()
    const probe = document.createElement('div')
    probe.style.position = 'fixed'
    probe.style.top = '0'
    probe.style.left = '-12000px'
    probe.style.width = `${PDF_INNER_W_PX}px`
    probe.style.background = '#ffffff'
    probe.style.visibility = 'hidden'
    probe.style.pointerEvents = 'none'
    probe.style.margin = '0'
    probe.style.padding = '0'
    probe.style.boxSizing = 'border-box'
    probe.innerHTML = `<div id="pdf-probe-hdr" style="display:flow-root;width:100%;">${buildReportHeaderHtml(1, 1)}</div><div id="pdf-probe-body" style="width:100%;">${unitsHtml.join('')}</div>`
    document.body.appendChild(probe)

    try {
      await waitForImagesInEl(probe)
      await new Promise(resolve => setTimeout(resolve, 40))

      const hdrEl = probe.querySelector('#pdf-probe-hdr') as HTMLElement | null
      const headerH = hdrEl ? hdrEl.getBoundingClientRect().height : 82
      const maxBodyH = Math.max(240, PDF_INNER_H_PX - headerH - 4)

      const wrapEls = Array.from(probe.querySelectorAll('#pdf-probe-body > .pdf-unit-wrap')) as HTMLElement[]
      const measured = wrapEls.map(el => ({
        html: el.outerHTML,
        h: el.getBoundingClientRect().height,
        keepNext: el.getAttribute('data-keep-next') === '1',
      }))

      const pages: string[][] = []
      let curUnits: string[] = []
      let usedH = 0

      for (let i = 0; i < measured.length; i++) {
        const u = measured[i]!
        const nextU = i + 1 < measured.length ? measured[i + 1] : null

        if (u.keepNext && nextU) {
          const pairH = u.h + nextU.h
          if (curUnits.length > 0 && usedH + pairH > maxBodyH && pairH <= maxBodyH) {
            pages.push(curUnits)
            curUnits = []
            usedH = 0
          }
        } else if (curUnits.length > 0 && usedH + u.h > maxBodyH) {
          pages.push(curUnits)
          curUnits = []
          usedH = 0
        }

        curUnits.push(u.html)
        usedH += u.h
      }

      if (curUnits.length > 0 || pages.length === 0) {
        pages.push(curUnits)
      }

      const totalPages = pages.length
      const sheetVisualStyle = forExport
        ? `width:${PDF_SHEET_W_PX}px;height:${PDF_SHEET_H_PX}px;padding:${PDF_MARGIN_1CM_PX}px;margin:0;background:#ffffff;color:#0f172a;box-sizing:border-box;overflow:hidden;position:relative;`
        : `width:${PDF_SHEET_W_PX}px;height:${PDF_SHEET_H_PX}px;padding:${PDF_MARGIN_1CM_PX}px;margin:0 auto 22px auto;background:#ffffff;color:#0f172a;box-sizing:border-box;overflow:hidden;position:relative;box-shadow:0 4px 22px rgba(0,0,0,0.38);border-radius:2px;`

      return pages
        .map(
          (pageContent, idx) => `
<div class="pdf-page-sheet" data-page="${idx + 1}" style="${sheetVisualStyle}">
  ${buildReportHeaderHtml(idx + 1, totalPages)}
  <div class="pdf-page-body" style="width:100%;box-sizing:border-box;">
    ${pageContent.join('')}
  </div>
</div>`
        )
        .join('')
    } finally {
      if (probe.parentNode) {
        probe.parentNode.removeChild(probe)
      }
    }
  }

  const printPagesHtml = ref('')

  watch(
    () => [report.value, companyLogo.value, companyName.value, users.value.length, areas.value.length] as const,
    async ([rep]) => {
      if (!rep) {
        printPagesHtml.value = ''
        return
      }
      try {
        printPagesHtml.value = await buildPaginatedReportHtml(true)
      } catch {
        printPagesHtml.value = ''
      }
    },
    { immediate: true }
  )

  const openPdfPreview = async () => {
    if (!report.value) return
    showPdfPreviewModal.value = true
    previewHtml.value =
      '<div style="padding:48px 20px;text-align:center;color:#e2e8f0;font-family:Arial,sans-serif;font-size:14px;">Preparando páginas del reporte…</div>'
    previewHtml.value = await buildPaginatedReportHtml(false)
    setTimeout(() => {
      if (previewScrollContainer.value) {
        previewScrollContainer.value.scrollTop = 0
      }
    }, 40)
  }

  const printDirectly = async () => {
    if (!report.value) return
    const printWindow = window.open('', '_blank', 'width=880,height=1000')
    if (!printWindow) {
      await exportPDF()
      return
    }
    const printContent = await buildPaginatedReportHtml(true)
    printWindow.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(report.value.folio || 'Reporte')}</title>
  <style>
    @page { size: letter portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pdf-page-sheet {
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      padding: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      overflow: visible !important;
      page-break-after: always;
      break-after: page;
    }
    .pdf-page-sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  </style>
</head>
<body>
  ${printContent}
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 450);
    };
  </` + `script>
</body>
</html>`)
    printWindow.document.close()
  }

  const canEditReport = computed(() => {
    if (!report.value || !currentUser.value) return false
    const uid = Number((currentUser.value as any).id ?? (currentUser.value as any).idUsuario)
    return Number(report.value.creadoPor) === uid
  })

  const exportPDF = async () => {
    if (!report.value || isDownloading.value) return
    isDownloading.value = true

    const folioName = `${report.value.folio || 'reporte'}.pdf`
    let tempContainer: HTMLElement | null = null
    const prevScrollX = window.scrollX || window.pageXOffset || 0
    const prevScrollY = window.scrollY || window.pageYOffset || 0

    try {
      window.scrollTo(0, 0)

      const sheetsHtml = await buildPaginatedReportHtml(true)

      tempContainer = document.createElement('div')
      tempContainer.id = 'temp-pdf-export-container'
      tempContainer.style.position = 'fixed'
      tempContainer.style.top = '0'
      tempContainer.style.left = '0'
      tempContainer.style.width = `${PDF_SHEET_W_PX}px`
      tempContainer.style.zIndex = '-9999'
      tempContainer.style.background = '#ffffff'
      tempContainer.style.color = '#0f172a'
      tempContainer.style.margin = '0'
      tempContainer.style.padding = '0'
      tempContainer.style.pointerEvents = 'none'
      tempContainer.innerHTML = sheetsHtml
      document.body.appendChild(tempContainer)

      await waitForImagesInEl(tempContainer)
      await new Promise(resolve => setTimeout(resolve, 120))

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ])

      const sheetEls = Array.from(tempContainer.querySelectorAll('.pdf-page-sheet')) as HTMLElement[]
      if (sheetEls.length === 0) {
        throw new Error('No se generaron páginas para exportar.')
      }

      const pdfWidthMm = 215.9
      const pdfHeightMm = 279.4
      const pdf = new jsPDF({
        unit: 'mm',
        format: 'letter',
        orientation: 'portrait',
      })

      for (let pageIdx = 0; pageIdx < sheetEls.length; pageIdx++) {
        const sheetEl = sheetEls[pageIdx]!
        const pageCanvas = await html2canvas(sheetEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          scrollX: 0,
          scrollY: 0,
          width: PDF_SHEET_W_PX,
          height: PDF_SHEET_H_PX,
        })

        if (pageIdx > 0) {
          pdf.addPage('letter', 'portrait')
        }

        const pageImg = pageCanvas.toDataURL('image/jpeg', 0.96)
        // Cada hoja ya incluye su margen exacto de 1 cm (10 mm = 36 px) en los 4 lados y su cabecera con folio y página
        pdf.addImage(pageImg, 'JPEG', 0, 0, pdfWidthMm, pdfHeightMm)
      }

      pdf.save(folioName)
      toast.success('PDF descargado exactamente como la vista previa')
    } catch (clientErr) {
      console.error('Error generando PDF en navegador:', clientErr)

      try {
        const reportId = report.value.id || (report.value as any).idReporte || Number(route.params.id)
        const res = await client.get(`/reportes/${reportId}/pdf`, { responseType: 'blob' })
        if (res.data && res.data.size > 200) {
          const blob = new Blob([res.data], { type: 'application/pdf' })
          downloadBlob(blob, folioName)
          toast.success('PDF descargado correctamente')
          return
        }
      } catch (backupErr) {
        console.error('Fallback de servidor también falló:', backupErr)
      }

      toast.error('No se pudo generar el archivo automáticamente. Por favor abre "Vista Previa" y usa el botón "Imprimir".')
    } finally {
      if (tempContainer && tempContainer.parentNode) {
        tempContainer.parentNode.removeChild(tempContainer)
      }
      window.scrollTo(prevScrollX, prevScrollY)
      isDownloading.value = false
    }
  }

  const exportExcel = async () => {
    if (!report.value || isExporting.value) return
    isExporting.value = true
    try {
      const r = report.value
      const orig = getOrigenDetails()
      const escHtml = (v: any) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')

      const matsHtml =
        r.materiales && r.materiales.length > 0
          ? r.materiales
              .map(
                (m: any, idx: number) =>
                  `<tr><td>${idx + 1}</td><td>${escHtml(m.material)}</td><td>${escHtml(m.cantidad)}</td><td>${escHtml(m.unidad)}</td></tr>`
              )
              .join('')
          : `<tr><td colspan="4">Sin materiales registrados</td></tr>`

      const html = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"></head>
<body>
  <table border="1" style="border-collapse:collapse;">
    <tr><th colspan="4" style="background:#1e3a8a;color:#ffffff;font-size:14pt;padding:8px;">REPORTE DE TRABAJO ${escHtml(r.folio)} - ${escHtml(companyName.value)}</th></tr>
    <tr><td><b>Folio</b></td><td>${escHtml(r.folio)}</td><td><b>Estatus</b></td><td>${escHtml(r.estatusReporte)}</td></tr>
    <tr><td><b>Tipo</b></td><td>${escHtml(r.tipoReporte)}</td><td><b>Origen</b></td><td>${escHtml(orig.folio)} - ${escHtml(orig.asunto)}</td></tr>
    <tr><td><b>Categoría</b></td><td>${escHtml(r.categoria)}</td><td><b>Área</b></td><td>${escHtml(areaName.value)}</td></tr>
    <tr><td><b>Elaborado por</b></td><td>${escHtml(getUserName(r.creadoPor))}</td><td><b>Ejecutores</b></td><td>${escHtml(getEjecutoresNames(r.ejecutoresIds))}</td></tr>
    <tr><td><b>Responsable</b></td><td>${escHtml(displayResponsableNombre.value)}</td><td><b>Cargo</b></td><td>${escHtml(displayResponsableCargo.value)}</td></tr>
    <tr><td><b>Salida Base</b></td><td>${escHtml(r.horaSalidaBase ? formatDate(r.horaSalidaBase) : '---')}</td><td><b>Llegada a Sitio</b></td><td>${escHtml(r.horaLlegadaSitio ? formatDate(r.horaLlegadaSitio) : '---')}</td></tr>
    <tr><td><b>Inicio Trabajo</b></td><td>${escHtml(formatDate(r.fechaHoraInicio))}</td><td><b>Fin Trabajo</b></td><td>${escHtml(r.fechaHoraFin ? formatDate(r.fechaHoraFin) : '---')}</td></tr>
    <tr><td><b>Regreso a Base</b></td><td>${escHtml(r.horaRegresoABase ? formatDate(r.horaRegresoABase) : '---')}</td><td><b>Horas Trabajo Neto</b></td><td><b>${escHtml(totalHours.value)}</b></td></tr>
    <tr><td colspan="4"></td></tr>
    <tr><th colspan="4" style="background:#e2e8f0;text-align:left;">Falla Reportada</th></tr>
    <tr><td colspan="4">${escHtml(r.fallaReportada || 'N/A')}</td></tr>
    <tr><th colspan="4" style="background:#e2e8f0;text-align:left;">Desarrollo de Actividades</th></tr>
    <tr><td colspan="4">${escHtml(r.desarrolloActividades || 'Sin descripción')}</td></tr>
    <tr><th colspan="4" style="background:#e2e8f0;text-align:left;">Conclusión del Trabajo</th></tr>
    <tr><td colspan="4">${escHtml(r.conclusionTrabajo || 'Sin conclusión adicional')}</td></tr>
    <tr><td colspan="4"></td></tr>
    <tr><th colspan="4" style="background:#e2e8f0;text-align:left;">Materiales Utilizados</th></tr>
    <tr><th>#</th><th>Material</th><th>Cantidad</th><th>Unidad</th></tr>
    ${matsHtml}
  </table>
</body>
</html>`
      const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
      downloadBlob(blob, `reporte-${r.folio}.xls`)
      toast.success('Excel descargado correctamente')
    } catch {
      toast.error('No se pudo generar el Excel')
    } finally {
      isExporting.value = false
    }
  }
  void exportExcel

  // === Modal de Envío de Reporte por Correo ===
  // Control para mostrar u ocultar la funcionalidad de envío por correo
  const ENABLE_EMAIL_FEATURE = true
  const showEmailModal = ref(false)
  const isSendingEmail = ref(false)
  const emailRecipients = ref<string[]>([])
  const newEmailInput = ref('')
  const emailComment = ref('')

  const openEmailModal = () => {
    emailRecipients.value = []
    const cMail =
      empresa.value?.correoReportes ||
      empresa.value?.correo_reportes ||
      empresa.value?.correoContacto ||
      empresa.value?.correo_contacto ||
      (currentUser.value as any)?.dependencia?.correo_reportes ||
      ''
    if (cMail && !emailRecipients.value.includes(cMail)) {
      emailRecipients.value.push(cMail)
    }
    emailComment.value = ''
    newEmailInput.value = ''
    showEmailModal.value = true
  }

  const addRecipientEmail = () => {
    const raw = newEmailInput.value.trim()
    if (!raw) return
    const emails = raw.split(/[\s,;]+/).filter(Boolean)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    let count = 0
    for (const e of emails) {
      if (!emailRegex.test(e)) {
        toast.warning(`"${e}" no parece ser un correo válido`)
        continue
      }
      if (!emailRecipients.value.includes(e)) {
        emailRecipients.value.push(e)
        count++
      }
    }
    if (count > 0) {
      newEmailInput.value = ''
    }
  }

  const removeRecipientEmail = (idx: number) => {
    emailRecipients.value.splice(idx, 1)
  }

  const sendReportByEmail = async () => {
    if (!report.value) return
    const reportId = report.value.idReporte || report.value.id || route.params.id
    if (!reportId) {
      toast.error('No se pudo identificar el reporte para enviar')
      return
    }
    if (emailRecipients.value.length === 0) {
      toast.warning('Agrega al menos un destinatario de correo')
      return
    }
    isSendingEmail.value = true
    try {
      const res = await client.post(`/reportes/${reportId}/enviar-correo`, {
        destinatarios: emailRecipients.value,
        comentario: emailComment.value || null,
      })
      showEmailModal.value = false
      emailRecipients.value = []
      emailComment.value = ''
      newEmailInput.value = ''
      toast.success(res.data?.message || 'Reporte enviado por correo exitosamente')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo enviar el correo del reporte')
    } finally {
      isSendingEmail.value = false
    }
  }

  // === Print helpers ===
  // Datos de la empresa (logotipo y nombre) para el encabezado del PDF/impresión.
  const empresa = ref<any>(null)
  const loadEmpresa = async () => {
    try {
      const res = await client.get('/empresa').then(r => r.data)
      empresa.value = res.data || res
    } catch {
      empresa.value = null
    }
  }

  const companyName = computed(() => {
    return empresa.value?.nombre || (currentUser.value as any)?.dependencia?.nombre || 'Empresa'
  })

  const companyLogo = computed(() => empresa.value?.logo || '')

  const getResponsableUser = computed(() => {
    if (!report.value || !report.value.responsableId) return null
    return users.value.find((u: any) => u.id === report.value!.responsableId) || null
  })

  const displayResponsableNombre = computed(() => {
    if (!report.value) return 'Sin Asignar'
    if (report.value.responsableTexto) return report.value.responsableTexto
    return getUserName(report.value.responsableId ?? null)
  })

  const displayResponsableCargo = computed(() => {
    if (!report.value) return '---'
    if (report.value.cargoTexto) return report.value.cargoTexto
    if (getResponsableUser.value) return getRoleText(getResponsableUser.value.rol)
    return '---'
  })

  const getRoleText = (rol: number) => {
    switch (rol) {
      case 0:
        return 'Usuario Básico'
      case 1:
        return 'Administrador Técnico'
      case 2:
        return 'Administrador Comercial'
      case 3:
        return 'Técnico'
      default:
        return 'Desconocido'
    }
  }

  const formatDateShort = (dateString: string) => {
    return formatLocalDateShort(dateString) || '---'
  }

  const formatTimeOnly = (dateString: string) => {
    const d = parseLocalDate(dateString)
    if (!d) return '--:--'
    return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  }

  const totalHours = computed(() => {
    if (!report.value) return '0h 0m'
    return calcNetHoursText(report.value.fechaHoraInicio, report.value.fechaHoraFin)
  })

  const dragHours = computed(() => {
    if (!report.value || !report.value.esEnTercero) return '0h 0m'
    return calcDragHoursText(
      report.value.horaSalidaBase,
      report.value.horaLlegadaSitio,
      report.value.fechaHoraFin,
      report.value.horaRegresoABase
    )
  })

  const areaName = computed(() => {
    if (!report.value) return '---'
    if (report.value.idSubdependencia === undefined || report.value.idSubdependencia === null) {
      return (report.value as any).areaTexto || 'Área General'
    }
    const a = areas.value.find((x: any) => x.id === report.value!.idSubdependencia)
    return a ? a.nombre : ((report.value as any).areaTexto || `Área #${report.value.idSubdependencia}`)
  })
</script>

<template>
  <div class="report-view-root">
    <div class="page-container-detail-report" ref="reportContent">
      <div v-if="report">
        <!-- Header -->
        <header class="report-header">
          <button @click="goBack" class="btn-back" data-html2canvas-ignore="true">
            <ArrowLeft :size="18" />
            <span>Regresar a la lista</span>
          </button>

          <div class="header-title-container">
            <div class="header-title">
              <span class="folio-badge">{{ report.folio }}</span>
              <h1>Reporte de Trabajo</h1>
            </div>
            <div class="header-actions" data-html2canvas-ignore="true">
              <button class="btn-secondary" @click="openPdfPreview" title="Ver formato de reporte antes de descargar">
                <Eye :size="16" />
                <span>Vista Previa</span>
              </button>
              <button class="btn-primary" @click="exportPDF" :disabled="isDownloading">
                <span v-if="isDownloading">⏳ Generando...</span>
                <span v-else>⬇️ Descargar PDF</span>
              </button>
              <button v-if="ENABLE_EMAIL_FEATURE" class="btn-secondary" @click="openEmailModal" title="Enviar reporte en PDF por correo electrónico">
                <Mail :size="16" />
                <span>Enviar por Correo</span>
              </button>
              <button v-if="canEditReport" class="btn-secondary" @click="openEditModal">
                Editar Reporte
              </button>
            </div>
          </div>
        </header>

        <!-- Upper banner -->
        <div class="card quick-meta-bar">
          <div class="meta-item">
            <span class="meta-label">Estatus</span>
            <span
              class="status-pill"
              :class="
                report.estatusReporte === 'Cerrado / Trabajo Finalizado'
                  ? 'pill-success'
                  : 'pill-warning'
              "
            >
              {{
                report.estatusReporte === 'Cerrado / Trabajo Finalizado'
                  ? 'FINALIZADO'
                  : 'TRABAJO PARCIAL'
              }}
            </span>
          </div>

          <div class="divider-vertical"></div>

          <div class="meta-item">
            <span class="meta-label">Elaborado por</span>
            <div class="person-info">
              <User :size="18" class="icon" />
              <div class="name">{{ getUserName(report.creadoPor) }}</div>
            </div>
          </div>

          <div class="divider-vertical"></div>

          <div class="meta-item">
            <span class="meta-label">Responsable</span>
            <div class="person-info">
              <User :size="18" class="icon" />
              <div class="name">{{ displayResponsableNombre }}</div>
            </div>
          </div>

          <div class="divider-vertical"></div>

          <div class="meta-item">
            <span class="meta-label">Dependencia / Área</span>
            <div class="person-info">
              <Building2 :size="18" class="icon" />
              <div class="name">{{ areaName }}</div>
            </div>
          </div>
        </div>

        <!-- Report grid -->
        <div class="report-grid">
          <!-- Main col -->
          <div class="main-column">
            <div class="card description-card" v-if="report.fallaReportada">
              <h2>Falla Reportada</h2>
              <div class="description-text-scroll">
                <p class="description-text">{{ report.fallaReportada }}</p>
              </div>
              <button
                v-if="report.fallaReportada.length > 200"
                class="view-full-preview-btn"
                @click="openPdfPreview"
                type="button"
              >
                <Eye :size="13" /> Ver completo en Vista Previa
              </button>
            </div>

            <div class="card description-card">
              <h2>Desarrollo de Actividades</h2>
              <div class="description-text-scroll">
                <p class="description-text">
                  {{ report.desarrolloActividades || 'Sin descripción.' }}
                </p>
              </div>
              <button
                v-if="(report.desarrolloActividades || '').length > 200"
                class="view-full-preview-btn"
                @click="openPdfPreview"
                type="button"
              >
                <Eye :size="13" /> Ver completo en Vista Previa
              </button>
            </div>

            <div class="card description-card">
              <h2>Conclusión del Trabajo</h2>
              <div class="description-text-scroll">
                <p class="description-text" v-if="report.conclusionTrabajo">
                  {{ report.conclusionTrabajo }}
                </p>
                <p class="description-text" v-else>
                  {{
                    report.estatusReporte === 'Cerrado / Trabajo Finalizado'
                      ? 'Trabajo finalizado satisfactoriamente.'
                      : 'Trabajo en proceso, pendiente de finalización.'
                  }}
                </p>
              </div>
              <button
                v-if="(report.conclusionTrabajo || '').length > 200"
                class="view-full-preview-btn"
                @click="openPdfPreview"
                type="button"
              >
                <Eye :size="13" /> Ver completo en Vista Previa
              </button>
            </div>

            <div
              class="card materials-card"
              v-if="report.materiales && report.materiales.length > 0"
            >
              <h2>Materiales Utilizados</h2>
              <div class="description-text-scroll" style="max-height: 190px;">
                <ul class="materials-list">
                  <li v-for="mat in report.materiales" :key="mat.idItem">
                    <span class="mat-name"
                      ><Wrench :size="14" class="inline-icon" /> {{ mat.material }}</span
                    >
                    <span class="mat-qty">{{ mat.cantidad }} {{ mat.unidad }}</span>
                  </li>
                </ul>
              </div>
            </div>

            <div class="card description-card">
              <h2>Evidencias</h2>
              <div
                class="evidence-grid evidence-grid-scroll"
                v-if="report.evidenciaFotografica && report.evidenciaFotografica.length > 0"
              >
                <div
                  class="evidence-item"
                  v-for="(item, idx) in report.evidenciaFotografica"
                  :key="idx"
                >
                  <img
                    v-if="isImageEvidence(item)"
                    :src="item.url"
                    class="evidence-img cursor-pointer"
                    alt="Evidencia"
                    @click="previewUrl = item.url"
                    title="Haz clic para ampliar"
                  />
                  <a
                    v-else
                    :href="item.url"
                    target="_blank"
                    rel="noopener"
                    class="evidence-doc-link"
                    :title="item.nombre"
                  >
                    <FileText :size="18" />
                    <span>{{ item.nombre || 'Documento adjunto' }}</span>
                  </a>
                  <p class="evidence-comment-text text-sm text-gray-600 mt-2">
                    {{ item.comentario || 'Sin comentario' }}
                  </p>
                </div>
              </div>
              <button
                v-if="report.evidenciaFotografica && report.evidenciaFotografica.length > 4"
                class="view-full-preview-btn mt-2"
                @click="openPdfPreview"
                type="button"
              >
                <Eye :size="13" /> Ver todas las fotos en Vista Previa
              </button>
              <p class="description-text" v-else-if="!report.evidenciaFotografica || report.evidenciaFotografica.length === 0" style="color: #94a3b8; font-style: italic">
                No se han agregado fotos.
              </p>
            </div>

            <!-- History Timeline -->
            <div
              class="timeline-section"
              v-if="report.historialModificaciones && report.historialModificaciones.length > 0"
              data-html2canvas-ignore="true"
            >
              <h2 class="timeline-heading">Historial de Modificaciones</h2>
              <div class="timeline">
                <div
                  class="timeline-item"
                  v-for="mod in report.historialModificaciones"
                  :key="mod.idModificacion"
                >
                  <div class="timeline-dot"></div>
                  <div class="timeline-content card">
                    <div class="flex justify-between items-start">
                      <strong class="timeline-user">{{ getUserName(mod.idUsuario) }}</strong>
                      <span class="timeline-date">{{ formatDate(mod.fechaModificacion) }}</span>
                    </div>
                    <p class="timeline-desc">{{ mod.descripcion }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Side col -->
          <div class="side-column">
            <div class="card meta-card">
              <div class="meta-section">
                <h3>Origen</h3>
                <div class="origin-info">
                  <FileText :size="16" class="icon" />
                  <div>
                    <strong>{{ getOrigenDetails().folio }}</strong>
                    <div class="text-sm text-slate-500 mt-1" v-if="getOrigenDetails().asunto">
                      {{ getOrigenDetails().asunto }}
                    </div>
                  </div>
                </div>
              </div>

              <div class="divider"></div>

              <div class="meta-section">
                <h3>Ejecutores</h3>
                <div class="person-info mt-2">
                  <CheckCircle2 :size="16" class="icon" />
                  <div class="name group-names">{{ getEjecutoresNames(report.ejecutoresIds) }}</div>
                </div>
              </div>

              <div class="divider"></div>

              <div class="meta-section">
                <h3>Tiempos</h3>
                <div class="date-info">
                  <Calendar :size="16" class="icon" />
                  <span
                    ><strong>Elaboración:</strong> <br />{{
                      formatDate(report.fechaElaboracion)
                    }}</span
                  >
                </div>
                <div v-if="report.esEnTercero && report.horaSalidaBase" class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Salida Base:</strong> <br />{{
                      formatDate(report.horaSalidaBase)
                    }}</span
                  >
                </div>
                <div v-if="report.esEnTercero && report.horaLlegadaSitio" class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Llegada a Sitio:</strong> <br />{{
                      formatDate(report.horaLlegadaSitio)
                    }}</span
                  >
                </div>
                <div class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Inicio Trabajo:</strong> <br />{{
                      formatDate(report.fechaHoraInicio)
                    }}</span
                  >
                </div>
                <div v-if="report.fechaHoraFin" class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Fin Trabajo:</strong> <br />{{ formatDate(report.fechaHoraFin) }}</span
                  >
                </div>
                <div v-if="report.esEnTercero && report.horaRegresoABase" class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Regreso a Base:</strong> <br />{{
                      formatDate(report.horaRegresoABase)
                    }}</span
                  >
                </div>
                <div class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Horas de trabajo neto:</strong> <br />{{ totalHours }}</span
                  >
                </div>
                <div v-if="report.esEnTercero" class="date-info mt-2">
                  <Clock :size="16" class="icon" />
                  <span
                    ><strong>Tiempo de arrastre:</strong> <br />{{ dragHours }}</span
                  >
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="error-state">
        <h2>Reporte no encontrado u Oculto</h2>
        <p>El reporte con este ID no existe o no pertenece a tu dependencia.</p>
        <button @click="goBack" class="btn-back mt-4">Regresar a la lista</button>
      </div>

      <!-- Full Edit Modal Overlay (#13) -->
      <div v-if="showEditModal" class="modal-overlay">
        <div class="modal-content modal-content-wide">
          <header class="modal-header">
            <h2>Editar Reporte Técnico ({{ report?.folio }})</h2>
            <button class="btn-close" @click="showEditModal = false">&times;</button>
          </header>
          <div class="modal-body modal-body-scroll">
            <!-- Sección 1: Categoría y Retrabajo -->
            <div class="edit-section">
              <h3 class="edit-section-title">Sección 1 — Tipo y Categoría</h3>
              <div class="grid-3-cols">
                <div class="form-group">
                  <label>Tipo de reporte</label>
                  <input
                    type="text"
                    :value="report?.tipoReporte"
                    disabled
                    class="form-control bg-disabled"
                  />
                </div>
                <div class="form-group">
                  <label>Categoría del trabajo *</label>
                  <select v-model="editForm.categoria" class="form-control">
                    <option value="Mantenimiento Preventivo">Mantenimiento Preventivo</option>
                    <option value="Mantenimiento Correctivo">Mantenimiento Correctivo</option>
                    <option value="Instalación">Instalación</option>
                    <option value="Mejora">Mejora</option>
                    <option value="Diagnóstico">Diagnóstico</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>¿Es retrabajo?</label>
                  <select v-model="editForm.esRetrabajo" class="form-control">
                    <option :value="false">No</option>
                    <option :value="true">Sí</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Sección 2: Ubicación y Responsable -->
            <div class="edit-section">
              <h3 class="edit-section-title">Sección 2 — Ubicación y Responsable</h3>
              <div class="grid-3-cols">
                <div class="form-group">
                  <label>Área / Subdependencia</label>
                  <select v-model="editForm.idSubdependencia" class="form-control">
                    <option :value="null">Sin área específica</option>
                    <option v-for="a in areas" :key="a.id" :value="a.id">
                      {{ a.nombre }}
                    </option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Responsable *</label>
                  <input
                    type="text"
                    v-model="editForm.responsableTexto"
                    placeholder="Nombre del responsable..."
                    class="form-control"
                  />
                </div>
                <div class="form-group">
                  <label>Cargo del responsable</label>
                  <input
                    type="text"
                    v-model="editForm.cargoTexto"
                    placeholder="Ej. Jefe de Mantenimiento"
                    class="form-control"
                  />
                </div>
              </div>
            </div>

            <!-- Sección 3: Personal Ejecutor -->
            <div class="edit-section">
              <div class="edit-section-header-row">
                <h3 class="edit-section-title">Sección 3 — Personal Ejecutor (máx 4)</h3>
                <button
                  type="button"
                  class="btn-add-small"
                  @click="addEditEjecutor"
                  v-if="editForm.ejecutoresIds.length < 4"
                >
                  <Plus :size="14" /> Agregar ejecutor
                </button>
              </div>
              <div v-if="editForm.ejecutoresIds.length === 0" class="empty-hint">
                No hay ejecutores adicionales seleccionados.
              </div>
              <div
                v-for="(_, index) in editForm.ejecutoresIds"
                :key="index"
                class="dynamic-row"
              >
                <select v-model="editForm.ejecutoresIds[index]" class="form-control">
                  <option :value="0" disabled>Selecciona un técnico...</option>
                  <option
                    v-for="tech in availableTechniciansForEdit"
                    :key="tech.id"
                    :value="tech.id"
                  >
                    {{ tech.nombre }} {{ tech.apellidos }} ({{ tech.numero_empleado || 'S/N' }})
                  </option>
                </select>
                <button
                  type="button"
                  class="btn-remove-small"
                  @click="removeEditEjecutor(index)"
                  title="Quitar ejecutor"
                >
                  <Trash2 :size="15" />
                </button>
              </div>
            </div>

            <!-- Sección 4: Generales y Tiempos -->
            <div class="edit-section">
              <h3 class="edit-section-title">Sección 4 — Generales y Tiempos</h3>
              <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 14px">
                <input
                  id="editEsEnTercero"
                  v-model="editForm.esEnTercero"
                  type="checkbox"
                  style="width: 16px; height: 16px; cursor: pointer"
                />
                <label
                  for="editEsEnTercero"
                  style="margin: 0; font-weight: 500; cursor: pointer; color: #334155"
                >
                  ¿Las actividades son en instalaciones del cliente o un tercero?
                </label>
              </div>
              <div class="grid-3-cols">
                <div v-if="editForm.esEnTercero" class="form-group">
                  <label>Hora de salida base</label>
                  <input
                    v-model="editForm.horaSalidaBase"
                    type="datetime-local"
                    class="form-control"
                  />
                </div>
                <div v-if="editForm.esEnTercero" class="form-group">
                  <label>Hora de llegada a sitio</label>
                  <input
                    v-model="editForm.horaLlegadaSitio"
                    type="datetime-local"
                    class="form-control"
                  />
                </div>
                <div class="form-group">
                  <label>Hora de inicio trabajo *</label>
                  <input
                    v-model="editForm.fechaHoraInicio"
                    type="datetime-local"
                    class="form-control"
                  />
                </div>
                <div class="form-group">
                  <label>Hora de fin trabajo *</label>
                  <input
                    v-model="editForm.fechaHoraFin"
                    type="datetime-local"
                    class="form-control"
                  />
                </div>
                <div v-if="editForm.esEnTercero" class="form-group">
                  <label>Hora de regreso a base *</label>
                  <input
                    v-model="editForm.horaRegresoABase"
                    type="datetime-local"
                    class="form-control"
                  />
                </div>
                <div class="form-group">
                  <label>Horas de trabajo neto</label>
                  <div class="net-hours-badge">{{ editTotalHours }}</div>
                </div>
                <div v-if="editForm.esEnTercero" class="form-group">
                  <label>Tiempo de arrastre</label>
                  <div class="net-hours-badge">{{ editDragHours }}</div>
                </div>
              </div>

              <div class="form-group mt-3">
                <label>Descripción de la falla reportada</label>
                <textarea
                  v-model="editForm.fallaReportada"
                  rows="2"
                  class="form-control"
                  placeholder="Describe la falla reportada..."
                ></textarea>
              </div>

              <div class="form-group mt-3">
                <label>Desarrollo de las actividades *</label>
                <textarea
                  v-model="editForm.desarrolloActividades"
                  rows="4"
                  class="form-control"
                  placeholder="Describe detalladamente las actividades realizadas..."
                ></textarea>
              </div>
            </div>

            <!-- Sección 5: Materiales, Evidencias y Conclusión -->
            <div class="edit-section">
              <div class="edit-section-header-row">
                <h3 class="edit-section-title">Sección 5 — Materiales Utilizados</h3>
                <button type="button" class="btn-add-small" @click="addEditMaterialRow">
                  <Plus :size="14" /> Agregar material
                </button>
              </div>
              <div v-if="editForm.materiales.length === 0" class="empty-hint">
                No se han agregado materiales. Haz clic en "Agregar material" si utilizaste refacciones.
              </div>
              <div
                v-for="(item, index) in editForm.materiales"
                :key="index"
                class="material-edit-row"
              >
                <span class="mat-idx">#{{ index + 1 }}</span>
                <input
                  type="text"
                  v-model="item.material"
                  placeholder="Descripción del material..."
                  class="form-control"
                />
                <input
                  type="number"
                  v-model.number="item.cantidad"
                  min="1"
                  class="form-control mat-qty-input"
                />
                <select v-model="item.unidad" class="form-control mat-unit-select">
                  <option value="Pieza">Pieza</option>
                  <option value="Metro">Metro</option>
                  <option value="Litro">Litro</option>
                  <option value="Kilo">Kilo</option>
                  <option value="Caja">Caja</option>
                  <option value="Rollo">Rollo</option>
                  <option value="Par">Par</option>
                  <option value="Juego">Juego</option>
                </select>
                <button
                  type="button"
                  class="btn-remove-small"
                  @click="removeEditMaterialRow(index)"
                  title="Quitar material"
                >
                  <Trash2 :size="15" />
                </button>
              </div>

              <!-- Evidencias Fotográficas -->
              <div class="edit-section-header-row mt-4">
                <h3 class="edit-section-title">
                  Evidencias Fotográficas ({{ editForm.evidenciaFotografica.length }}/20)
                </h3>
                <button type="button" class="btn-add-small" @click="triggerEditFileInput">
                  <Upload :size="14" /> Subir fotos / archivos
                </button>
                <input
                  ref="editFileInput"
                  type="file"
                  multiple
                  accept="image/*,.pdf,.csv,.xls,.xlsx"
                  style="display: none"
                  @change="onEditFileChange"
                />
              </div>

              <div v-if="editForm.evidenciaFotografica.length === 0" class="empty-hint">
                No hay evidencias adjuntas. Puedes subir fotografías o documentos nuevos.
              </div>
              <div v-else class="edit-evidence-grid">
                <div
                  v-for="(ev, idx) in editForm.evidenciaFotografica"
                  :key="idx"
                  class="edit-evidence-card"
                >
                  <div class="edit-evidence-preview">
                    <img
                      v-if="isImageEvidence(ev)"
                      :src="ev.url"
                      alt="Evidencia"
                      class="edit-evidence-img"
                    />
                    <div v-else class="edit-evidence-doc">
                      <FileText :size="20" />
                      <span>{{ ev.nombre || 'Documento' }}</span>
                    </div>
                    <button
                      v-if="isImageEvidence(ev)"
                      type="button"
                      class="btn-edit-ev"
                      title="Editar foto"
                      @click="openEditImageEditor(idx)"
                    >
                      <Pencil :size="13" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      class="btn-delete-ev"
                      title="Eliminar evidencia"
                      @click="removeEditEvidence(idx)"
                    >
                      &times;
                    </button>
                  </div>
                  <input
                    type="text"
                    v-model="ev.comentario"
                    placeholder="Descripción de la foto..."
                    class="form-control mt-2"
                  />
                </div>
              </div>

              <!-- Estatus y Conclusión -->
              <div class="grid-2-cols mt-4">
                <div class="form-group">
                  <label>Estatus del Reporte</label>
                  <select v-model="editForm.estatusReporte" class="form-control">
                    <option value="Abierto / Trabajo Parcial">
                      Abierto (no se finaliza)
                    </option>
                    <option value="Cerrado / Trabajo Finalizado">
                      Cerrado (finalizado)
                    </option>
                    <option value="Descartado / Cancelado">Descartado / Cancelado</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Conclusión del trabajo</label>
                  <textarea
                    v-model="editForm.conclusionTrabajo"
                    rows="2"
                    class="form-control"
                    placeholder="Comentarios sobre la conclusión del trabajo..."
                  ></textarea>
                </div>
              </div>
            </div>
          </div>
          <footer class="modal-footer">
            <button
              class="btn-cancel"
              @click="showEditModal = false"
              :disabled="isSavingEdit"
            >
              Cancelar
            </button>
            <button class="btn-save" @click="saveReportEdit" :disabled="isSavingEdit">
              {{ isSavingEdit ? 'Guardando...' : 'Guardar Cambios' }}
            </button>
          </footer>
        </div>
      </div>

      <!-- Modal Vista Previa del PDF -->
      <div v-if="showPdfPreviewModal" class="modal-overlay">
        <div class="modal-content" style="max-width: 880px; width: 95%; max-height: 94vh; display: flex; flex-direction: column; padding: 0; overflow: hidden; background: #ffffff; border-radius: 8px; box-shadow: 0 20px 40px rgba(0,0,0,0.35);">
          <header class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; border-bottom: 1px solid #e2e8f0; background: #ffffff; flex-shrink: 0;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <Eye :size="18" style="color: #2563eb;" />
              <h2 style="font-size: 1.05rem; font-weight: 700; margin: 0; color: #0f172a;">Vista Previa del Reporte ({{ report?.folio }})</h2>
            </div>
            <div style="display: flex; align-items: center; gap: 10px;">
              <button class="btn-secondary" style="padding: 6px 12px; font-size: 0.85rem;" @click="printDirectly" title="Imprimir o guardar directamente como PDF">
                🖨️ Imprimir
              </button>
              <button class="btn-primary" style="padding: 6px 14px; font-size: 0.85rem;" @click="exportPDF" :disabled="isDownloading">
                {{ isDownloading ? '⏳ Generando...' : '⬇️ Descargar PDF' }}
              </button>
              <button class="btn-close" @click="showPdfPreviewModal = false" style="background: none; border: none; font-size: 26px; cursor: pointer; color: #64748b; line-height: 1;">
                &times;
              </button>
            </div>
          </header>

          <div
            ref="previewScrollContainer"
            class="pdf-preview-viewport"
            style="padding: 24px 16px; overflow-y: auto; background: #525659; flex: 1; display: block; -webkit-overflow-scrolling: touch;"
          >
            <div
              id="pdf-preview-sheet"
              style="width: 780px; max-width: 100%; margin: 0 auto; display: block;"
              v-html="previewHtml"
            ></div>
          </div>

          <footer class="modal-footer" style="padding: 12px 20px; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 10px; background: #ffffff; flex-shrink: 0;">
            <button class="btn-cancel" @click="showPdfPreviewModal = false">
              Cerrar
            </button>
            <button class="btn-secondary" @click="printDirectly">
              🖨️ Imprimir
            </button>
            <button class="btn-save" @click="exportPDF" :disabled="isDownloading">
              {{ isDownloading ? '⏳ Generando...' : '⬇️ Descargar PDF' }}
            </button>
          </footer>
        </div>
      </div>

      <!-- Image Preview Modal (On-Screen View Only) -->
      <div class="modal-overlay" v-if="previewUrl">
        <div class="modal-content-img" @click.stop>
          <button class="btn-close-modal" @click="previewUrl = null">&times;</button>
          <img :src="previewUrl" class="img-preview-full" alt="Vista previa detallada" />
        </div>
      </div>

      <!-- Modal Enviar Reporte por Correo (Oculto temporalmente) -->
      <div v-if="ENABLE_EMAIL_FEATURE && showEmailModal" class="modal-overlay">
        <div class="modal-content" style="max-width: 520px; width: 92%; background: white; border-radius: 8px; padding: 20px;">
          <div class="modal-header flex items-center justify-between pb-3 border-b border-slate-200">
            <div class="flex items-center gap-2">
              <Mail class="text-blue-600" :size="20" />
              <h3 class="m-0 text-base font-bold text-slate-800">Enviar Reporte por Correo ({{ report.folio }})</h3>
            </div>
            <button
              type="button"
              class="text-slate-400 hover:text-slate-600 text-2xl leading-none cursor-pointer"
              @click="showEmailModal = false"
            >&times;</button>
          </div>

          <div class="modal-body py-4">
            <p class="text-xs text-slate-600 mb-3">
              El sistema generará el archivo oficial en PDF y lo enviará adjunto a las siguientes direcciones de correo:
            </p>

            <!-- Lista de correos agregados -->
            <label class="block text-xs font-semibold text-slate-700 mb-1.5">Destinatarios:</label>
            <div class="flex flex-wrap gap-1.5 mb-3 p-2 bg-slate-50 border border-slate-200 rounded min-h-[42px] items-center">
              <span
                v-for="(email, idx) in emailRecipients"
                :key="idx"
                class="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-full text-xs font-semibold"
              >
                <Mail :size="12" class="text-blue-500" />
                {{ email }}
                <button
                  type="button"
                  @click="removeRecipientEmail(idx)"
                  class="text-blue-400 hover:text-red-600 rounded-full p-0.5 transition-colors cursor-pointer"
                  title="Eliminar"
                >
                  <X :size="12" />
                </button>
              </span>
              <span v-if="emailRecipients.length === 0" class="text-xs text-slate-400 italic">
                Sin destinatarios. Agrega al menos uno abajo.
              </span>
            </div>

            <!-- Input para añadir correos -->
            <div class="flex gap-2 mb-4">
              <input
                type="email"
                v-model="newEmailInput"
                @keydown.enter.prevent="addRecipientEmail"
                placeholder="correo@ejemplo.com"
                class="flex-1 text-xs rounded border border-slate-300 px-3 py-2 focus:outline-none focus:border-blue-500 bg-white"
              />
              <button
                type="button"
                @click="addRecipientEmail"
                class="btn-outline flex items-center gap-1 px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus :size="14" />
                Añadir
              </button>
            </div>

            <!-- Comentario opcional -->
            <div class="mb-2">
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nota o mensaje adicional en el correo (opcional):</label>
              <textarea
                v-model="emailComment"
                rows="2"
                placeholder="Mensaje o indicaciones adicionales..."
                class="w-full text-xs rounded border border-slate-300 p-2 focus:outline-none focus:border-blue-500 bg-white"
              ></textarea>
            </div>
          </div>

          <div class="modal-footer flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              class="btn-secondary text-xs px-3 py-1.5 cursor-pointer"
              @click="showEmailModal = false"
              :disabled="isSendingEmail"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="btn-primary flex items-center gap-1.5 text-xs px-4 py-1.5 cursor-pointer"
              @click="sendReportByEmail"
              :disabled="isSendingEmail"
            >
              <Send :size="14" />
              {{ isSendingEmail ? 'Enviando...' : 'Enviar Reporte en PDF' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- OVERLAY DE CARGA ELEGANTE MIENTRAS SE GENERA EL PDF -->
    <div
      v-if="isDownloading"
      style="position: fixed; inset: 0; z-index: 999999; background: rgba(15, 23, 42, 0.45); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center;"
    >
      <div style="background: #ffffff; padding: 26px 36px; border-radius: 12px; box-shadow: 0 20px 45px rgba(0,0,0,0.25); text-align: center; max-width: 320px;">
        <div style="font-size: 30px; margin-bottom: 8px;">⏳</div>
        <div style="font-family: inherit; font-size: 15px; font-weight: 600; color: #0f172a; margin-bottom: 4px;">Generando PDF...</div>
        <div style="font-family: inherit; font-size: 12px; color: #64748b;">Preparando documento en alta resolución</div>
      </div>
    </div>

    <!-- ===== PRINT-ONLY FORMAL DOCUMENT (UNIFICADO CON CABECERA REPETIBLE Y MARGEN 1 CM) ===== -->
    <div v-if="report" class="print-report-document" v-html="printPagesHtml"></div>

    <!-- Editor de fotos estilo WhatsApp Web -->
    <EvidenceImageEditorModal
      v-model="showEditImageEditor"
      :image-src="editingImageSrc"
      :file-name="editingImageName"
      @save="onEditImageSaved"
    />
  </div>
</template>

<style scoped lang="scss">
  .page-container-detail-report {
    max-width: 1200px;
    margin: 0 auto;
    padding: 1rem 0;
  }

  .report-header {
    margin-bottom: 1.25rem;
  }

  .btn-back {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: none;
    border: none;
    color: #64748b;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
    margin-bottom: 0.75rem;
    transition: color 0.2s;

    &:hover {
      color: #0f172a;
    }
  }

  .header-title-container {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }

  .header-title {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    .folio-badge {
      align-self: flex-start;
      background: #e2e8f0;
      color: #475569;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.5px;
    }

    h1 {
      font-size: 2rem;
      color: #0f172a;
      margin: 0;
      line-height: 1.2;
    }
  }

  .header-actions {
    display: flex;
    gap: 12px;
  }

  .btn-primary {
    background-color: #3b82f6;
    color: white;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    border: none;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    transition: background-color 0.2s;

    &:hover {
      background-color: #2563eb;
    }
  }

  .btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background-color: white;
    border: 1px solid #cbd5e1;
    color: #334155;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    transition: background-color 0.2s;

    &:hover {
      background-color: #f8fafc;
    }
  }

  .btn-survey {
    background-color: #fef3c7;
    border: 1px solid #fde68a;
    color: #92400e;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    transition: background-color 0.2s;
    display: inline-flex;
    align-items: center;
    gap: 8px;

    &:hover {
      background-color: #fde68a;
    }
  }

  .quick-meta-bar {
    display: flex;
    align-items: center;
    gap: 2.5rem;
    margin-bottom: 1.5rem;
    padding: 1rem 1.5rem;
  }

  .meta-item {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .divider-vertical {
    width: 1px;
    height: 40px;
    background: #e2e8f0;
  }

  .report-grid {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 2rem;
    align-items: start;
  }

  .card {
    background: white;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    padding: 1.25rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  }

  .description-card,
  .materials-card {
    margin-bottom: 1.5rem;

    h2 {
      font-size: 1.1rem;
      color: #0f172a;
      margin-bottom: 1rem;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 0.5rem;
    }

    .description-text {
      color: #334155;
      line-height: 1.6;
      font-size: 1rem;
      white-space: pre-wrap;
    }

    .description-text-scroll {
      max-height: 160px;
      overflow-y: auto;
      padding-right: 8px;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 transparent;

      &::-webkit-scrollbar {
        width: 6px;
      }
      &::-webkit-scrollbar-track {
        background: transparent;
      }
      &::-webkit-scrollbar-thumb {
        background-color: #cbd5e1;
        border-radius: 4px;
      }
    }

    .view-full-preview-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 10px;
      padding: 4px 10px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #2563eb;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s;

      &:hover {
        background: #dbeafe;
        color: #1d4ed8;
      }
    }
  }

  .materials-list {
    list-style: none;
    padding: 0;
    margin: 0;

    li {
      display: flex;
      justify-content: space-between;
      padding: 0.75rem 0;
      border-bottom: 1px solid #f1f5f9;

      &:last-child {
        border-bottom: none;
      }

      .mat-name {
        color: #0f172a;
        font-weight: 500;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .mat-qty {
        color: #64748b;
        font-size: 0.9rem;
        font-weight: 600;
      }
    }
  }

  .inline-icon {
    color: #cbd5e1;
  }

  .meta-card {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;

    h3 {
      font-size: 0.85rem;
      text-transform: uppercase;
      color: #94a3b8;
      font-weight: 700;
      margin-bottom: 0.75rem;
      letter-spacing: 0.5px;
    }
  }

  .divider {
    height: 1px;
    background: #e2e8f0;
    width: 100%;
  }

  .meta-label {
    color: #64748b;
    font-weight: 500;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .person-info,
  .origin-info {
    display: flex;
    align-items: flex-start;
    gap: 12px;

    .icon {
      color: #94a3b8;
      margin-top: 2px;
    }
    .name,
    strong {
      font-weight: 600;
      color: #0f172a;
      font-size: 0.95rem;
    }
    .group-names {
      line-height: 1.4;
    }
  }

  .date-info {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    color: #334155;
    font-size: 0.9rem;

    .icon {
      color: #94a3b8;
      margin-top: 2px;
    }
    strong {
      color: #0f172a;
      font-weight: 600;
      display: inline-block;
      margin-bottom: 2px;
    }
  }

  .status-pill {
    padding: 6px 14px;
    border-radius: 20px;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    display: inline-block;

    &.pill-warning {
      background: #fffbeb;
      color: #d97706;
    }
    &.pill-success {
      background: #dcfce7;
      color: #15803d;
    }
  }

  .error-state {
    padding: 4rem 2rem;
    text-align: center;

    h2 {
      color: #0f172a;
      margin-bottom: 0.5rem;
    }
    p {
      color: #64748b;
    }
  }

  /* Timeline specific styling */
  .timeline-section {
    margin-top: 2rem;

    .timeline-heading {
      font-size: 1.1rem;
      color: #0f172a;
      margin-bottom: 1rem;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 0.5rem;
      font-weight: 600;
    }
  }

  .timeline {
    position: relative;
    padding-left: 1.5rem;

    &::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0.4rem;
      width: 2px;
      background: #e2e8f0;
    }
  }

  .timeline-item {
    position: relative;
    margin-bottom: 1.5rem;

    &:last-child {
      margin-bottom: 0;
    }
  }

  .timeline-dot {
    position: absolute;
    top: 1.25rem;
    left: -1.7rem;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #3b82f6;
    border: 3px solid white;
    box-shadow: 0 0 0 1px #cbd5e1;
    z-index: 1;
  }

  .timeline-content {
    background: white;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    padding: 1rem;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);

    .timeline-user {
      color: #0f172a;
      font-size: 0.95rem;
    }
    .timeline-date {
      color: #64748b;
      font-size: 0.8rem;
    }
    .timeline-desc {
      color: #475569;
      font-size: 0.95rem;
      margin-top: 0.5rem;
      line-height: 1.4;
    }
  }

  /* Modal Styling */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(15, 23, 42, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 50;
    backdrop-filter: blur(2px);
  }

  .modal-content {
    background: white;
    border-radius: 12px;
    width: 100%;
    max-width: 500px;
    box-shadow:
      0 20px 25px -5px rgba(0, 0, 0, 0.1),
      0 10px 10px -5px rgba(0, 0, 0, 0.04);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.5rem;
    border-bottom: 1px solid #f1f5f9;

    h2 {
      font-size: 1.1rem;
      color: #0f172a;
      font-weight: 600;
      margin: 0;
    }
  }

  .btn-close {
    background: none;
    border: none;
    font-size: 1.5rem;
    color: #94a3b8;
    cursor: pointer;
    line-height: 1;
    transition: color 0.1s;
    &:hover {
      color: #ef4444;
    }
  }

  .modal-body {
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;

    label {
      font-size: 0.85rem;
      font-weight: 600;
      color: #475569;
    }
  }

  .form-control {
    padding: 0.6rem;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    font-size: 0.95rem;
    outline: none;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;

    &:focus {
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
    }
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
    padding: 1rem 1.5rem;
    background-color: #f8fafc;
    border-top: 1px solid #f1f5f9;
    border-radius: 0 0 12px 12px;
  }

  .btn-cancel {
    background: white;
    border: 1px solid #cbd5e1;
    color: #475569;
    padding: 0.5rem 1rem;
    border-radius: 6px;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;

    &:hover {
      background: #f1f5f9;
    }
  }

  .btn-save {
    background: #3b82f6;
    border: 1px solid transparent;
    color: white;
    padding: 0.5rem 1rem;
    border-radius: 6px;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;

    &:hover {
      background: #2563eb;
    }
  }

  .modal-content-wide {
    max-width: 920px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .modal-body-scroll {
    overflow-y: auto;
    max-height: calc(90vh - 135px);
  }

  .edit-section {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 1rem 1.25rem;
  }

  .edit-section-title {
    margin: 0 0 0.75rem 0;
    font-size: 0.95rem;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 0.45rem;
  }

  .edit-section-header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.75rem;

    .edit-section-title {
      margin: 0;
      border: none;
      padding: 0;
    }
  }

  .grid-2-cols {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1rem;
  }

  .grid-3-cols {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
  }

  .bg-disabled {
    background: #e2e8f0;
    color: #64748b;
    cursor: not-allowed;
  }

  .net-hours-badge {
    padding: 0.6rem 0.85rem;
    background: #e0f2fe;
    border: 1px solid #bae6fd;
    color: #0369a1;
    border-radius: 6px;
    font-weight: 700;
    font-size: 0.95rem;
  }

  .btn-add-small {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    color: #1d4ed8;
    padding: 0.4rem 0.75rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      background: #dbeafe;
    }
  }

  .btn-remove-small {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #dc2626;
    width: 34px;
    height: 34px;
    border-radius: 6px;
    cursor: pointer;
    flex-shrink: 0;

    &:hover {
      background: #fee2e2;
    }
  }

  .dynamic-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .material-edit-row {
    display: grid;
    grid-template-columns: 32px 1fr 90px 130px 36px;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.5rem;
  }

  .mat-idx {
    font-size: 0.8rem;
    font-weight: 700;
    color: #64748b;
    text-align: center;
  }

  .empty-hint {
    font-size: 0.85rem;
    color: #64748b;
    font-style: italic;
    padding: 0.4rem 0;
  }

  .edit-evidence-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 0.85rem;
  }

  .edit-evidence-card {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 0.6rem;
  }

  .edit-evidence-preview {
    position: relative;
    height: 115px;
    background: #f1f5f9;
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .edit-evidence-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .edit-evidence-doc {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-size: 0.75rem;
    color: #475569;
    padding: 0.5rem;
    text-align: center;
  }

  .btn-delete-ev {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: rgba(220, 38, 38, 0.9);
    color: white;
    border: none;
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .btn-edit-ev {
    position: absolute;
    top: 6px;
    left: 6px;
    height: 24px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.85);
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.25);
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 8px;
    transition: background 0.15s ease;

    &:hover {
      background: #2563eb;
    }
  }

  @media (max-width: 768px) {
    .report-grid {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .main-column,
    .side-column {
      width: 100%;
    }
    .header-title-container {
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .header-actions {
      flex-wrap: wrap;
      width: 100%;
      gap: 0.5rem;
    }
    .btn-primary,
    .btn-secondary {
      width: 100%;
    }
    .quick-meta-bar {
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
    }
    .divider-vertical {
      width: 100%;
      height: 1px;
    }
    .timeline {
      padding-left: 1rem;
      margin-left: 1.5rem;
    }
    .timeline::before {
      left: 0;
    }
    .timeline-dot {
      left: -2.15rem;
    }
    .modal-content {
      width: 90%;
      max-width: 400px;
      margin: 0 auto;
    }
  }

  /* Evidence grid (on-screen) */
  .evidence-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 1.25rem;
    margin-top: 0.75rem;

    &.evidence-grid-scroll {
      max-height: 290px;
      overflow-y: auto;
      padding-right: 6px;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 transparent;

      &::-webkit-scrollbar {
        width: 6px;
      }
      &::-webkit-scrollbar-track {
        background: transparent;
      }
      &::-webkit-scrollbar-thumb {
        background-color: #cbd5e1;
        border-radius: 4px;
      }
    }
  }
  .evidence-item {
    display: flex;
    flex-direction: column;
    width: 200px;
  }
  .evidence-img {
    width: 100%;
    height: 140px;
    object-fit: contain;
    background: #f8fafc;
    border-radius: 6px;
    border: 1px solid #cbd5e1;
    transition: box-shadow 0.2s;
  }
  .evidence-img:hover {
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  }
  .evidence-doc-link {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 72px;
    padding: 12px;
    border: 1px dashed #94a3b8;
    border-radius: 6px;
    background: #f8fafc;
    color: #334155;
    font-size: 0.8rem;
    font-weight: 600;
    text-decoration: none;
    word-break: break-all;
  }
  .evidence-doc-link:hover {
    border-color: #3b82f6;
    color: #1d4ed8;
    background: #eff6ff;
  }
  .evidence-comment-text {
    line-height: 1.3;
    white-space: pre-wrap;
    word-wrap: break-word;
  }

  /* Image Preview Modal */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.85);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 9999;
  }
  .modal-content-img {
    position: relative;
    max-width: 90vw;
    max-height: 90vh;
  }
  .img-preview-full {
    max-width: 100%;
    max-height: 90vh;
    object-fit: contain;
    border-radius: 4px;
  }
  .btn-close-modal {
    position: absolute;
    top: -40px;
    right: 0;
    background: none;
    border: none;
    color: white;
    font-size: 32px;
    font-weight: bold;
    cursor: pointer;
  }

  /* Print document is hidden on screen */
  .print-report-document {
    display: none;
  }

  @media print {
    @page {
      size: letter portrait;
      margin: 10mm;
    }

    body {
      padding: 0;
      margin: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    /* Hide the entire on-screen layout and modals */
    .page-container-detail-report,
    .modal-overlay {
      display: none !important;
    }

    /* Show the formal paginated print document */
    .print-report-document {
      display: block !important;
      font-family: Arial, Helvetica, sans-serif;
      color: #0f172a;
      padding: 0;
      margin: 0;
      width: 100%;
      max-width: 100%;
    }

    .print-report-document :deep(.pdf-page-sheet) {
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      padding: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      overflow: visible !important;
      page-break-after: always;
      break-after: page;
    }

    .print-report-document :deep(.pdf-page-sheet:last-child) {
      page-break-after: auto;
      break-after: auto;
    }
  }
</style>
