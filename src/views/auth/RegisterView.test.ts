import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { toast, push, getMock, postMock } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  push: vi.fn(),
  getMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('vue-toastification', () => ({ useToast: () => toast }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('../../api/client', () => ({
  default: {
    // El authStore escribe el token en este objeto al aplicar la sesión.
    defaults: { headers: { common: {} as Record<string, string> } },
    get: (...args: any[]) => getMock(...args),
    post: (...args: any[]) => postMock(...args),
  },
}))

import RegisterView from './RegisterView.vue'

// Dos planes con el mismo `codigo` (como el catálogo de respaldo del backend):
// la selección debe distinguirlos por `token`, no colapsarlos.
const planes = [
  {
    codigo: 'trial',
    nombre: 'Gratis',
    tipo: 'trial',
    max_usuarios: 2,
    max_reportes_mensuales: 999999,
    precio: 0,
    precio_anual: null,
    dias_prueba: 0,
    descripcion: 'Plan gratuito para 2 usuarios',
    token: 'tok-trial',
  },
  {
    codigo: 'mensual',
    nombre: '5 usuarios - Mensual',
    tipo: 'mensual',
    max_usuarios: 5,
    max_reportes_mensuales: 999999,
    precio: 849,
    precio_anual: null,
    dias_prueba: 30,
    descripcion: '5 usuarios · $849 MXN al mes',
    token: 'tok-5m',
  },
  {
    codigo: 'mensual',
    nombre: '10 usuarios - Mensual',
    tipo: 'mensual',
    max_usuarios: 10,
    max_reportes_mensuales: 999999,
    precio: 1499,
    precio_anual: null,
    dias_prueba: 30,
    descripcion: '10 usuarios · $1,499 MXN al mes',
    token: 'tok-10m',
  },
]

const pasarelasHabilitadas = [
  {
    codigo: 'tarjeta',
    nombre: 'Tarjeta de crédito o débito',
    descripcion: 'Escribe los datos de tu tarjeta aquí mismo',
  },
  { codigo: 'mercadopago', nombre: 'Mercado Pago', descripcion: 'Tarjeta de crédito o débito' },
  { codigo: 'paypal', nombre: 'PayPal', descripcion: 'Saldo PayPal o tarjeta' },
]

const usuario = {
  id: 1,
  dependencia_id: 1,
  numero_empleado: 'ADM-777',
  rol: 2,
  nombre: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@empresa.mx',
  estado: true,
}

const montar = async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(RegisterView, {
    global: {
      plugins: [pinia],
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
        'router-link': { template: '<a><slot /></a>' },
      },
    },
  })
  await flushPromises()
  return wrapper
}

const llenarFormulario = async (wrapper: ReturnType<typeof mount>) => {
  await wrapper.find('input[placeholder^="MATERIALES"]').setValue('Materiales del Norte S.A.')
  await wrapper.find('input[type="email"]').setValue('ana@empresa.mx')
  await wrapper.find('input[autocomplete="new-password"]').setValue('secreto-123')
}

const payloadEnviado = () => postMock.mock.calls[0]![1] as Record<string, any>

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  // Cada endpoint con su respuesta: planes y formas de pago habilitadas.
  getMock.mockImplementation((url: string) =>
    Promise.resolve(
      url === '/licencias/pasarelas'
        ? { data: { success: true, data: pasarelasHabilitadas } }
        : { data: { success: true, data: planes } }
    )
  )
})

describe('RegisterView', () => {
  it('carga los planes y preselecciona el gratuito', async () => {
    const wrapper = await montar()
    const select = wrapper.find('[data-test="plan-select"]')

    expect(getMock).toHaveBeenCalledWith('/licencias/disponibles')
    expect(select.findAll('option')).toHaveLength(planes.length + 1)
    expect(wrapper.text()).toContain('5 usuarios - Mensual')
    expect(wrapper.text()).toContain('10 usuarios - Mensual')
    expect((select.element as HTMLSelectElement).value).toBe('tok-trial')
  })

  it('envía el plan elegido por token aunque dos planes compartan codigo', async () => {
    postMock.mockResolvedValue({
      data: { requiere_pago: true, token: 'sesion', user: usuario, licencia: planes[2] },
    })
    const wrapper = await montar()

    await wrapper.find('[data-test="plan-select"]').setValue('tok-10m')
    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(postMock).toHaveBeenCalledTimes(1)
    expect(postMock.mock.calls[0]![0]).toBe('/public/register-compania')
    expect(payloadEnviado()).toMatchObject({
      companyName: 'Materiales del Norte S.A.',
      email: 'ana@empresa.mx',
      password: 'secreto-123',
      licenciaToken: 'tok-10m',
    })
    // Ya no se piden método/forma de pago del SAT: el cobro es en Mercado Pago.
    expect(payloadEnviado()).not.toHaveProperty('paymentMethod')
    expect(payloadEnviado()).not.toHaveProperty('paymentForm')
    expect(payloadEnviado()).not.toHaveProperty('numeroEmpleado')
    expect(payloadEnviado()).not.toHaveProperty('invoiceRequired')
    expect(wrapper.text()).toContain('Tu mes gratis está activo')
  })

  it('con plan de pago redirige al checkout de Mercado Pago', async () => {
    const ubicacion = { href: '' }
    vi.stubGlobal('location', ubicacion)
    postMock.mockResolvedValue({
      data: {
        requiere_pago: true,
        token: 'sesion',
        user: usuario,
        licencia: planes[1],
        pago: { init_point: 'https://mp.test/checkout', preference_id: 'pref-1' },
      },
    })
    const wrapper = await montar()

    await wrapper.find('[data-test="plan-select"]').setValue('tok-5m')
    expect(wrapper.find('[data-test="pago-mp"]').text()).toContain('crédito o débito')
    expect(wrapper.find('button[type="submit"]').text()).toBe('Crear cuenta y pagar')

    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(ubicacion.href).toBe('https://mp.test/checkout')
    expect(sessionStorage.getItem('token')).toBe('sesion')
    vi.unstubAllGlobals()
  })

  it('muestra el código en pantalla y entra al verificar (plan gratis)', async () => {
    postMock
      .mockResolvedValueOnce({
        data: {
          requiere_pago: false,
          requiere_verificacion: true,
          correo_enviado: true,
          reenviar_en_segundos: 0,
          user: usuario,
          licencia: planes[0],
        },
      })
      .mockResolvedValueOnce({ data: { user: usuario, token: 'sesion-verificada' } })

    const wrapper = await montar()
    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-test="verificacion-panel"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('ana@empresa.mx')
    expect(push).not.toHaveBeenCalled()

    await wrapper.find('[data-test="codigo-verificacion"]').setValue('123456')
    await wrapper.find('[data-test="verificacion-panel"] form').trigger('submit')
    await flushPromises()

    expect(postMock).toHaveBeenNthCalledWith(2, '/auth/verificar-codigo', {
      email: 'ana@empresa.mx',
      codigo: '123456',
    })
    expect(push).toHaveBeenCalledWith({ name: 'dashboard' })
    expect(sessionStorage.getItem('token')).toBe('sesion-verificada')
  })

  it('tras verificar un plan de pago redirige al checkout de Mercado Pago', async () => {
    const ubicacion = { href: '' }
    vi.stubGlobal('location', ubicacion)
    postMock
      .mockResolvedValueOnce({
        data: {
          requiere_pago: true,
          requiere_verificacion: true,
          correo_enviado: true,
          reenviar_en_segundos: 0,
          user: usuario,
          licencia: planes[1],
          pago: { init_point: 'https://mp.test/verificar', preference_id: 'pref-2' },
        },
      })
      .mockResolvedValueOnce({ data: { user: usuario, token: 'sesion' } })

    const wrapper = await montar()

    await wrapper.find('[data-test="plan-select"]').setValue('tok-5m')
    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(ubicacion.href).toBe('')
    expect(wrapper.find('[data-test="verificacion-panel"]').exists()).toBe(true)

    await wrapper.find('[data-test="codigo-verificacion"]').setValue('123456')
    await wrapper.find('[data-test="verificacion-panel"] form').trigger('submit')
    await flushPromises()

    expect(ubicacion.href).toBe('https://mp.test/verificar')
    expect(sessionStorage.getItem('token')).toBe('sesion')
    vi.unstubAllGlobals()
  })

  it('con plan gratis no muestra el aviso de pago', async () => {
    const wrapper = await montar()

    expect(wrapper.find('[data-test="pago-mp"]').exists()).toBe(false)
    expect(wrapper.find('button[type="submit"]').text()).toBe('Crear cuenta')
  })

  it('permite elegir PayPal y lo envía como pasarela', async () => {
    const ubicacion = { href: '' }
    vi.stubGlobal('location', ubicacion)
    postMock.mockResolvedValue({
      data: {
        requiere_pago: true,
        token: 'sesion',
        user: usuario,
        licencia: planes[1],
        pago: { init_point: 'https://paypal.test/checkoutnow', pasarela: 'paypal' },
      },
    })
    const wrapper = await montar()

    await wrapper.find('[data-test="plan-select"]').setValue('tok-5m')
    expect(wrapper.find('[data-test="selector-pasarela"]').exists()).toBe(true)
    // Tres opciones: tarjeta aquí mismo, Mercado Pago y PayPal.
    expect(wrapper.findAll('[data-test="selector-pasarela"] input[type="radio"]')).toHaveLength(3)
    await wrapper.find('input[type="radio"][value="paypal"]').setValue(true)
    expect(wrapper.find('[data-test="pago-mp"]').text()).toContain('PayPal')

    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(payloadEnviado().pasarela).toBe('paypal')
    expect(ubicacion.href).toBe('https://paypal.test/checkoutnow')
    vi.unstubAllGlobals()
  })

  it('con plan gratis no envía pasarela', async () => {
    postMock.mockResolvedValue({ data: { requiere_pago: false, token: 's', user: usuario } })
    const wrapper = await montar()

    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(payloadEnviado().pasarela).toBeUndefined()
  })

  it('usa el catálogo de respaldo si la API de planes falla', async () => {
    getMock.mockRejectedValue(new Error('sin conexión'))
    postMock.mockResolvedValue({ data: { requiere_pago: true, licencia: planes[2] } })
    const wrapper = await montar()
    const select = wrapper.find('[data-test="plan-select"]')

    expect(select.findAll('option')).toHaveLength(8)
    await select.setValue('usuarios_10_mensual')
    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(payloadEnviado()).toMatchObject({ licenciaId: 4 })
    expect(payloadEnviado().licenciaToken).toBeUndefined()
  })

  it('muestra el primer error de validación en vez del JSON crudo', async () => {
    postMock.mockRejectedValue({
      response: {
        status: 422,
        data: {
          message: 'The email has already been taken.',
          errors: { email: ['Ese correo ya está registrado.'] },
        },
      },
    })
    const wrapper = await montar()

    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith('Ese correo ya está registrado.')
    expect(toast.error).not.toHaveBeenCalledWith(expect.stringContaining('{'))
    expect(push).not.toHaveBeenCalled()
  })

  it('explica el límite de intentos cuando el backend responde 429', async () => {
    postMock.mockRejectedValue({
      response: { status: 429, headers: { 'retry-after': '60' }, data: {} },
    })
    const wrapper = await montar()

    await llenarFormulario(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(
      'Demasiados intentos. Espera 60 segundos e intenta de nuevo.'
    )
  })
})
