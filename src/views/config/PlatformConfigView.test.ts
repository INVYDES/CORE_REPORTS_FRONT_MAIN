import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const { toast, apiMock } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  apiMock: {
    estado: vi.fn(),
    login: vi.fn(),
    completarRegistro: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    cambiarPassword: vi.fn(),
    obtenerConfiguracion: vi.fn(),
    guardarPagos: vi.fn(),
    probarPagos: vi.fn(),
    guardarCorreo: vi.fn(),
    probarCorreo: vi.fn(),
  },
}))

vi.mock('vue-toastification', () => ({ useToast: () => toast }))
vi.mock('../../api/configPanelClient', async () => {
  let token: string | null = null
  return {
    getConfigToken: () => token,
    setConfigToken: (t: string) => {
      token = t
    },
    clearConfigToken: () => {
      token = null
    },
    configPanelApi: apiMock,
    default: {},
  }
})

import PlatformConfigView from './PlatformConfigView.vue'
import { clearConfigToken } from '../../api/configPanelClient'

const sampleConfig = {
  pagos: {
    mercadopago_activo: false,
    use_checkout_bricks: false,
    mercadopago_modo: 'produccion' as const,
    mercadopago_public_key: '',
    has_access_token: false,
    access_token_preview: '',
    has_webhook_secret: false,
    webhook_secret_preview: '',
    env_has_access_token: false,
    env_has_webhook_secret: false,
    origen_activo: 'sin_configurar' as const,
    webhook_url: 'https://creports.corion.mx/api/v1/mercadopago/licencia-webhook',
  },
  correo: {
    mail_activo: false,
    mail_host: 'smtp.ionos.mx',
    mail_port: 587,
    mail_encryption: 'tls' as const,
    mail_username: 'soporte@corion.mx',
    mail_from_address: 'soporte@corion.mx',
    mail_from_name: 'CoreReports',
    has_mail_password: false,
    env_has_mail_password: true,
    origen_activo: 'env' as const,
    correo_verificacion_obligatoria: true,
    correo_tipos_habilitados: ['verificacion', 'pago', 'licencia', 'recuperacion'],
    correo_codigo_expiracion_minutos: 20,
    correo_reenvio_segundos: 60,
    correo_max_intentos_codigo: 5,
  },
}

describe('PlatformConfigView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearConfigToken()
    apiMock.estado.mockResolvedValue({
      success: true,
      requiere_configuracion_inicial: true,
      usuario_inicial_disponible: true,
    })
    apiMock.obtenerConfiguracion.mockResolvedValue({
      success: true,
      data: sampleConfig,
    })
  })

  it('muestra aviso de acceso inicial de 1 solo uso y permite crear usuario definitivo', async () => {
    apiMock.login.mockResolvedValue({
      success: true,
      requiere_cambio_inicial: true,
      setup_token: 'setup-tok-123',
    })
    apiMock.completarRegistro.mockResolvedValue({
      success: true,
      message: 'Usuario definitivo creado.',
      token: 'session-tok-abc',
      expires_at: '2026-12-01T00:00:00Z',
      usuario: {
        id: 2,
        usuario: 'admin.cfg',
        nombre: 'Admin Plataforma',
        ultimo_acceso: null,
        created_at: '2026-11-29T00:00:00Z',
      },
    })

    const wrapper = mount(PlatformConfigView)
    await flushPromises()

    expect(wrapper.text()).toContain('Primera vez: acceso de un solo uso')

    await wrapper.find('#cfg-user').setValue('config_inicial')
    await wrapper.find('#cfg-pass').setValue('CoreSetup#2026!')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(wrapper.text()).toContain('Crea tu usuario definitivo')

    await wrapper.find('#setup-user').setValue('admin.cfg')
    await wrapper.find('#setup-name').setValue('Admin Plataforma')
    await wrapper.find('#setup-pass').setValue('MiClaveSegura#2026')
    await wrapper.find('#setup-pass-confirm').setValue('MiClaveSegura#2026')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(apiMock.completarRegistro).toHaveBeenCalledWith('setup-tok-123', {
      usuario: 'admin.cfg',
      nombre: 'Admin Plataforma',
      password: 'MiClaveSegura#2026',
      password_confirmation: 'MiClaveSegura#2026',
    })
    expect(wrapper.text()).toContain('Pasarela de Pagos — Mercado Pago')
    expect(wrapper.text()).toContain('Correo de Plataforma (SMTP)')
  })

  it('guarda credenciales de Mercado Pago y permite probar conexion', async () => {
    apiMock.estado.mockResolvedValue({
      success: true,
      requiere_configuracion_inicial: false,
      usuario_inicial_disponible: false,
    })
    apiMock.login.mockResolvedValue({
      success: true,
      requiere_cambio_inicial: false,
      token: 'session-tok-abc',
      usuario: {
        id: 2,
        usuario: 'admin.cfg',
        nombre: 'Admin Plataforma',
        ultimo_acceso: null,
        created_at: '2026-11-29T00:00:00Z',
      },
    })
    apiMock.guardarPagos.mockResolvedValue({
      success: true,
      message: 'Guardado',
      data: {
        ...sampleConfig,
        pagos: {
          ...sampleConfig.pagos,
          mercadopago_activo: true,
          has_access_token: true,
          access_token_preview: 'APP_USR-••••••9876',
          origen_activo: 'db',
        },
      },
    })
    apiMock.probarPagos.mockResolvedValue({
      success: true,
      message: 'Conexión verificada',
      cuenta: {
        id: 12345,
        nickname: 'CORION_MP',
        email: 'pagos@corion.mx',
        site_id: 'MLM',
        entorno: 'produccion',
      },
    })

    const wrapper = mount(PlatformConfigView)
    await flushPromises()

    await wrapper.find('#cfg-user').setValue('admin.cfg')
    await wrapper.find('#cfg-pass').setValue('MiClaveSegura#2026')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    await wrapper.find('#mp-public-key').setValue('APP_USR-pub-111')
    await wrapper.find('#mp-token').setValue('APP_USR-tok-9876')
    await wrapper.find('.cfg-form').trigger('submit.prevent')
    await flushPromises()

    expect(apiMock.guardarPagos).toHaveBeenCalledWith(
      expect.objectContaining({
        mercadopago_public_key: 'APP_USR-pub-111',
        mercadopago_access_token: 'APP_USR-tok-9876',
      })
    )
    expect(wrapper.text()).toContain('Guardado: APP_USR-••••••9876')
  })
})

