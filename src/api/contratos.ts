import client from './client'

export interface ContratoPayload {
  tipo: 'contrato' | 'oc' | 'ot'
  numero: string
  descripcion?: string | null
  area_id?: number | null
  cantidad_partidas: number
  estatus?: 'activo' | 'cerrado' | 'cancelado'
}

export const contratosApi = {
  list: (params: Record<string, any> = {}) =>
    client.get('/contratos', { params }).then(r => r.data),
  get: (id: number | string) =>
    client.get(`/contratos/${id}`).then(r => r.data),
  create: (payload: ContratoPayload) =>
    client.post('/contratos', payload).then(r => r.data),
  update: (id: number | string, payload: Partial<ContratoPayload>) =>
    client.put(`/contratos/${id}`, payload).then(r => r.data),
  remove: (id: number | string) =>
    client.delete(`/contratos/${id}`).then(r => r.data),
  asignarServicio: (servicioId: number | string, contrato_id: number | null, partida_numero: number | null) =>
    client.patch(`/servicios/${servicioId}/contrato`, { contrato_id, partida_numero }).then(r => r.data),
  asignarTicket: (ticketId: number | string, contrato_id: number | null, partida_numero: number | null) =>
    client.patch(`/tickets/${ticketId}/contrato`, { contrato_id, partida_numero }).then(r => r.data),
}

