import axios from 'axios'
import { appBase } from '../utils/basePath'

const CONFIG_TOKEN_KEY = 'core_reports_config_panel_token'

const rawBase =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:8000/api' : `${appBase}api`)
const baseURL = rawBase.endsWith('/v1') ? rawBase : rawBase.replace(/\/$/, '') + '/v1'

export function getConfigToken(): string | null {
  try {
    return sessionStorage.getItem(CONFIG_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setConfigToken(token: string): void {
  try {
    sessionStorage.setItem(CONFIG_TOKEN_KEY, token)
  } catch {
    // Ignorar restricciones de almacenamiento
  }
}

export function clearConfigToken(): void {
  try {
    sessionStorage.removeItem(CONFIG_TOKEN_KEY)
  } catch {
    // Ignorar
  }
}

// Cliente Axios dedicado y aislado: no toca el Bearer token ni la sesión de authStore/SuperAdmin.
const configPanelClient = axios.create({
  baseURL,
  withCredentials: false,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
})

configPanelClient.interceptors.request.use(config => {
  if (!config.headers['X-Config-Token']) {
    const token = getConfigToken()
    if (token) {
      config.headers['X-Config-Token'] = token
    }
  }
  return config
})

export interface ConfigPanelUsuario {
  id: number
  usuario: string
  nombre: string | null
  ultimo_acceso: string | null
  created_at: string | null
}

export interface PagosConfigData {
  mercadopago_activo: boolean
  use_checkout_bricks: boolean
  mercadopago_modo: 'produccion' | 'sandbox'
  mercadopago_public_key: string
  has_access_token: boolean
  access_token_preview: string
  has_webhook_secret: boolean
  webhook_secret_preview: string
  env_has_access_token: boolean
  env_has_webhook_secret: boolean
  origen_activo: 'db' | 'env' | 'sin_configurar'
  webhook_url: string
}

export interface CorreoConfigData {
  mail_activo: boolean
  mail_host: string
  mail_port: number
  mail_encryption: 'tls' | 'ssl' | 'none'
  mail_username: string
  mail_from_address: string
  mail_from_name: string
  has_mail_password: boolean
  env_has_mail_password: boolean
  origen_activo: 'db' | 'env' | 'sin_configurar'
  correo_verificacion_obligatoria: boolean
  correo_tipos_habilitados: string[]
  correo_codigo_expiracion_minutos: number
  correo_reenvio_segundos: number
  correo_max_intentos_codigo: number
}

export interface PlataformaConfigResponse {
  pagos: PagosConfigData
  correo: CorreoConfigData
}

export const configPanelApi = {
  estado: () =>
    configPanelClient
      .get<{
        success: boolean
        requiere_configuracion_inicial: boolean
        usuario_inicial_disponible: boolean
      }>('/config-panel/estado')
      .then(r => r.data),

  login: (usuario: string, password: string) =>
    configPanelClient
      .post<{
        success: boolean
        requiere_cambio_inicial: boolean
        setup_token?: string
        token?: string
        expires_at?: string
        usuario?: ConfigPanelUsuario
        message?: string
      }>('/config-panel/login', { usuario, password })
      .then(r => r.data),

  completarRegistro: (
    setupToken: string,
    payload: {
      usuario: string
      nombre?: string
      password: string
      password_confirmation: string
    }
  ) =>
    configPanelClient
      .post<{
        success: boolean
        message: string
        token: string
        expires_at: string
        usuario: ConfigPanelUsuario
      }>('/config-panel/completar-registro', payload, {
        headers: { 'X-Config-Token': setupToken },
      })
      .then(r => r.data),

  me: () =>
    configPanelClient
      .get<{ success: boolean; usuario: ConfigPanelUsuario }>('/config-panel/me')
      .then(r => r.data),

  logout: () => configPanelClient.post('/config-panel/logout').then(r => r.data),

  cambiarPassword: (payload: {
    password_actual: string
    password: string
    password_confirmation: string
  }) =>
    configPanelClient
      .put<{ success: boolean; message: string }>('/config-panel/cuenta/password', payload)
      .then(r => r.data),

  obtenerConfiguracion: () =>
    configPanelClient
      .get<{ success: boolean; data: PlataformaConfigResponse }>('/config-panel/configuracion')
      .then(r => r.data),

  guardarPagos: (payload: {
    mercadopago_activo: boolean
    use_checkout_bricks: boolean
    mercadopago_modo: 'produccion' | 'sandbox'
    mercadopago_public_key: string
    mercadopago_access_token?: string
    mercadopago_webhook_secret?: string
    limpiar_access_token?: boolean
    limpiar_webhook_secret?: boolean
  }) =>
    configPanelClient
      .put<{ success: boolean; message: string; data: PlataformaConfigResponse }>(
        '/config-panel/pagos',
        payload
      )
      .then(r => r.data),

  probarPagos: (mercadopago_access_token?: string) =>
    configPanelClient
      .post<{
        success: boolean
        message: string
        cuenta?: {
          id: number | string | null
          nickname: string | null
          email: string | null
          site_id: string | null
          entorno: string
        }
      }>('/config-panel/pagos/probar', {
        mercadopago_access_token: mercadopago_access_token || undefined,
      })
      .then(r => r.data),

  guardarCorreo: (payload: {
    mail_activo: boolean
    mail_host: string
    mail_port: number
    mail_encryption: 'tls' | 'ssl' | 'none'
    mail_username: string
    mail_password?: string
    limpiar_mail_password?: boolean
    mail_from_address: string
    mail_from_name: string
    correo_verificacion_obligatoria: boolean
    correo_tipos_habilitados: string[]
    correo_codigo_expiracion_minutos: number
    correo_reenvio_segundos: number
    correo_max_intentos_codigo: number
  }) =>
    configPanelClient
      .put<{ success: boolean; message: string; data: PlataformaConfigResponse }>(
        '/config-panel/correo',
        payload
      )
      .then(r => r.data),

  probarCorreo: (payload: {
    destinatario: string
    mail_host?: string
    mail_port?: number
    mail_encryption?: 'tls' | 'ssl' | 'none'
    mail_username?: string
    mail_password?: string
    mail_from_address?: string
    mail_from_name?: string
  }) =>
    configPanelClient
      .post<{ success: boolean; message: string; destinatario?: string }>(
        '/config-panel/correo/probar',
        payload
      )
      .then(r => r.data),
}

export default configPanelClient

