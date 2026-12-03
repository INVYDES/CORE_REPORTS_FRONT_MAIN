import { describe, it, expect } from 'vitest'
import {
  buildReportsByOrigin,
  calcConformityPercent,
  calcFtfrPercent,
  calcHoursByTechnician,
  calcMttrByTicket,
  calcOpenOriginPercent,
  calcReworkPercent,
  calcSlaCompliance,
  largestRemainderPercents,
} from './analyticsMetrics'

describe('analyticsMetrics', () => {
  it('calcula % retrabajos sin penalizar reportes parciales secuenciales ni cancelados', () => {
    const reports = [
      {
        idReporte: 1,
        tipoReporte: 'Ticket',
        origenDatosId: 10,
        estatusReporte: 'Abierto / Trabajo Parcial',
        esRetrabajo: false,
        fechaHoraInicio: '2026-12-01 09:00:00',
        fechaHoraFin: '2026-12-01 10:00:00',
      },
      {
        idReporte: 2,
        tipoReporte: 'Ticket',
        origenDatosId: 10,
        estatusReporte: 'Abierto / Trabajo Parcial',
        esRetrabajo: false,
        fechaHoraInicio: '2026-12-02 09:00:00',
        fechaHoraFin: '2026-12-02 10:00:00',
      },
      {
        idReporte: 3,
        tipoReporte: 'Ticket',
        origenDatosId: 10,
        estatusReporte: 'Cerrado / Trabajo Finalizado',
        esRetrabajo: false,
        fechaHoraInicio: '2026-12-03 09:00:00',
        fechaHoraFin: '2026-12-03 10:00:00',
      },
      {
        idReporte: 4,
        tipoReporte: 'Ticket',
        origenDatosId: 10,
        estatusReporte: 'Descartado / Cancelado',
        esRetrabajo: true,
        fechaHoraInicio: '2026-12-04 09:00:00',
        fechaHoraFin: '2026-12-04 10:00:00',
      },
    ]
    const byOrigin = buildReportsByOrigin(reports)
    expect(calcReworkPercent(reports, byOrigin)).toBe(0)

    // Un reporte creado DESPUÉS del cierre sí cuenta como retrabajo
    const reopened = [
      ...reports,
      {
        idReporte: 5,
        tipoReporte: 'Ticket',
        origenDatosId: 10,
        estatusReporte: 'Cerrado / Trabajo Finalizado',
        esRetrabajo: false,
        fechaHoraInicio: '2026-12-05 09:00:00',
        fechaHoraFin: '2026-12-05 10:00:00',
      },
    ]
    expect(calcReworkPercent(reopened, buildReportsByOrigin(reopened))).toBe(25)
  })

  it('calcula SLA usando fecha_limite real y excluye tickets sin fecha de cierre', () => {
    const tickets = [
      // Alta con fecha_limite a 36h, cerrado a las 30h -> Cumple
      {
        id: 1,
        prioridad: 'Alta',
        estatus: 'Resuelto',
        fechaSolicitud: '2026-12-01 08:00:00',
        fechaLimite: '2026-12-02 20:00:00',
        fechaAtencion: '2026-12-02 14:00:00',
      },
      // Sin fecha_limite, Alta (24h), cerrado a las 30h -> Incumple
      {
        id: 2,
        prioridad: 'Alta',
        estatus: 'Resuelto',
        fechaSolicitud: '2026-12-01 08:00:00',
        fechaAtencion: '2026-12-02 14:00:00',
      },
      // Sin fechaAtencion ni reportes -> Excluido (withoutData = 1)
      {
        id: 3,
        prioridad: 'Media',
        estatus: 'Resuelto',
        fechaSolicitud: '2026-12-01 08:00:00',
        fechaAtencion: '',
      },
    ]
    const res = calcSlaCompliance(tickets, new Map())
    expect(res.totalResolved).toBe(2)
    expect(res.insideSLA).toBe(1)
    expect(res.withoutData).toBe(1)
    expect(res.percentage).toBe(50)
  })

  it('atribuye horas compartidas sin duplicar y cuadra con filtro por técnico', () => {
    const reports = [
      {
        idReporte: 1,
        estatusReporte: 'Cerrado / Trabajo Finalizado',
        fechaHoraInicio: '2026-12-01 08:00:00',
        fechaHoraFin: '2026-12-01 11:00:00',
        ejecutoresIds: [7, 7, 8], // ID 7 duplicado en API
      },
    ]
    const general = calcHoursByTechnician(reports, null)
    expect(general.get(7)).toBe(3)
    expect(general.get(8)).toBe(3)
    expect([...general.values()].reduce((a, b) => a + b, 0)).toBe(6)

    const only7 = calcHoursByTechnician(reports, 7)
    expect([...only7.values()].reduce((a, b) => a + b, 0)).toBe(3)
  })

  it('calcula MTTR por ticket correctivo resuelto y FTFR con historial completo', () => {
    const reports = [
      {
        idReporte: 1,
        tipoReporte: 'Ticket',
        origenDatosId: 20,
        categoria: 'Mantenimiento Correctivo',
        estatusReporte: 'Abierto / Trabajo Parcial',
        fechaHoraInicio: '2026-11-30 22:00:00',
        fechaHoraFin: '2026-11-30 23:00:00',
      },
      {
        idReporte: 2,
        tipoReporte: 'Ticket',
        origenDatosId: 20,
        categoria: 'Mantenimiento Correctivo',
        estatusReporte: 'Cerrado / Trabajo Finalizado',
        fechaHoraInicio: '2026-12-01 00:00:00',
        fechaHoraFin: '2026-12-01 02:00:00',
      },
    ]
    const byOrigin = buildReportsByOrigin(reports)
    const tickets = [{ id: 20, estatus: 'Resuelto' }]
    // Inicio 22:00 -> Fin 02:00 = 4 horas
    expect(calcMttrByTicket(tickets, byOrigin)).toBe(4)
    // Aunque en el mes actual solo hubiera 1 reporte, el historial completo tiene 2 -> FTFR = 0%
    expect(calcFtfrPercent(tickets, byOrigin).percentage).toBe(0)
  })

  it('normaliza encuestas en escala 1-5 (>=4) y 1-10 (>=8) y calcula origen abierto', () => {
    const reports = [
      {
        idReporte: 11,
        tipoReporte: 'Ticket',
        origenDatosId: 30,
        estatusReporte: 'Abierto / Trabajo Parcial',
        fechaHoraInicio: '2026-12-01 08:00:00',
      },
      {
        idReporte: 12,
        tipoReporte: 'Ticket',
        origenDatosId: 30,
        estatusReporte: 'Cerrado / Trabajo Finalizado',
        fechaHoraInicio: '2026-12-02 08:00:00',
      },
    ]
    const byOrigin = buildReportsByOrigin(reports)
    expect(calcOpenOriginPercent(reports, byOrigin)).toBe(0)
    expect(calcConformityPercent([{ idReporte: 12, calificacion: 5 }], reports)).toBe(100)
    expect(calcConformityPercent([{ idReporte: 12, calificacion: 3 }], reports)).toBe(0)
    expect(largestRemainderPercents([80, 10, 10, 0, 0])).toEqual([80, 10, 10, 0, 0])
  })
})

