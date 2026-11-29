import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CheckoutBricksModal from './CheckoutBricksModal.vue'

vi.mock('../../api/session', () => ({
  getToken: () => 'fake-sanctum-token',
}))

describe('CheckoutBricksModal', () => {
  const paymentUnmount = vi.fn()
  const statusUnmount = vi.fn()
  let lastOnSubmit: ((payload: any) => Promise<void>) | null = null
  const createBrickMock = vi.fn()
  const mpConstructorMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    lastOnSubmit = null
    window.paymentBrickController = null
    window.statusScreenBrickController = null

    createBrickMock.mockImplementation(async (type: string, _container: string, settings: any) => {
      if (type === 'payment') {
        lastOnSubmit = settings.callbacks.onSubmit
        return { unmount: paymentUnmount }
      }
      if (type === 'statusScreen') {
        return { unmount: statusUnmount }
      }
      return { unmount: vi.fn() }
    })

    mpConstructorMock.mockImplementation(() => ({
      bricks: () => ({ create: createBrickMock }),
    }))
    window.MercadoPago = mpConstructorMock

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/pagos/bricks/inicializar')) {
          return {
            ok: true,
            json: async () => ({
              success: true,
              data: {
                public_key: 'TEST-pub-mlm-123',
                amount: 399,
                currency: 'MXN',
                preference_id: 'pref-xyz-1',
                plan_id: 2,
                plan_nombre: '5 usuarios - Mensual',
                periodo: 'mensual',
                dependencia_id: 7,
                external_reference: 'dep_7_plan_2_mensual',
                idempotency_key: 'base-key-001',
                payer_email: 'admin@empresa.mx',
                modo: 'sandbox',
              },
            }),
          }
        }
        if (String(url).includes('/pagos/bricks/procesar')) {
          return {
            ok: true,
            json: async () => ({
              success: true,
              data: {
                payment_id: '132456789',
                status: 'approved',
                status_detail: 'accredited',
                estado_local: 'aprobado',
                external_reference: 'dep_7_plan_2_mensual',
                monto: 399,
                moneda: 'MXN',
                licencia_activada: true,
                ticket_url: null,
                mensaje: '¡Pago acreditado!',
              },
            }),
          }
        }
        return { ok: false, json: async () => ({}) }
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('monta Payment Brick con locale es-MX, procesa pago y cambia a Status Screen Brick', async () => {
    const wrapper = mount(CheckoutBricksModal, {
      attachTo: document.body,
      props: {
        open: true,
        selection: {
          planId: 2,
          nombre: '5 usuarios - Mensual',
          periodo: 'mensual',
          dependenciaId: 7,
          montoVisual: 399,
        },
      },
    })

    await flushPromises()

    expect(mpConstructorMock).toHaveBeenCalledWith('TEST-pub-mlm-123', { locale: 'es-MX' })
    expect(createBrickMock).toHaveBeenCalledWith(
      'payment',
      'mp-payment-brick-container',
      expect.objectContaining({
        initialization: expect.objectContaining({
          amount: 399,
          preferenceId: 'pref-xyz-1',
        }),
      })
    )
    expect(window.paymentBrickController).not.toBeNull()
    expect(lastOnSubmit).toBeTypeOf('function')

    // Ejecutar onSubmit como lo hace Payment Brick
    await lastOnSubmit!({
      selectedPaymentMethod: 'credit_card',
      formData: {
        payment_method_id: 'visa',
        token: 'tok-card-test',
        installments: 1,
        payer: { email: 'admin@empresa.mx' },
      },
    })
    await flushPromises()

    // Desmontó Payment Brick y montó Status Screen Brick con el payment_id
    expect(paymentUnmount).toHaveBeenCalledTimes(1)
    expect(createBrickMock).toHaveBeenCalledWith(
      'statusScreen',
      'mp-status-screen-brick-container',
      expect.objectContaining({
        initialization: { paymentId: '132456789' },
      })
    )
    expect(wrapper.emitted('approved')).toHaveLength(1)

    // Al cerrar el modal desmonta Status Screen Brick
    await wrapper.setProps({ open: false })
    await flushPromises()
    expect(statusUnmount).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})

