<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import client from '../../../api/client'
  import { useAuthStore } from '../../../stores/authStore'
  import { useToast } from 'vue-toastification'
  import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-vue-next'
  import PricingPlans from '../../../components/shared/PricingPlans.vue'
  import SelectorPasarela from '../../../components/shared/SelectorPasarela.vue'
  import CheckoutBricksModal, {
    type BricksPlanSelection,
  } from '../../../components/licencias/CheckoutBricksModal.vue'
  import { usePasarelas } from '../../../composables/usePasarelas'
  import type { CicloPago, PlanCatalogo } from '../../../config/planes'

  const router = useRouter()
  const auth = useAuthStore()
  const { currentUser, isLicenciaVencida, isAdmin } = storeToRefs(auth)
  const toast = useToast()
  const { pasarelas, seleccionada: pasarela } = usePasarelas()

  const licencias = ref<any[]>([])
  const loading = ref(true)
  const comprando = ref<string | null>(null)

  // Bandera de coexistencia: si Checkout Bricks está ON en /configuraciones (.env USE_CHECKOUT_BRICKS),
  // el pago ocurre dentro del modal sin salir de cReport; si está OFF, usa Checkout Pro actual.
  const bricksDisponible = ref(false)
  const bricksModalOpen = ref(false)
  const bricksSelection = ref<BricksPlanSelection | null>(null)
  const ultimoPayloadPlan = ref<{ plan: PlanCatalogo; ciclo: CicloPago } | null>(null)

  const dependencia = computed(() => currentUser.value?.dependencia || null)
  const planActual = computed(() => {
    const plan = dependencia.value?.tipo_licencia || ''
    return (({ trial: 'Gratis', mensual: 'Mensual', anual: 'Anual' }) as any)[plan] || plan || '-'
  })
  const expiracion = computed(() =>
    dependencia.value?.fecha_expiracion
      ? String(dependencia.value.fecha_expiracion).slice(0, 10)
      : 'Sin fecha'
  )

  const licenciasPorCodigo = computed(
    () => new Map(licencias.value.map(licencia => [licencia.codigo, licencia]))
  )

  const loadPlanes = async () => {
    loading.value = true
    try {
      const [planesRes, bricksRes] = await Promise.allSettled([
        client.get('/licencias/disponibles'),
        client.get('/pagos/bricks/config'),
      ])
      if (planesRes.status === 'fulfilled') {
        licencias.value = planesRes.value.data.data || []
      } else {
        toast.error('No se pudieron cargar los planes')
      }
      if (bricksRes.status === 'fulfilled') {
        bricksDisponible.value = Boolean(bricksRes.value.data?.data?.bricks_disponible)
      }
    } finally {
      loading.value = false
    }
  }

  const ejecutarCheckoutPro = async (plan: PlanCatalogo, licencia: any) => {
    comprando.value = plan.codigo
    try {
      // Preferir el token opaco del plan; el endpoint por id queda como respaldo.
      const { data } = licencia.token
        ? await client.post('/licencias/comprar-mercadopago', {
            licenciaToken: licencia.token,
            pasarela: pasarela.value || undefined,
          })
        : await client.post(`/licencias/${licencia.id}/comprar-mercadopago`, {
            pasarela: pasarela.value || undefined,
          })
      if (data.init_point) {
        window.location.href = data.init_point
        return
      }

      toast.success('Licencia activada correctamente')
      await auth.fetchMe()
      router.push({ name: isLicenciaVencida.value ? 'licencia' : 'dashboard' })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo iniciar el pago')
    } finally {
      comprando.value = null
    }
  }

  const comprar = async (payload: { plan: PlanCatalogo; ciclo: CicloPago }) => {
    const { plan, ciclo } = payload

    if (plan.empresarial) {
      window.location.href =
        'mailto:contacto@corion.mx?subject=Solicitud%20de%20plan%20Enterprise%20coreReports'
      return
    }

    if (comprando.value !== null) return

    const codigo = plan.gratuito
      ? 'trial'
      : ciclo === 'anual'
        ? plan.codigoLicenciaAnual
        : plan.codigoLicenciaMensual
    const licencia = codigo ? licenciasPorCodigo.value.get(codigo) : null

    if (!licencia) {
      toast.error('El plan seleccionado no está disponible. Recarga la página e intenta de nuevo.')
      return
    }

    // Plan de pago + Checkout Bricks activo: abrir modal embebido sin salir de cReport.
    if (!plan.gratuito && bricksDisponible.value) {
      ultimoPayloadPlan.value = payload
      bricksSelection.value = {
        planId: Number(licencia.id),
        licenciaToken: licencia.token || undefined,
        nombre: licencia.nombre || plan.codigo,
        periodo: ciclo === 'anual' ? 'anual' : 'mensual',
        dependenciaId: Number(dependencia.value?.id || (currentUser.value as any)?.dependencia_id || 0),
        montoVisual:
          ciclo === 'anual' && licencia.precio_anual
            ? Number(licencia.precio_anual)
            : Number(licencia.precio || 0),
      }
      bricksModalOpen.value = true
      return
    }

    await ejecutarCheckoutPro(plan, licencia)
  }

  const onBricksApproved = async () => {
    toast.success('¡Pago aprobado! Tu licencia está activa.')
    await auth.fetchMe()
  }

  const onBricksFallbackCheckoutPro = async () => {
    const payload = ultimoPayloadPlan.value
    if (!payload) return
    const { plan, ciclo } = payload
    const codigo = ciclo === 'anual' ? plan.codigoLicenciaAnual : plan.codigoLicenciaMensual
    const licencia = codigo ? licenciasPorCodigo.value.get(codigo) : null
    if (licencia) {
      await ejecutarCheckoutPro(plan, licencia)
    }
  }

  onMounted(() => {
    if (isAdmin.value) loadPlanes()
    else loading.value = false
  })
</script>

<template>
  <div class="license-page">
    <header>
      <span class="eyebrow"><ShieldCheck :size="16" /> Licencia</span>
      <h1>Tu licencia de CsRecords</h1>
      <p>Consulta el estado de tu plan y renueva con Mercado Pago.</p>
    </header>

    <section class="current-card" :class="{ expired: isLicenciaVencida }">
      <div class="current-icon">
        <AlertTriangle v-if="isLicenciaVencida" :size="24" />
        <CheckCircle2 v-else :size="24" />
      </div>
      <div class="current-info">
        <span class="label">{{ isLicenciaVencida ? 'Licencia vencida' : 'Licencia vigente' }}</span>
        <h2>{{ dependencia?.nombre || 'Tu empresa' }}</h2>
        <p>
          Plan <strong class="capitalize">{{ planActual }}</strong> · Vence el
          <strong>{{ expiracion }}</strong>
        </p>
      </div>
      <div class="current-meta">
        <span>Usuarios</span>
        <strong>{{ dependencia?.limite_usuarios ?? '—' }}</strong>
        <span>Reportes / mes</span>
        <strong>Ilimitados</strong>
      </div>
    </section>

    <template v-if="isAdmin">
      <h2 class="section-title">Renueva o cambia de plan</h2>

      <div v-if="!bricksDisponible" class="selector-wrap">
        <SelectorPasarela v-model="pasarela" :pasarelas="pasarelas" />
      </div>

      <PricingPlans :cargando="loading" :comprando="comprando" modo="licencia" @select="comprar" />
    </template>

    <section v-else class="current-card">
      <div class="current-info">
        <span class="label">Solo administradores</span>
        <h2>Pide a un administrador que renueve el plan</h2>
        <p>
          Solo los administradores de tu empresa pueden renovar o cambiar la licencia. Cuando la
          renueven, vuelve a iniciar sesión para seguir trabajando.
        </p>
      </div>
    </section>

    <p class="note">
      <template v-if="bricksDisponible">
        Paga directamente dentro de cReport con tarjeta de crédito/débito, efectivo (OXXO) o tu
        cuenta de Mercado Pago. Tu licencia se activa automáticamente al acreditarse el pago.
      </template>
      <template v-else>
        El cobro se realiza en Mercado Pago con tarjeta de crédito o débito (guardada en tu cuenta
        de Mercado Pago o una nueva). Al aprobarse el pago, tu licencia se activa automáticamente.
      </template>
    </p>

    <CheckoutBricksModal
      :open="bricksModalOpen"
      :selection="bricksSelection"
      @close="bricksModalOpen = false"
      @approved="onBricksApproved"
      @fallback-checkout-pro="onBricksFallbackCheckoutPro"
    />
  </div>
</template>

<style scoped>
  .license-page {
    max-width: 1240px;
    margin: 0 auto;
    padding: 2rem;
    color: #0f172a;
  }

  header {
    margin-bottom: 1.5rem;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: #7c3aed;
    font-weight: 700;
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0.35rem 0 0.25rem;
    font-size: 1.75rem;
  }

  header p {
    margin: 0;
    color: #64748b;
  }

  .current-card {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 1rem;
    align-items: center;
    padding: 1.25rem;
    border-radius: 16px;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    margin-bottom: 2rem;
  }

  .current-card.expired {
    background: #fffbeb;
    border-color: #fde68a;
  }

  .current-icon {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: #dcfce7;
    color: #15803d;
    display: grid;
    place-items: center;
  }

  .current-card.expired .current-icon {
    background: #fef3c7;
    color: #b45309;
  }

  .current-info .label {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #15803d;
  }

  .current-card.expired .current-info .label {
    color: #b45309;
  }

  .current-info h2 {
    margin: 0.2rem 0;
    font-size: 1.15rem;
  }

  .current-info p {
    margin: 0;
    color: #475569;
    font-size: 0.88rem;
  }

  .current-meta {
    display: grid;
    grid-template-columns: auto auto;
    gap: 0.15rem 0.75rem;
    font-size: 0.78rem;
    color: #64748b;
  }

  .current-meta strong {
    color: #0f172a;
    text-align: right;
  }

  .capitalize {
    text-transform: capitalize;
  }

  .section-title {
    font-size: 1.1rem;
    margin: 0 0 1rem;
  }

  .selector-wrap {
    max-width: 560px;
    margin: 0 0 1.25rem;
  }

  .selector-wrap:empty {
    display: none;
  }

  .note {
    margin-top: 1.5rem;
    color: #64748b;
    font-size: 0.82rem;
    text-align: center;
  }

  @media (max-width: 720px) {
    .license-page {
      padding: 1rem;
    }
    .current-card {
      grid-template-columns: auto 1fr;
    }
    .current-meta {
      grid-column: 1 / -1;
      grid-template-columns: repeat(2, auto);
    }
  }
</style>
