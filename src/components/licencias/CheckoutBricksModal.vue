<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import {
    AlertCircle,
    CheckCircle2,
    CreditCard,
    ExternalLink,
    Lock,
    RefreshCw,
    RotateCcw,
    X,
  } from 'lucide-vue-next'
  import { getToken } from '../../api/session'
  import { appBase } from '../../utils/basePath'

  declare global {
    interface Window {
      MercadoPago?: any
      paymentBrickController?: { unmount: () => Promise<void> | void } | null
      statusScreenBrickController?: { unmount: () => Promise<void> | void } | null
    }
  }

  export interface BricksPlanSelection {
    planId: number
    licenciaToken?: string
    nombre: string
    periodo: 'mensual' | 'anual'
    dependenciaId: number
    montoVisual?: number
  }

  export interface BricksResult {
    payment_id: string
    status: string
    status_detail: string
    estado_local: string
    external_reference: string
    monto: number
    moneda: string
    licencia_activada: boolean
    ticket_url: string | null
    mensaje: string
  }

  const props = defineProps<{
    open: boolean
    selection: BricksPlanSelection | null
  }>()

  const emit = defineEmits<{
    close: []
    approved: [result: BricksResult]
    fallbackCheckoutPro: []
  }>()

  const SDK_URL = 'https://sdk.mercadopago.com/js/v2'
  const PAYMENT_CONTAINER_ID = 'mp-payment-brick-container'
  const STATUS_CONTAINER_ID = 'mp-status-screen-brick-container'

  const rawApiBase =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? 'http://localhost:8000/api' : `${appBase}api`)
  const apiV1Base = rawApiBase.endsWith('/v1')
    ? rawApiBase
    : rawApiBase.replace(/\/$/, '') + '/v1'

  type Fase = 'cargando' | 'formulario' | 'estado' | 'error'

  const fase = ref<Fase>('cargando')
  const errorMsg = ref('')
  const submitError = ref('')
  const initData = ref<{
    public_key: string
    amount: number
    currency: string
    preference_id: string | null
    plan_id: number
    plan_nombre: string
    periodo: 'mensual' | 'anual'
    dependencia_id: number
    external_reference: string
    idempotency_key: string
    payer_email: string
    modo: string
  } | null>(null)
  const resultado = ref<BricksResult | null>(null)
  let mpInstance: any = null
  let mountRunId = 0

  const montoFormateado = computed(() => {
    const val = initData.value?.amount ?? props.selection?.montoVisual ?? 0
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: initData.value?.currency || 'MXN',
    }).format(Number(val))
  })

  const periodoLabel = computed(() => {
    const p = initData.value?.periodo ?? props.selection?.periodo
    return p === 'anual' ? 'Anual' : 'Mensual'
  })

  const generarClaveIntento = (baseKey: string) => {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    return `${baseKey.slice(0, 24)}-${rand}`.slice(0, 110)
  }

  const cargarSdkMercadoPago = () =>
    new Promise<void>((resolve, reject) => {
      if (window.MercadoPago) {
        resolve()
        return
      }
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL}"]`)
      const script = existing || document.createElement('script')
      script.addEventListener('load', () => resolve(), { once: true })
      script.addEventListener('error', () => reject(new Error('No se pudo cargar el SDK de Mercado Pago.')), {
        once: true,
      })
      if (!existing) {
        script.src = SDK_URL
        script.async = true
        document.head.appendChild(script)
      }
    })

  const desmontarPaymentBrick = async () => {
    if (window.paymentBrickController) {
      try {
        await window.paymentBrickController.unmount()
      } catch {
        // Ignorar si ya fue desmontado
      }
      window.paymentBrickController = null
    }
    const el = document.getElementById(PAYMENT_CONTAINER_ID)
    if (el) el.innerHTML = ''
  }

  const desmontarStatusScreenBrick = async () => {
    if (window.statusScreenBrickController) {
      try {
        await window.statusScreenBrickController.unmount()
      } catch {
        // Ignorar si ya fue desmontado
      }
      window.statusScreenBrickController = null
    }
    const el = document.getElementById(STATUS_CONTAINER_ID)
    if (el) el.innerHTML = ''
  }

  const desmontarTodos = async () => {
    await desmontarPaymentBrick()
    await desmontarStatusScreenBrick()
  }

  const montarStatusScreen = async (paymentId: string, runId: number) => {
    await desmontarPaymentBrick()
    fase.value = 'estado'
    await nextTick()

    if (runId !== mountRunId || !mpInstance) return

    await desmontarStatusScreenBrick()
    const bricksBuilder = mpInstance.bricks()
    window.statusScreenBrickController = await bricksBuilder.create(
      'statusScreen',
      STATUS_CONTAINER_ID,
      {
        initialization: {
          paymentId: String(paymentId),
        },
        customization: {
          visual: {
            hideStatusDetails: false,
            hideTransactionDate: false,
            style: {
              theme: 'default',
            },
          },
          backUrls: {
            error: window.location.href,
            return: `${window.location.origin}/app/dashboard`,
          },
        },
        callbacks: {
          onReady: () => {},
          onError: (err: any) => {
            console.warn('Status Screen Brick error:', err)
          },
        },
      }
    )
  }

  const procesarEnBackend = async (
    submitPayload: { selectedPaymentMethod?: string; formData?: Record<string, any> },
    runId: number
  ) => {
    submitError.value = ''

    // Si eligió Cuenta de Mercado Pago (Wallet), Mercado Pago maneja el flujo con preferenceId.
    if (submitPayload?.selectedPaymentMethod === 'wallet_purchase') {
      return
    }

    if (!initData.value) {
      throw new Error('La sesión de pago no está inicializada.')
    }

    const token = getToken()
    const attemptKey = generarClaveIntento(initData.value.idempotency_key)

    const response = await fetch(`${apiV1Base}/pagos/bricks/procesar`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Idempotency-Key': attemptKey,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        plan_id: initData.value.plan_id,
        licenciaToken: props.selection?.licenciaToken || undefined,
        periodo: initData.value.periodo,
        dependencia_id: initData.value.dependencia_id,
        idempotency_key: attemptKey,
        selectedPaymentMethod: submitPayload?.selectedPaymentMethod,
        formData: submitPayload?.formData || {},
      }),
    })

    const json = await response.json().catch(() => ({}))

    if (!response.ok || !json?.success || !json?.data?.payment_id) {
      const msg = json?.message || 'No se pudo procesar el pago. Revisa los datos e intenta de nuevo.'
      submitError.value = msg
      throw new Error(msg)
    }

    const resData = json.data as BricksResult
    resultado.value = resData

    if (resData.licencia_activada) {
      emit('approved', resData)
    }

    await montarStatusScreen(resData.payment_id, runId)
  }

  const inicializarYMontar = async () => {
    const runId = ++mountRunId
    submitError.value = ''
    errorMsg.value = ''
    resultado.value = null
    initData.value = null

    await desmontarTodos()

    if (!props.open || !props.selection) return

    fase.value = 'cargando'

    try {
      const token = getToken()
      const resp = await fetch(`${apiV1Base}/pagos/bricks/inicializar`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          plan_id: props.selection.planId,
          licenciaToken: props.selection.licenciaToken || undefined,
          periodo: props.selection.periodo,
          dependencia_id: props.selection.dependenciaId,
        }),
      })

      const json = await resp.json().catch(() => ({}))
      if (runId !== mountRunId) return

      if (!resp.ok || !json?.success || !json?.data?.public_key) {
        throw new Error(json?.message || 'No se pudo inicializar Mercado Pago Checkout Bricks.')
      }

      initData.value = json.data
      await cargarSdkMercadoPago()
      if (runId !== mountRunId) return

      fase.value = 'formulario'
      await nextTick()
      if (runId !== mountRunId) return

      mpInstance = new window.MercadoPago(initData.value!.public_key, { locale: 'es-MX' })
      const bricksBuilder = mpInstance.bricks()

      const initialization: Record<string, any> = {
        amount: initData.value!.amount,
        payer: initData.value!.payer_email ? { email: initData.value!.payer_email } : undefined,
      }
      if (initData.value!.preference_id) {
        initialization.preferenceId = initData.value!.preference_id
      }

      const paymentMethods: Record<string, any> = {
        creditCard: 'all',
        debitCard: 'all',
        ticket: 'all',
        maxInstallments: 1,
      }
      if (initData.value!.preference_id) {
        paymentMethods.mercadoPago = 'all'
      }

      await desmontarPaymentBrick()
      window.paymentBrickController = await bricksBuilder.create('payment', PAYMENT_CONTAINER_ID, {
        initialization,
        customization: {
          paymentMethods,
          visual: {
            style: {
              theme: 'default',
            },
          },
        },
        callbacks: {
          onReady: () => {},
          onSubmit: (payload: { selectedPaymentMethod?: string; formData?: Record<string, any> }) =>
            procesarEnBackend(payload, runId),
          onError: (err: any) => {
            console.warn('Payment Brick error:', err)
            submitError.value =
              'Ocurrió un error al validar los datos de pago. Revisa el formulario e intenta nuevamente.'
          },
        },
      })
    } catch (e: any) {
      if (runId !== mountRunId) return
      fase.value = 'error'
      errorMsg.value = e?.message || 'No pudimos cargar el formulario de Checkout Bricks.'
    }
  }

  const cerrar = async () => {
    mountRunId++
    await desmontarTodos()
    emit('close')
  }

  const reintentarConOtroMetodo = async () => {
    await inicializarYMontar()
  }

  watch(
    () => [props.open, props.selection?.planId, props.selection?.periodo] as const,
    async ([isOpen]) => {
      if (isOpen && props.selection) {
        await inicializarYMontar()
      } else {
        mountRunId++
        await desmontarTodos()
      }
    },
    { immediate: true }
  )

  onBeforeUnmount(() => {
    mountRunId++
    void desmontarTodos()
  })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="bricks-overlay" @click.self="cerrar">
      <div class="bricks-modal" role="dialog" aria-modal="true" aria-label="Pago de licencia">
        <header class="bricks-header">
          <div class="bricks-title-wrap">
            <div class="bricks-icon"><CreditCard :size="20" /></div>
            <div>
              <h2>Completar pago sin salir de cReport</h2>
              <p>
                {{ initData?.plan_nombre || selection?.nombre }} · Ciclo {{ periodoLabel }}
                <span v-if="initData?.modo === 'sandbox'" class="sandbox-pill">SANDBOX</span>
              </p>
            </div>
          </div>
          <button type="button" class="close-btn" aria-label="Cerrar" @click="cerrar">
            <X :size="18" />
          </button>
        </header>

        <div class="bricks-summary">
          <div>
            <span>Total a pagar (validado en servidor)</span>
            <strong>{{ montoFormateado }} MXN</strong>
          </div>
          <div class="secure-tag">
            <Lock :size="14" />
            <span>Protegido por Mercado Pago</span>
          </div>
        </div>

        <div class="bricks-body">
          <!-- Cargando -->
          <div v-if="fase === 'cargando'" class="bricks-state">
            <RefreshCw :size="24" class="spin" />
            <p>Preparando pasarela segura de Mercado Pago…</p>
          </div>

          <!-- Error de carga -->
          <div v-else-if="fase === 'error'" class="bricks-state error">
            <AlertCircle :size="32" />
            <h3>No pudimos cargar Checkout Bricks</h3>
            <p>{{ errorMsg }}</p>
            <div class="state-actions">
              <button type="button" class="btn-secondary" @click="inicializarYMontar">
                <RotateCcw :size="15" /> Reintentar
              </button>
              <button
                type="button"
                class="btn-primary"
                @click="
                  cerrar();
                  emit('fallbackCheckoutPro')
                "
              >
                Usar Checkout Pro (respaldo)
              </button>
            </div>
          </div>

          <!-- Payment Brick -->
          <div v-show="fase === 'formulario'" class="brick-stage">
            <div v-if="submitError" class="inline-alert" role="alert">
              <AlertCircle :size="16" />
              <span>{{ submitError }}</span>
            </div>
            <div :id="PAYMENT_CONTAINER_ID" class="brick-container"></div>
          </div>

          <!-- Status Screen Brick -->
          <div v-show="fase === 'estado'" class="brick-stage">
            <div v-if="resultado?.licencia_activada" class="approved-banner">
              <CheckCircle2 :size="18" />
              <span>
                ¡Tu licencia ya fue activada y actualizada! Puedes cerrar esta ventana para seguir
                trabajando.
              </span>
            </div>

            <div :id="STATUS_CONTAINER_ID" class="brick-container"></div>

            <div class="status-footer">
              <a
                v-if="resultado?.ticket_url && resultado.status !== 'approved'"
                :href="resultado.ticket_url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-secondary"
              >
                <ExternalLink :size="15" /> Abrir ficha / comprobante de pago
              </a>

              <button
                v-if="resultado && resultado.status !== 'approved'"
                type="button"
                class="btn-secondary"
                @click="reintentarConOtroMetodo"
              >
                <RotateCcw :size="15" /> Intentar con otro método
              </button>

              <button type="button" class="btn-primary" @click="cerrar">
                {{ resultado?.licencia_activada ? 'Listo, volver a mi licencia' : 'Cerrar' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
  .bricks-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.58);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    z-index: 1200;
  }

  .bricks-modal {
    width: 100%;
    max-width: 640px;
    max-height: 92dvh;
    background: #ffffff;
    color: #0f172a;
    color-scheme: light;
    border-radius: 18px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 24px 64px rgba(15, 23, 42, 0.28);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .bricks-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.15rem 1.35rem;
    border-bottom: 1px solid #e2e8f0;
  }

  .bricks-title-wrap {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .bricks-icon {
    width: 40px;
    height: 40px;
    border-radius: 11px;
    background: #dbeafe;
    color: #1d4ed8;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .bricks-header h2 {
    margin: 0;
    font-size: 1.1rem;
    color: #0f172a;
  }

  .bricks-header p {
    margin: 0.15rem 0 0;
    font-size: 0.84rem;
    color: #64748b;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .sandbox-pill {
    font-size: 0.68rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    padding: 0.12rem 0.45rem;
    border-radius: 999px;
    background: #fef3c7;
    color: #b45309;
  }

  .close-btn {
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    color: #475569;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    cursor: pointer;
    flex-shrink: 0;
  }

  .close-btn:hover {
    background: #e2e8f0;
    color: #0f172a;
  }

  .bricks-summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.85rem 1.35rem;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    flex-wrap: wrap;
  }

  .bricks-summary span {
    display: block;
    font-size: 0.75rem;
    color: #64748b;
  }

  .bricks-summary strong {
    font-size: 1.25rem;
    color: #1e3a8a;
  }

  .secure-tag {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: #15803d;
    background: #dcfce7;
    padding: 0.3rem 0.65rem;
    border-radius: 999px;
  }

  .bricks-body {
    padding: 1.2rem 1.35rem;
    overflow-y: auto;
    flex: 1;
  }

  .bricks-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.65rem;
    padding: 2rem 1rem;
    color: #475569;
  }

  .bricks-state.error {
    color: #991b1b;
  }

  .bricks-state h3 {
    margin: 0;
    font-size: 1.05rem;
  }

  .bricks-state p {
    margin: 0;
    font-size: 0.88rem;
    max-width: 420px;
  }

  .state-actions,
  .status-footer {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    margin-top: 1rem;
  }

  .brick-stage {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .brick-container {
    min-height: 180px;
  }

  .inline-alert {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem;
    border-radius: 10px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
    font-size: 0.85rem;
  }

  .approved-banner {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.8rem 1rem;
    border-radius: 10px;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    color: #166534;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .btn-primary,
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.62rem 1rem;
    border-radius: 10px;
    font: inherit;
    font-size: 0.86rem;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
  }

  .btn-primary {
    background: #1d4ed8;
    border: 1px solid #1d4ed8;
    color: #ffffff;
  }

  .btn-primary:hover {
    background: #1e40af;
  }

  .btn-secondary {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    color: #334155;
  }

  .btn-secondary:hover {
    background: #f8fafc;
  }

  .spin {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
</style>

