import client from './client'

export type TipoRecurso = 'tutorial' | 'manual' | 'blog' | 'evento'

export interface RecursoItem {
  id: number
  tipo: TipoRecurso
  titulo: string
  descripcion?: string | null
  contenido?: string | null
  url?: string | null
  archivo_ruta?: string | null
  archivo_nombre?: string | null
  archivo_url?: string | null
  fecha_evento?: string | null
  lugar_evento?: string | null
  publicado: boolean
  orden: number
  created_at?: string
}

export interface RecursosPublicResponse {
  tutoriales: RecursoItem[]
  manuales: RecursoItem[]
  blog: RecursoItem[]
  eventos: RecursoItem[]
}

export const recursosApi = {
  publicList: () => client.get<RecursosPublicResponse>('/public/recursos').then(r => r.data),
  adminList: (tipo?: TipoRecurso) =>
    client.get<RecursoItem[]>('/plataforma/recursos', { params: tipo ? { tipo } : {} }).then(r => r.data),
  create: (fd: FormData) =>
    client
      .post<RecursoItem>('/plataforma/recursos', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then(r => r.data),
  update: (id: number, data: Partial<RecursoItem>) =>
    client.put<RecursoItem>(`/plataforma/recursos/${id}`, data).then(r => r.data),
  remove: (id: number) => client.delete(`/plataforma/recursos/${id}`).then(r => r.data),
}

