import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { getMock, postMock, push, query } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  push: vi.fn(),
  query: { intento: 'tj_abc' } as Record<string, string>,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query }),
  useRouter: () => ({ push }),
}))
vi.mock('../../api/client', () => ({
  default: {
    defaults: { headers: { common: {} } },
    get: (...a: any[]) => getMock(...a),
    post: (...a: any[]) => postMock(...a),
  },
}))

import PagoTarjetaView from './PagoTarjetaView.vue'

// SDK de Mercado Pago simulado: guarda la configuración del formulario.
let opcionesBrick: any = null
const createMock = vi.fn(async (_tipo: string, _contenedor: string, opciones: any) => {
  opcionesBrick = opciones
  return { unmount: vi.fn() }
})

const intento = {
  estado: 'pendiente',
  plan: '10 usuarios - Mensual',
  monto: 1499,
  moneda: 'MXN',
  empresa: 'Empresa Demo',
  email: 'ana@empresa.mx',
  public_key: 'TEST-public-key',
}

const montar = async () => {
  setActivePinia(createPinia())
  const wrapper = mount(PagoTarjetaView)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  opcionesBrick = null
  query.intento = 'tj_abc'
  ;(window as any).MercadoPago = vi.fn(() => ({ bricks: () => ({ create: createMock }) }))
  getMock.mockResolvedValue({ data: { data: intento } })
})

describe('PagoTarjetaView', () => {
  it('muestra el resumen y monta el formulario de tarjeta con el monto del plan', async () => {
    const wrapper = await montar()

    expect(getMock).toHaveBeenCalledWith('/licencias/intento/tj_abc')
    expect(wrapper.find('[data-test="resumen-pago"]').text()).toContain('10 usuarios - Mensual')
    expect(wrapper.find('[data-test="resumen-pago"]').text()).toContain('1,499')
    expect((window as any).MercadoPago).toHaveBeenCalledWith('TEST-public-key', { locale: 'es-MX' })
    expect(createMock.mock.calls[0]![0]).toBe('cardPayment')
    expect(opcionesBrick.initialization.amount).toBe(1499)
    expect(opcionesBrick.customization.paymentMethods.maxInstallments).toBe(1)
  })

  it('al aprobarse el pago muestra la confirmación', async () => {
    postMock.mockResolvedValue({
      data: { data: { estado: 'aprobado', mensaje: '¡Pago aprobado!' } },
    })
    const wrapper = await montar()

    await opcionesBrick.callbacks.onSubmit({
      token: 'card-token',
      payment_method_id: 'visa',
      issuer_id: '310',
      installments: 1,
      payer: { email: 'ana@empresa.mx' },
    })
    await flushPromises()

    expect(postMock).toHaveBeenCalledWith(
      '/licencias/intento/tj_abc/pagar',
      expect.objectContaining({ token: 'card-token', payment_method_id: 'visa' })
    )
    // El navegador no manda el monto: lo fija el servidor.
    expect(postMock.mock.calls[0]![1]).not.toHaveProperty('transaction_amount')
    expect(wrapper.find('[data-test="pago-aprobado"]').exists()).toBe(true)
  })

  it('si la tarjeta se rechaza explica el motivo y deja reintentar', async () => {
    postMock.mockResolvedValue({
      data: {
        success: false,
        data: { estado: 'rechazado', mensaje: 'La tarjeta no tiene fondos suficientes.' },
      },
    })
    const wrapper = await montar()

    await expect(
      opcionesBrick.callbacks.onSubmit({ token: 't', payment_method_id: 'visa' })
    ).rejects.toThrow()
    await flushPromises()

    expect(wrapper.find('[data-test="rechazo"]').text()).toBe(
      'La tarjeta no tiene fondos suficientes.'
    )
    expect(wrapper.find('[data-test="pago-aprobado"]').exists()).toBe(false)
  })

  it('con un enlace inválido no carga el formulario', async () => {
    getMock.mockRejectedValue({ response: { status: 404 } })
    const wrapper = await montar()

    expect(wrapper.find('[data-test="pago-no-disponible"]').text()).toContain('no válido')
    expect(createMock).not.toHaveBeenCalled()
  })
})
