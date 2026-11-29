<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { CheckCircle2, CreditCard, Lock, XCircle } from 'lucide-vue-next'
  import client from '../../api/client'
  import { useAuthStore } from '../../stores/authStore'

  /**
   * Pantalla de pago con tarjeta de crédito o débito.
   *
   * El formulario es el Card Payment Brick de Mercado Pago: los datos de la
   * tarjeta se escriben en campos seguros de Mercado Pago y se convierten en un
   * token de un solo uso. CsRecords solo recibe ese token y cobra el monto que
   * fija el servidor para el plan.
   */

  type Estado = 'cargando' | 'listo' | 'aprobado' | 'pendiente' | 'invalido' | 'no_disponible'

  interface Intento {
    estado: 'pendiente' | 'aprobado'
    plan: string | null
    monto: number
    moneda: string
    empresa: string | null
    email: string | null
    public_key: string | null
  }

  declare global {
    interface Window {
      MercadoPago?: any
    }
  }

  const SDK_URL = 'https://sdk.mercadopago.com/js/v2'
  const CONTENEDOR = 'formulario-tarjeta'

  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const estado = ref<Estado>('cargando')
  const intento = ref<Intento | null>(null)
  const mensaje = ref('')
  const rechazo = ref('')
  let brick: any = null

  const codigo = computed(() => {
    const v = route.query.intento
    return String(Array.isArray(v) ? v[0] : v || '').trim()
  })

  const montoTexto = computed(() =>
    intento.value
      ? new Intl.NumberFormat('es-MX', {
          style: 'currency',
          currency: intento.value.moneda || 'MXN',
        }).format(intento.value.monto)
      : ''
  )

  const cargarSdk = () =>
    new Promise<void>((resolve, reject) => {
      if (window.MercadoPago) return resolve()
      const existente = document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL}"]`)
      const script = existente || document.createElement('script')
      script.addEventListener('load', () => resolve(), { once: true })
      script.addEventListener('error', () => reject(new Error('sdk')), { once: true })
      if (!existente) {
        script.src = SDK_URL
        script.async = true
        document.head.appendChild(script)
      }
    })

  const pagar = async (datos: any) => {
    rechazo.value = ''
    try {
      const { data } = await client.post(
        `/licencias/intento/${encodeURIComponent(codigo.value)}/pagar`,
        {
          token: datos.token,
          payment_method_id: datos.payment_method_id,
          issuer_id: datos.issuer_id,
          installments: datos.installments,
          payer: datos.payer,
        }
      )
      const resultado = data?.data
      if (resultado?.estado === 'aprobado') {
        estado.value = 'aprobado'
        mensaje.value = resultado.mensaje
        if (auth.isAuthenticated) await auth.fetchMe()
        return
      }
      if (resultado?.estado === 'pendiente') {
        estado.value = 'pendiente'
        mensaje.value = resultado.mensaje
        return
      }
      rechazo.value = resultado?.mensaje || 'El pago fue rechazado. Intenta con otra tarjeta.'
      throw new Error('rechazado')
    } catch (e: any) {
      if (!rechazo.value) {
        rechazo.value =
          e?.response?.data?.data?.mensaje ||
          e?.response?.data?.message ||
          'No pudimos procesar el pago. Intenta de nuevo.'
      }
      // Rechazar la promesa deja el formulario listo para otro intento.
      throw e
    }
  }

  const montarFormulario = async (datos: Intento) => {
    await cargarSdk()
    const mp = new window.MercadoPago(datos.public_key, { locale: 'es-MX' })
    brick = await mp.bricks().create('cardPayment', CONTENEDOR, {
      initialization: {
        amount: datos.monto,
        payer: datos.email ? { email: datos.email } : undefined,
      },
      customization: {
        paymentMethods: { maxInstallments: 1 },
        visual: { style: { theme: 'default' } },
      },
      callbacks: {
        onReady: () => {},
        onSubmit: (formData: any) => pagar(formData),
        onError: () => {
          rechazo.value = 'Revisa los datos de la tarjeta.'
        },
      },
    })
  }

  const cargar = async () => {
    if (!codigo.value) {
      estado.value = 'invalido'
      return
    }
    try {
      const { data } = await client.get(`/licencias/intento/${encodeURIComponent(codigo.value)}`)
      intento.value = data.data
    } catch {
      estado.value = 'invalido'
      return
    }

    if (intento.value?.estado === 'aprobado') {
      estado.value = 'aprobado'
      mensaje.value = 'Este pago ya fue aprobado.'
      return
    }
    if (!intento.value?.public_key) {
      estado.value = 'no_disponible'
      return
    }

    estado.value = 'listo'
    try {
      await montarFormulario(intento.value)
    } catch {
      estado.value = 'no_disponible'
    }
  }

  const continuar = () =>
    router.push(auth.isAuthenticated ? { name: 'dashboard' } : { name: 'login' })

  onMounted(cargar)
  onBeforeUnmount(() => {
    try {
      brick?.unmount?.()
    } catch {
      /* no-op */
    }
  })
</script>

<template>
  <div class="pago-page">
    <div class="pago-card">
      <header class="pago-header">
        <CreditCard :size="22" />
        <div>
          <h1>Pago con tarjeta</h1>
          <p>Crédito o débito</p>
        </div>
      </header>

      <div v-if="estado === 'cargando'" class="estado">Preparando el pago…</div>

      <template v-else-if="estado === 'listo'">
        <div class="resumen" data-test="resumen-pago">
          <div>
            <span>{{ intento?.empresa || 'Tu empresa' }}</span>
            <strong>{{ intento?.plan || 'Licencia CsRecords' }}</strong>
          </div>
          <strong class="monto">{{ montoTexto }}</strong>
        </div>

        <div v-if="rechazo" class="alerta" role="alert" data-test="rechazo">{{ rechazo }}</div>

        <!-- Campos seguros de Mercado Pago (iframes): la tarjeta no pasa por CsRecords -->
        <div :id="CONTENEDOR" class="formulario"></div>

        <p class="seguro">
          <Lock :size="14" /> Los datos de tu tarjeta los protege Mercado Pago. CsRecords no los ve
          ni los guarda.
        </p>
      </template>

      <div v-else-if="estado === 'aprobado'" class="estado ok" data-test="pago-aprobado">
        <CheckCircle2 :size="44" />
        <h2>¡Pago aprobado!</h2>
        <p>{{ mensaje || 'Tu licencia está activa.' }}</p>
        <p v-if="!auth.isAuthenticated" class="nota">
          Inicia sesión para continuar. Si te enviamos un correo de verificación, confírmalo
          primero.
        </p>
        <button class="btn-primario" @click="continuar">
          {{ auth.isAuthenticated ? 'Ir al panel' : 'Iniciar sesión' }}
        </button>
      </div>

      <div v-else-if="estado === 'pendiente'" class="estado">
        <h2>Pago en revisión</h2>
        <p>{{ mensaje }}</p>
        <button class="btn-primario" @click="continuar">Continuar</button>
      </div>

      <div v-else class="estado error" data-test="pago-no-disponible">
        <XCircle :size="44" />
        <h2>{{ estado === 'invalido' ? 'Enlace de pago no válido' : 'Pago no disponible' }}</h2>
        <p>
          {{
            estado === 'invalido'
              ? 'Este enlace no existe o ya no está disponible.'
              : 'El pago con tarjeta no está disponible por ahora. Puedes pagar después desde «Mi licencia».'
          }}
        </p>
        <button class="btn-primario" @click="continuar">Continuar</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .pago-page {
    min-height: 100vh;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 2rem 1rem;
    background: #f1f5f9;
    color: #0f172a;
    color-scheme: light;
    font-family: 'Inter', system-ui, sans-serif;
  }

  .pago-card {
    width: 100%;
    max-width: 520px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    padding: 1.5rem;
  }

  .pago-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: #1e3a8a;
    margin-bottom: 1.25rem;
  }

  .pago-header h1 {
    margin: 0;
    font-size: 1.35rem;
    color: #0f172a;
  }

  .pago-header p {
    margin: 0;
    font-size: 0.85rem;
    color: #64748b;
  }

  .resumen {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.9rem 1rem;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    margin-bottom: 1rem;
  }

  .resumen span {
    display: block;
    font-size: 0.8rem;
    color: #64748b;
  }

  .resumen .monto {
    font-size: 1.35rem;
    color: #1e3a8a;
    white-space: nowrap;
  }

  .alerta {
    padding: 0.7rem 0.9rem;
    border-radius: 10px;
    background: #ffe4e6;
    color: #9f1239;
    font-size: 0.88rem;
    margin-bottom: 0.75rem;
  }

  .formulario {
    min-height: 120px;
  }

  .seguro {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0.75rem 0 0;
    font-size: 0.78rem;
    color: #64748b;
  }

  .estado {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.5rem;
    padding: 1.5rem 0.5rem;
    color: #334155;
  }

  .estado h2 {
    margin: 0.25rem 0 0;
    color: #0f172a;
  }

  .estado p {
    margin: 0;
    max-width: 380px;
  }

  .estado.ok {
    color: #15803d;
  }

  .estado.error {
    color: #be123c;
  }

  .nota {
    font-size: 0.85rem;
    color: #64748b;
  }

  .btn-primario {
    margin-top: 0.75rem;
    padding: 0.7rem 1.4rem;
    border: none;
    border-radius: 8px;
    background: #1e3a8a;
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
</style>
