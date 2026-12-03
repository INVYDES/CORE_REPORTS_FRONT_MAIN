import { parseLocalDate } from './reportMeta'

const norm = (s?: string | null): string =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

export const isClosedStatus = (s?: string | null): boolean => /cerrad|finalizad|resuelt/.test(norm(s))
export const isDiscardedStatus = (s?: string | null): boolean => /descartad|cancelad/.test(norm(s))
export const isPartialStatus = (s?: string | null): boolean =>
  /parcial|abierto/.test(norm(s)) && !isClosedStatus(s)

export const toTs = (dateStr?: string | null): number => {
  if (!dateStr) return 0
  const t = parseLocalDate(dateStr)?.getTime()
  return typeof t === 'number' && !Number.isNaN(t) ? t : 0
}

export function buildReportsByOrigin(reports: any[]): Map<string, any[]> {
  const map = new Map<string, any[]>()
  for (const r of reports) {
    if (r.tipoReporte === 'Libre' || !r.origenDatosId) continue
    const key = `${r.tipoReporte}-${r.origenDatosId}`
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(r)
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        toTs(a.fechaHoraInicio || a.fechaElaboracion) - toTs(b.fechaHoraInicio || b.fechaElaboracion)
    )
  }
  return map
}

export function isReportRework(r: any, reportsByOrigin: Map<string, any[]>): boolean {
  if (r.esRetrabajo === true || r.es_retrabajo === true || r.es_retrabajo === 1) return true
  if (!r.origenDatosId || r.tipoReporte === 'Libre') return false
  const history = reportsByOrigin.get(`${r.tipoReporte}-${r.origenDatosId}`) ?? []
  const rTs = toTs(r.fechaHoraInicio || r.fechaElaboracion)
  return history.some(
    h =>
      Number(h.idReporte ?? h.id) !== Number(r.idReporte ?? r.id) &&
      isClosedStatus(h.estatusReporte ?? h.estatus) &&
      toTs(h.fechaHoraFin || h.fechaElaboracion) < rTs
  )
}

export function calcReworkPercent(myReports: any[], reportsByOrigin: Map<string, any[]>): number | null {
  const requestedWork = myReports.filter(
    r =>
      (r.tipoReporte === 'Ticket' || r.tipoReporte === 'Servicio Programado') &&
      !isDiscardedStatus(r.estatusReporte ?? r.estatus)
  )
  if (requestedWork.length === 0) return null
  const reworkCount = requestedWork.filter(r => isReportRework(r, reportsByOrigin)).length
  return Math.round((reworkCount / requestedWork.length) * 100)
}

export const SLA_WINDOWS_HOURS: Record<string, number> = {
  Alta: 24,
  Media: 48,
  Baja: 72,
}

export function calcSlaCompliance(
  tickets: any[],
  reportsByOrigin: Map<string, any[]>
): { percentage: number | null; totalResolved: number; insideSLA: number; withoutData: number } {
  let insideSLA = 0
  let totalResolved = 0
  let withoutData = 0

  for (const ticket of tickets) {
    const history = reportsByOrigin.get(`Ticket-${ticket.id}`) ?? []
    const closing = [...history]
      .reverse()
      .find(r => isClosedStatus(r.estatusReporte ?? r.estatus))
    const isResolved = isClosedStatus(ticket.estatus) || Boolean(closing)
    if (!isResolved) continue

    const solicitud = toTs(ticket.fechaSolicitud)
    const resolution = closing
      ? toTs(closing.fechaHoraFin || closing.fechaElaboracion)
      : toTs(ticket.fechaAtencion)

    if (!solicitud || !resolution || resolution < solicitud) {
      withoutData++
      continue
    }

    let limit = toTs(ticket.fechaLimite)
    if (!limit) {
      const hrs =
        typeof ticket.slaHoras === 'number' && ticket.slaHoras > 0
          ? ticket.slaHoras
          : SLA_WINDOWS_HOURS[ticket.prioridad] ?? 48
      limit = solicitud + hrs * 3_600_000
    }

    totalResolved++
    if (resolution <= limit) insideSLA++
  }

  return {
    percentage: totalResolved > 0 ? Math.round((insideSLA / totalResolved) * 100) : null,
    totalResolved,
    insideSLA,
    withoutData,
  }
}

export function calcHoursByTechnician(
  myReports: any[],
  selectedTechnician: number | null
): Map<number, number> {
  const map = new Map<number, number>()
  for (const report of myReports) {
    if (isDiscardedStatus(report.estatusReporte ?? report.estatus)) continue
    const start = toTs(report.fechaHoraInicio)
    const end = toTs(report.fechaHoraFin)
    if (!start || !end || end <= start) continue

    const diffHours = (end - start) / 3_600_000
    const rawIds: number[] = Array.isArray(report.ejecutoresIds) ? report.ejecutoresIds : []
    const fallback = Number(report.responsableId || report.creadoPor || 0)
    const uniqueIds = Array.from(
      new Set((rawIds.length ? rawIds : fallback ? [fallback] : []).map(Number).filter(Boolean))
    )

    for (const id of uniqueIds) {
      if (selectedTechnician !== null && id !== Number(selectedTechnician)) continue
      map.set(id, (map.get(id) ?? 0) + diffHours)
    }
  }
  return map
}

export function calcMttrByTicket(
  tickets: any[],
  reportsByOrigin: Map<string, any[]>
): number | null {
  let totalHrs = 0
  let count = 0

  for (const ticket of tickets) {
    const history = (reportsByOrigin.get(`Ticket-${ticket.id}`) ?? []).filter(
      r => !isDiscardedStatus(r.estatusReporte ?? r.estatus)
    )
    const closing = [...history]
      .reverse()
      .find(r => isClosedStatus(r.estatusReporte ?? r.estatus))
    const isResolved = isClosedStatus(ticket.estatus) || Boolean(closing)
    if (!isResolved || history.length === 0) continue

    const hasCorrective = history.some(r => r.categoria === 'Mantenimiento Correctivo')
    if (!hasCorrective) continue

    const firstStart = toTs(history[0].fechaHoraInicio || history[0].fechaElaboracion)
    const lastEnd = closing
      ? toTs(closing.fechaHoraFin || closing.fechaElaboracion)
      : toTs(ticket.fechaAtencion)

    if (!firstStart || !lastEnd || lastEnd < firstStart) continue
    totalHrs += (lastEnd - firstStart) / 3_600_000
    count++
  }

  return count > 0 ? totalHrs / count : null
}

export function calcFtfrPercent(
  tickets: any[],
  reportsByOrigin: Map<string, any[]>
): { percentage: number | null; totalEvaluated: number } {
  let firstTimeFixes = 0
  let totalEvaluated = 0

  for (const ticket of tickets) {
    const history = (reportsByOrigin.get(`Ticket-${ticket.id}`) ?? []).filter(
      r => !isDiscardedStatus(r.estatusReporte ?? r.estatus)
    )
    if (history.length === 0) continue

    const hasClosing = history.some(r => isClosedStatus(r.estatusReporte ?? r.estatus))
    const isResolved = isClosedStatus(ticket.estatus) || hasClosing
    if (!isResolved) continue

    totalEvaluated++
    if (history.length === 1 && !isReportRework(history[0], reportsByOrigin)) {
      firstTimeFixes++
    }
  }

  return {
    percentage: totalEvaluated > 0 ? Math.round((firstTimeFixes / totalEvaluated) * 100) : null,
    totalEvaluated,
  }
}

export function calcConformityPercent(encuestas: any[], myReports: any[]): number | null {
  const closedIds = new Set(
    myReports
      .filter(r => isClosedStatus(r.estatusReporte ?? r.estatus))
      .map(r => Number(r.idReporte ?? r.id))
  )
  // Una encuesta vigente (la más reciente) por reporte cerrado
  const latestByReport = new Map<number, number>()
  for (const e of encuestas) {
    const rid = Number(e.idReporte ?? e.reporte_id)
    if (!closedIds.has(rid)) continue
    const raw = Number(e.calificacion ?? 0)
    if (!(raw > 0)) continue
    const normalized5 = raw > 5 ? raw / 2 : raw
    latestByReport.set(rid, normalized5)
  }
  if (latestByReport.size === 0) return null
  let satisfied = 0
  for (const score of latestByReport.values()) {
    if (score >= 4) satisfied++
  }
  return Math.round((satisfied / latestByReport.size) * 100)
}

export function calcOpenOriginPercent(
  myReports: any[],
  reportsByOrigin: Map<string, any[]>
): number | null {
  const originKeys = new Set<string>()
  for (const r of myReports) {
    if (isDiscardedStatus(r.estatusReporte ?? r.estatus)) continue
    if (r.tipoReporte !== 'Libre' && r.origenDatosId) {
      originKeys.add(`${r.tipoReporte}-${r.origenDatosId}`)
    } else {
      originKeys.add(`Libre-${r.idReporte ?? r.id}`)
    }
  }
  if (originKeys.size === 0) return null

  let openCount = 0
  for (const key of originKeys) {
    if (key.startsWith('Libre-')) {
      const id = Number(key.slice(6))
      const rep = myReports.find(r => Number(r.idReporte ?? r.id) === id)
      if (rep && isPartialStatus(rep.estatusReporte ?? rep.estatus)) openCount++
      continue
    }
    const history = (reportsByOrigin.get(key) ?? []).filter(
      r => !isDiscardedStatus(r.estatusReporte ?? r.estatus)
    )
    const last = history[history.length - 1]
    if (last && isPartialStatus(last.estatusReporte ?? last.estatus)) openCount++
  }
  return Math.round((openCount / originKeys.size) * 100)
}

/** Redondeo por método del mayor residuo para que los porcentajes sumen exactamente 100. */
export function largestRemainderPercents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0)
  if (total === 0) return counts.map(() => 0)
  const exact = counts.map(c => (c / total) * 100)
  const floors = exact.map(v => Math.floor(v))
  const rem = 100 - floors.reduce((a, b) => a + b, 0)
  const order = exact
    .map((v, idx) => ({ idx, frac: v - (floors[idx] ?? 0) }))
    .sort((a, b) => b.frac - a.frac)
  for (let i = 0; i < rem && i < order.length; i++) {
    floors[order[i]!.idx]! += 1
  }
  return floors
}

