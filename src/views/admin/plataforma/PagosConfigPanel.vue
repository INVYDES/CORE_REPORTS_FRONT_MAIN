<script setup lang="ts">
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useToast } from 'vue-toastification'
  import { CheckCircle2, Copy, CreditCard, Landmark, PlugZap, Save } from 'lucide-vue-next'
  import client from '../../../api/client'

  type Ambiente = 'produccion' | 'pruebas'

  interface CuentaMp {
    id: string
    nickname?: string | null
    email?: string | null
    nombre?: string
    pais?: string | null
    verificada_en?: string
  }

  interface EstadoAmbiente {
    tiene_access_token: boolean
    tiene_webhook_secret: boolean
    public_key: string | null
    collector_id: string | null
    cuenta: CuentaMp | null
  }

  interface EstadoPayPal {
    tiene_client_id: boolean
    tiene_secret: boolean
    client_id_final: string | null
    cuenta: { email?: string | null; merchant_id?: string | null; verificada_en?: string } | null
  }

  interface Configuracion {
    ambiente: Ambiente
    pagos_habilitados: boolean
    pagos_disponibles: boolean
    tarjeta_disponible?: boolean
    token_env_configurado: boolean
    webhook_url: string
    ambientes: Record<Ambiente, EstadoAmbiente>
    paypal: { habilitado: boolean; disponible: boolean; ambientes: Record<Ambiente, EstadoPayPal> }
    actualizado_en: string | null
  }

  const toast = useToast()
  const config = ref<Configuracion | null>(null)
  const cargando = ref(true)
  const guardando = ref(false)
  const probando = ref<'mercadopago' | 'paypal' | null>(null)
  const prueba = ref<{ cuenta: CuentaMp; coincide_collector: boolean; origen: string } | null>(null)
  const pruebaPayPal = ref<{ email?: string | null; merchant_id?: string | null } | null>(null)

  const form = reactive({
    ambiente: 'produccion' as Ambiente,
    pagos_habilitados: true,
    produccion: { access_token: '', webhook_secret: '', public_key: '' },
    pruebas: { access_token: '', webhook_secret: '', public_key: '' },
    paypal_habilitado: false,
    paypal: {
      produccion: { client_id: '', secret: '' },
      pruebas: { client_id: '', secret: '' },
    },
    password_actual: '',
  })

  const limpiarSecretos = () => {
    form.produccion = { access_token: '', webhook_secret: '', public_key: '' }
    form.pruebas = { access_token: '', webhook_secret: '', public_key: '' }
    form.paypal = {
      produccion: { client_id: '', secret: '' },
      pruebas: { client_id: '', secret: '' },
    }
    form.password_actual = ''
  }

  const AMBIENTES: { valor: Ambiente; etiqueta: string }[] = [
    { valor: 'produccion', etiqueta: 'Producción · cobros reales' },
    { valor: 'pruebas', etiqueta: 'Pruebas · tarjetas de prueba (sandbox)' },
  ]

  const cuentaActiva = computed(() => config.value?.ambientes[form.ambiente]?.cuenta || null)
  const cuentaPayPal = computed(
    () => config.value?.paypal?.ambientes[form.ambiente]?.cuenta || null
  )
  const cobrosActivos = computed(
    () => !!config.value && (config.value.pagos_disponibles || config.value.paypal?.disponible)
  )

  const cargar = async () => {
    cargando.value = true
    try {
      const { data } = await client.get('/plataforma/configuracion-pagos')
      config.value = data.data
      form.ambiente = data.data.ambiente
      form.pagos_habilitados = data.data.pagos_habilitados
      form.paypal_habilitado = !!data.data.paypal?.habilitado
    } catch {
      toast.error('No se pudo cargar la configuración de pagos')
    } finally {
      cargando.value = false
    }
  }

  const guardar = async () => {
    if (!form.password_actual) {
      toast.warning('Escribe tu contraseña de administrador para guardar')
      return
    }
    guardando.value = true
    try {
      const { data } = await client.put('/plataforma/configuracion-pagos', {
        ambiente: form.ambiente,
        pagos_habilitados: form.pagos_habilitados,
        produccion: { ...form.produccion },
        pruebas: { ...form.pruebas },
        paypal_habilitado: form.paypal_habilitado,
        paypal: {
          produccion: { ...form.paypal.produccion },
          pruebas: { ...form.paypal.pruebas },
        },
        password_actual: form.password_actual,
      })
      config.value = data.data
      // Los secretos nunca vuelven del servidor: se limpian del formulario.
      limpiarSecretos()
      prueba.value = null
      pruebaPayPal.value = null
      toast.success(data.message || 'Configuración guardada')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar la configuración')
    } finally {
      guardando.value = false
    }
  }

  const probar = async (pasarela: 'mercadopago' | 'paypal' = 'mercadopago') => {
    probando.value = pasarela
    if (pasarela === 'paypal') pruebaPayPal.value = null
    else prueba.value = null
    try {
      const { data } = await client.post('/plataforma/configuracion-pagos/probar', { pasarela })
      if (pasarela === 'paypal') pruebaPayPal.value = data.data.cuenta
      else prueba.value = data.data
      toast.success(data.message || 'Conexión correcta')
      await cargar()
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message ||
          `No se pudo conectar con ${pasarela === 'paypal' ? 'PayPal' : 'Mercado Pago'}`
      )
    } finally {
      probando.value = null
    }
  }

  const copiarWebhook = async () => {
    if (!config.value) return
    try {
      await navigator.clipboard.writeText(config.value.webhook_url)
      toast.success('URL del webhook copiada')
    } catch {
      toast.info(config.value.webhook_url)
    }
  }

  const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('es-MX') : '—')

  onMounted(cargar)
</script>

<template>
  <section class="panel pagos-panel">
    <header class="pagos-header">
      <div>
        <h2><CreditCard :size="18" /> Pasarelas de pago</h2>
        <p>Cuentas a las que entra el dinero de las licencias (Mercado Pago, PayPal).</p>
      </div>
      <span
        v-if="config"
        class="badge"
        :class="cobrosActivos ? 'badge-on' : 'badge-warn'"
        data-test="estado-pagos"
      >
        {{ cobrosActivos ? 'Cobros activos' : 'Cobros desactivados' }}
      </span>
    </header>

    <div v-if="cargando" class="pagos-body muted">Cargando configuración…</div>

    <div v-else-if="config" class="pagos-body">
      <label class="field ambiente">
        <span>Ambiente activo (aplica a todas las pasarelas)</span>
        <select v-model="form.ambiente" data-test="ambiente">
          <option v-for="a in AMBIENTES" :key="a.valor" :value="a.valor">{{ a.etiqueta }}</option>
        </select>
      </label>

      <div v-if="form.ambiente === 'produccion'" class="aviso">
        En producción se cobra dinero real y llega a las cuentas que ves abajo.
      </div>

      <h3 class="pasarela-titulo">Mercado Pago</h3>

      <!-- A dónde llega el dinero -->
      <div class="destino" data-test="cuenta-destino">
        <Landmark :size="20" />
        <div>
          <strong>El dinero entra a esta cuenta de Mercado Pago</strong>
          <template v-if="cuentaActiva">
            <span>
              {{ cuentaActiva.nombre || cuentaActiva.nickname }} ·
              {{ cuentaActiva.email || 'sin correo' }} · ID {{ cuentaActiva.id }}
            </span>
            <small>Verificada el {{ fecha(cuentaActiva.verificada_en) }}</small>
          </template>
          <span v-else-if="form.ambiente === 'produccion' && config.token_env_configurado">
            Se usa el Access Token del archivo .env del servidor. Usa «Probar conexión» para ver de
            quién es, o guarda aquí uno nuevo.
          </span>
          <span v-else>Aún no hay una cuenta configurada para este ambiente.</span>
          <small class="nota">
            Para pasar el dinero a tu tarjeta o cuenta bancaria (CLABE), configúralo dentro de esa
            cuenta de Mercado Pago, en la opción de retirar dinero. CsRecords no guarda datos
            bancarios.
          </small>
        </div>
      </div>

      <label class="check">
        <input v-model="form.pagos_habilitados" type="checkbox" data-test="habilitar" />
        <span>
          Cobrar con Mercado Pago (su página de pago y el formulario de tarjeta en CsRecords)
        </span>
      </label>

      <div v-for="a in AMBIENTES" :key="a.valor" class="credenciales">
        <h3>
          Credenciales de {{ a.valor === 'produccion' ? 'producción' : 'pruebas' }}
          <CheckCircle2 v-if="config.ambientes[a.valor].tiene_access_token" :size="15" class="ok" />
        </h3>
        <div class="grid-2">
          <label class="field">
            <span>
              Access Token
              {{
                config.ambientes[a.valor].tiene_access_token
                  ? '(guardado · vacío para conservar)'
                  : ''
              }}
            </span>
            <input
              v-model="form[a.valor].access_token"
              type="password"
              autocomplete="off"
              :placeholder="
                a.valor === 'produccion' ? 'APP_USR-…' : 'TEST-… o APP_USR-… de usuario de prueba'
              "
              :data-test="`token-${a.valor}`"
            />
          </label>
          <label class="field">
            <span>
              Secreto del webhook
              {{
                config.ambientes[a.valor].tiene_webhook_secret
                  ? '(guardado · vacío para conservar)'
                  : '(opcional)'
              }}
            </span>
            <input v-model="form[a.valor].webhook_secret" type="password" autocomplete="off" />
          </label>
          <label class="field">
            <span>
              Public Key (para el formulario de tarjeta)
              {{ config.ambientes[a.valor].public_key ? '· guardada' : '' }}
            </span>
            <input
              v-model="form[a.valor].public_key"
              type="text"
              autocomplete="off"
              :placeholder="config.ambientes[a.valor].public_key || 'APP_USR-… o TEST-…'"
              :data-test="`public-key-${a.valor}`"
            />
          </label>
        </div>
        <small v-if="config.ambientes[a.valor].cuenta" class="muted">
          Cuenta:
          {{
            config.ambientes[a.valor].cuenta?.email || config.ambientes[a.valor].cuenta?.nickname
          }}
          · ID {{ config.ambientes[a.valor].collector_id }}
        </small>
      </div>

      <div class="webhook">
        <span
          >URL del webhook (pégala en tu aplicación de Mercado Pago → Webhooks, evento
          «Pagos»)</span
        >
        <div class="webhook-row">
          <code data-test="webhook-url">{{ config.webhook_url }}</code>
          <button type="button" class="btn-secondary" @click="copiarWebhook">
            <Copy :size="15" /> Copiar
          </button>
        </div>
      </div>

      <div v-if="prueba" class="resultado" :class="prueba.coincide_collector ? 'bien' : 'mal'">
        <strong>Conexión correcta.</strong>
        El dinero entra a {{ prueba.cuenta.nombre || prueba.cuenta.nickname }} ({{
          prueba.cuenta.email
        }}), ID {{ prueba.cuenta.id }}.
        <span v-if="!prueba.coincide_collector">
          Ojo: no coincide con la cuenta guardada; vuelve a guardar el Access Token.
        </span>
        <span v-if="prueba.origen === 'env'"> (Token tomado del .env del servidor.)</span>
      </div>
      <div class="acciones-pasarela">
        <button
          type="button"
          class="btn-secondary"
          :disabled="probando !== null"
          @click="probar('mercadopago')"
        >
          <PlugZap :size="16" />
          {{ probando === 'mercadopago' ? 'Probando…' : 'Probar Mercado Pago' }}
        </button>
      </div>

      <!-- ---------------- PayPal ---------------- -->
      <h3 class="pasarela-titulo">PayPal</h3>

      <div class="destino paypal" data-test="cuenta-paypal">
        <Landmark :size="20" />
        <div>
          <strong>El dinero entra a esta cuenta de PayPal</strong>
          <template v-if="cuentaPayPal">
            <span>
              {{ cuentaPayPal.email || 'correo no disponible' }} · ID de comercio
              {{ cuentaPayPal.merchant_id || '—' }}
            </span>
            <small>Verificada el {{ fecha(cuentaPayPal.verificada_en) }}</small>
          </template>
          <span v-else>Aún no hay una cuenta de PayPal configurada para este ambiente.</span>
          <small class="nota">
            El cobro queda en tu saldo de PayPal. Para pasarlo a tu cuenta bancaria, vincúlala en
            PayPal y retira desde ahí. CsRecords no guarda datos bancarios.
          </small>
        </div>
      </div>

      <label class="check">
        <input v-model="form.paypal_habilitado" type="checkbox" data-test="habilitar-paypal" />
        <span>Cobrar con PayPal (saldo PayPal o tarjeta)</span>
      </label>

      <div v-for="a in AMBIENTES" :key="`pp-${a.valor}`" class="credenciales">
        <h4>
          Credenciales de {{ a.valor === 'produccion' ? 'producción (Live)' : 'pruebas (Sandbox)' }}
          <CheckCircle2
            v-if="config.paypal.ambientes[a.valor].tiene_secret"
            :size="15"
            class="ok"
          />
        </h4>
        <div class="grid-2">
          <label class="field">
            <span>
              Client ID
              {{
                config.paypal.ambientes[a.valor].client_id_final
                  ? `(guardado ${config.paypal.ambientes[a.valor].client_id_final} · vacío para conservar)`
                  : ''
              }}
            </span>
            <input
              v-model="form.paypal[a.valor].client_id"
              type="text"
              autocomplete="off"
              :data-test="`paypal-id-${a.valor}`"
            />
          </label>
          <label class="field">
            <span>
              Secret
              {{
                config.paypal.ambientes[a.valor].tiene_secret
                  ? '(guardado · vacío para conservar)'
                  : ''
              }}
            </span>
            <input
              v-model="form.paypal[a.valor].secret"
              type="password"
              autocomplete="off"
              :data-test="`paypal-secret-${a.valor}`"
            />
          </label>
        </div>
      </div>
      <small class="muted">
        Las credenciales están en developer.paypal.com → Apps &amp; Credentials (Live o Sandbox).
      </small>

      <div v-if="pruebaPayPal" class="resultado bien">
        <strong>Conexión correcta.</strong>
        El dinero entra a {{ pruebaPayPal.email || 'la cuenta PayPal de la app' }} (ID de comercio
        {{ pruebaPayPal.merchant_id || '—' }}).
      </div>
      <div class="acciones-pasarela">
        <button
          type="button"
          class="btn-secondary"
          :disabled="probando !== null"
          @click="probar('paypal')"
        >
          <PlugZap :size="16" />
          {{ probando === 'paypal' ? 'Probando…' : 'Probar PayPal' }}
        </button>
      </div>

      <hr class="separador" />

      <label class="field">
        <span>Tu contraseña de administrador (para guardar)</span>
        <input
          v-model="form.password_actual"
          type="password"
          autocomplete="current-password"
          data-test="password-actual"
        />
      </label>

      <div class="acciones">
        <button
          type="button"
          class="btn-primary"
          :disabled="guardando"
          data-test="guardar-pagos"
          @click="guardar"
        >
          <Save :size="16" /> {{ guardando ? 'Guardando…' : 'Guardar configuración' }}
        </button>
      </div>
      <small class="muted">Última actualización: {{ fecha(config.actualizado_en) }}</small>
    </div>
  </section>
</template>

<style scoped>
  .pagos-panel {
    margin-top: 1.5rem;
  }

  .pagos-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding: 1rem 1.25rem;
    border-bottom: 1px solid #e2e8f0;
  }

  .pagos-header h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 1.05rem;
  }

  .pagos-header p {
    margin: 0.25rem 0 0;
    color: #64748b;
    font-size: 0.85rem;
  }

  .pagos-body {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1.25rem;
  }

  .destino {
    display: flex;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    border: 1px solid #bae6fd;
    border-left: 4px solid #009ee3;
    border-radius: 10px;
    background: #f0f9ff;
    color: #0c4a6e;
  }

  .destino > div {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.88rem;
  }

  .destino .nota {
    margin-top: 0.35rem;
    color: #475569;
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.75rem 1rem;
    align-items: end;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.8rem;
    color: #475569;
  }

  .field input,
  .field select {
    padding: 0.6rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    background: #fff;
    color: #0f172a;
    font: inherit;
    font-size: 0.9rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.88rem;
    color: #334155;
    padding-bottom: 0.6rem;
  }

  .aviso {
    padding: 0.6rem 0.85rem;
    border-radius: 10px;
    background: #fef3c7;
    color: #92400e;
    font-size: 0.82rem;
  }

  .credenciales {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding-top: 0.75rem;
    border-top: 1px dashed #e2e8f0;
  }

  .credenciales h3,
  .credenciales h4 {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    font-size: 0.9rem;
  }

  .ok {
    color: #16a34a;
  }

  .pasarela-titulo {
    margin: 0.5rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid #e2e8f0;
    font-size: 1rem;
    color: #0f172a;
  }

  .destino.paypal {
    border-color: #c7d2fe;
    border-left-color: #003087;
    background: #eef2ff;
    color: #1e1b4b;
  }

  .acciones-pasarela {
    display: flex;
    justify-content: flex-start;
  }

  .acciones-pasarela button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .separador {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 0.25rem 0;
  }

  .ambiente {
    max-width: 420px;
  }

  .webhook {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.8rem;
    color: #475569;
  }

  .webhook-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }

  .webhook code {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    padding: 0.55rem 0.75rem;
    border-radius: 8px;
    background: #f1f5f9;
    color: #0f172a;
  }

  .resultado {
    padding: 0.7rem 0.9rem;
    border-radius: 10px;
    font-size: 0.85rem;
  }

  .resultado.bien {
    background: #dcfce7;
    color: #166534;
  }

  .resultado.mal {
    background: #ffe4e6;
    color: #9f1239;
  }

  .acciones {
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .acciones button,
  .webhook button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .muted {
    color: #64748b;
    font-size: 0.8rem;
  }

  /* Mismos estilos que el resto del panel de plataforma. */
  .badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }

  .badge-on {
    background: #dcfce7;
    color: #15803d;
  }
  .badge-warn {
    background: #fef3c7;
    color: #b45309;
  }

  .btn-primary,
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    border-radius: 9px;
    padding: 0.6rem 0.9rem;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .btn-primary {
    background: #6d28d9;
    border: 1px solid #6d28d9;
    color: #fff;
  }

  .btn-secondary {
    background: #fff;
    border: 1px solid #cbd5e1;
    color: #334155;
  }

  .btn-primary:disabled,
  .btn-secondary:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
</style>
