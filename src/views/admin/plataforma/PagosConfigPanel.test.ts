import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const { toast, getMock, putMock, postMock } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  getMock: vi.fn(),
  putMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('vue-toastification', () => ({ useToast: () => toast }))
vi.mock('../../../api/client', () => ({
  default: {
    get: (...a: any[]) => getMock(...a),
    put: (...a: any[]) => putMock(...a),
    post: (...a: any[]) => postMock(...a),
  },
}))

import PagosConfigPanel from './PagosConfigPanel.vue'

const configuracion = (extra: Record<string, any> = {}) => ({
  ambiente: 'produccion',
  pagos_habilitados: true,
  pagos_disponibles: true,
  token_env_configurado: false,
  webhook_url: 'https://api.ejemplo.mx/api/v1/mercadopago/licencia-webhook',
  actualizado_en: null,
  ambientes: {
    produccion: {
      tiene_access_token: true,
      tiene_webhook_secret: false,
      collector_id: '123456789',
      cuenta: { id: '123456789', email: 'cobros@empresa.com', nombre: 'Empresa Cobros' },
    },
    pruebas: {
      tiene_access_token: false,
      tiene_webhook_secret: false,
      collector_id: null,
      cuenta: null,
    },
  },
  paypal: {
    habilitado: true,
    disponible: true,
    ambientes: {
      produccion: {
        tiene_client_id: true,
        tiene_secret: true,
        client_id_final: '…abc123',
        cuenta: { email: 'ventas@empresa.com', merchant_id: 'MERCH42' },
      },
      pruebas: { tiene_client_id: false, tiene_secret: false, client_id_final: null, cuenta: null },
    },
  },
  ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  getMock.mockResolvedValue({ data: { data: configuracion() } })
})

describe('PagosConfigPanel', () => {
  it('muestra a qué cuenta de Mercado Pago entra el dinero', async () => {
    const wrapper = mount(PagosConfigPanel)
    await flushPromises()

    const destino = wrapper.find('[data-test="cuenta-destino"]').text()
    expect(destino).toContain('cobros@empresa.com')
    expect(destino).toContain('123456789')
    expect(destino).toContain('CLABE')
    expect(wrapper.find('[data-test="webhook-url"]').text()).toContain('/licencia-webhook')
    expect(wrapper.find('[data-test="estado-pagos"]').text()).toBe('Cobros activos')
    expect(wrapper.find('[data-test="cuenta-paypal"]').text()).toContain('ventas@empresa.com')
  })

  it('no guarda sin la contraseña de administrador', async () => {
    const wrapper = mount(PagosConfigPanel)
    await flushPromises()

    await wrapper.find('[data-test="guardar-pagos"]').trigger('click')

    expect(putMock).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalled()
  })

  it('envía el token y luego lo borra del formulario', async () => {
    putMock.mockResolvedValue({ data: { message: 'ok', data: configuracion() } })
    const wrapper = mount(PagosConfigPanel)
    await flushPromises()

    await wrapper.find('[data-test="token-produccion"]').setValue('APP_USR-nuevo')
    await wrapper.find('[data-test="paypal-id-produccion"]').setValue('pp-id')
    await wrapper.find('[data-test="paypal-secret-produccion"]').setValue('pp-secret')
    await wrapper.find('[data-test="password-actual"]').setValue('clave-super')
    await wrapper.find('[data-test="guardar-pagos"]').trigger('click')
    await flushPromises()

    expect(putMock).toHaveBeenCalledWith(
      '/plataforma/configuracion-pagos',
      expect.objectContaining({
        ambiente: 'produccion',
        produccion: { access_token: 'APP_USR-nuevo', webhook_secret: '', public_key: '' },
        paypal_habilitado: true,
        paypal: {
          produccion: { client_id: 'pp-id', secret: 'pp-secret' },
          pruebas: { client_id: '', secret: '' },
        },
        password_actual: 'clave-super',
      })
    )
    expect(
      (wrapper.find('[data-test="paypal-secret-produccion"]').element as HTMLInputElement).value
    ).toBe('')
    expect((wrapper.find('[data-test="token-produccion"]').element as HTMLInputElement).value).toBe(
      ''
    )
    expect((wrapper.find('[data-test="password-actual"]').element as HTMLInputElement).value).toBe(
      ''
    )
  })
})
