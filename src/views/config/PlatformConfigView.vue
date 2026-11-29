<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useToast } from 'vue-toastification'
  import {
    Check,
    CheckCircle2,
    Copy,
    CreditCard,
    Eye,
    EyeOff,
    KeyRound,
    Lock,
    LogOut,
    Mail,
    RefreshCw,
    Save,
    Send,
    Settings,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    UserCheck,
    XCircle,
  } from 'lucide-vue-next'
  import {
    clearConfigToken,
    configPanelApi,
    getConfigToken,
    setConfigToken,
    type ConfigPanelUsuario,
    type PlataformaConfigResponse,
  } from '../../api/configPanelClient'

  const toast = useToast()

  // Estado general de autenticación del panel independiente
  const checkingAuth = ref(true)
  const migracionPendiente = ref(false)
  const requiereConfigInicial = ref(false)
  const currentAdmin = ref<ConfigPanelUsuario | null>(null)
  const setupToken = ref<string | null>(null)

  // Tabs del panel
  type TabKey = 'pagos' | 'correo' | 'seguridad'
  const activeTab = ref<TabKey>('pagos')

  // Formulario de login
  const loginForm = ref({ usuario: '', password: '' })
  const showLoginPassword = ref(false)
  const loggingIn = ref(false)
  const loginError = ref('')

  // Formulario de creación definitiva tras acceso inicial de 1 solo uso
  const setupForm = ref({
    usuario: '',
    nombre: '',
    password: '',
    password_confirmation: '',
  })
  const showSetupPassword = ref(false)
  const completingSetup = ref(false)
  const setupError = ref('')

  // Estado de configuraciones
  const loadingConfig = ref(false)
  const configMeta = ref<PlataformaConfigResponse | null>(null)

  // Formulario Pagos (Mercado Pago)
  const pagosForm = ref({
    mercadopago_activo: false,
    use_checkout_bricks: false,
    mercadopago_modo: 'produccion' as 'produccion' | 'sandbox',
    mercadopago_public_key: '',
    mercadopago_access_token: '',
    mercadopago_webhook_secret: '',
    limpiar_access_token: false,
    limpiar_webhook_secret: false,
  })
  const showMpToken = ref(false)
  const showMpSecret = ref(false)
  const savingPagos = ref(false)
  const testingPagos = ref(false)
  const mpTestResult = ref<{
    ok: boolean
    message: string
    cuenta?: {
      id: number | string | null
      nickname: string | null
      email: string | null
      site_id: string | null
      entorno: string
    }
  } | null>(null)
  const copiedWebhook = ref(false)

  // Formulario Correo SMTP + Reglas
  const correoForm = ref({
    mail_activo: false,
    mail_host: '',
    mail_port: 587,
    mail_encryption: 'tls' as 'tls' | 'ssl' | 'none',
    mail_username: '',
    mail_password: '',
    limpiar_mail_password: false,
    mail_from_address: '',
    mail_from_name: 'CoreReports',
    correo_verificacion_obligatoria: true,
    correo_tipos_habilitados: ['verificacion', 'recuperacion', 'pago', 'licencia'] as string[],
    correo_codigo_expiracion_minutos: 20,
    correo_reenvio_segundos: 60,
    correo_max_intentos_codigo: 5,
  })
  const showMailPassword = ref(false)
  const savingCorreo = ref(false)
  const testingCorreo = ref(false)
  const testEmailDestino = ref('')
  const mailTestResult = ref<{ ok: boolean; message: string } | null>(null)

  // Cambio de contraseña
  const passwordForm = ref({
    password_actual: '',
    password: '',
    password_confirmation: '',
  })
  const changingPassword = ref(false)

  const tiposCorreoOpciones = [
    {
      id: 'verificacion',
      label: 'Códigos de validación de cuenta',
      desc: 'Código de 6 dígitos y enlace al registrarse',
    },
    {
      id: 'pago',
      label: 'Notificaciones de pagos',
      desc: 'Confirmaciones de pago de licencias por Mercado Pago',
    },
    {
      id: 'licencia',
      label: 'Alertas de licencia',
      desc: 'Avisos de licencia por vencer y vencida',
    },
    {
      id: 'recuperacion',
      label: 'Recuperación de contraseña',
      desc: 'Enlaces de restablecimiento de acceso',
    },
    {
      id: 'bienvenida',
      label: 'Correo de bienvenida',
      desc: 'Mensaje inicial al crear una cuenta nueva',
    },
    {
      id: 'notificacion',
      label: 'Notificaciones generales',
      desc: 'Envíos automáticos del sistema',
    },
  ]

  const origenLabel = (origen?: 'db' | 'env' | 'sin_configurar') => {
    if (origen === 'db') return { text: 'Activo (Panel / BD)', cls: 'badge-green' }
    if (origen === 'env') return { text: 'Respaldo (.env)', cls: 'badge-blue' }
    return { text: 'Sin configurar', cls: 'badge-warn' }
  }

  const mpOrigen = computed(() => origenLabel(configMeta.value?.pagos.origen_activo))
  const mailOrigen = computed(() => origenLabel(configMeta.value?.correo.origen_activo))

  const hydrateForms = (data: PlataformaConfigResponse) => {
    configMeta.value = data
    pagosForm.value = {
      mercadopago_activo: Boolean(data.pagos.mercadopago_activo),
      use_checkout_bricks: Boolean(data.pagos.use_checkout_bricks),
      mercadopago_modo: data.pagos.mercadopago_modo === 'sandbox' ? 'sandbox' : 'produccion',
      mercadopago_public_key: data.pagos.mercadopago_public_key || '',
      mercadopago_access_token: '',
      mercadopago_webhook_secret: '',
      limpiar_access_token: false,
      limpiar_webhook_secret: false,
    }
    correoForm.value = {
      mail_activo: Boolean(data.correo.mail_activo),
      mail_host: data.correo.mail_host || '',
      mail_port: Number(data.correo.mail_port || 587),
      mail_encryption: (data.correo.mail_encryption || 'tls') as 'tls' | 'ssl' | 'none',
      mail_username: data.correo.mail_username || '',
      mail_password: '',
      limpiar_mail_password: false,
      mail_from_address: data.correo.mail_from_address || '',
      mail_from_name: data.correo.mail_from_name || 'CoreReports',
      correo_verificacion_obligatoria: Boolean(data.correo.correo_verificacion_obligatoria),
      correo_tipos_habilitados: Array.isArray(data.correo.correo_tipos_habilitados)
        ? [...data.correo.correo_tipos_habilitados]
        : ['verificacion', 'recuperacion', 'pago', 'licencia'],
      correo_codigo_expiracion_minutos: Number(data.correo.correo_codigo_expiracion_minutos || 20),
      correo_reenvio_segundos: Number(data.correo.correo_reenvio_segundos || 60),
      correo_max_intentos_codigo: Number(data.correo.correo_max_intentos_codigo || 5),
    }
  }

  const cargarConfiguracion = async () => {
    loadingConfig.value = true
    try {
      const res = await configPanelApi.obtenerConfiguracion()
      hydrateForms(res.data)
    } catch (e: any) {
      if (e?.response?.status === 401) {
        clearConfigToken()
        currentAdmin.value = null
        toast.warning('Tu sesión expiró. Inicia sesión nuevamente.')
      } else {
        toast.error(e?.response?.data?.message || 'No se pudo cargar la configuración')
      }
    } finally {
      loadingConfig.value = false
    }
  }

  const inicializar = async () => {
    checkingAuth.value = true
    migracionPendiente.value = false
    try {
      const token = getConfigToken()
      if (token) {
        try {
          const meRes = await configPanelApi.me()
          currentAdmin.value = meRes.usuario
          await cargarConfiguracion()
          return
        } catch {
          clearConfigToken()
          currentAdmin.value = null
        }
      }

      const est = await configPanelApi.estado()
      requiereConfigInicial.value = Boolean(est.requiere_configuracion_inicial)
    } catch (e: any) {
      if (e?.response?.status === 503) {
        migracionPendiente.value = true
      } else {
        loginError.value =
          e?.response?.data?.message || 'No se pudo conectar con el servicio de configuraciones.'
      }
    } finally {
      checkingAuth.value = false
    }
  }

  const handleLogin = async () => {
    loginError.value = ''
    if (!loginForm.value.usuario.trim() || !loginForm.value.password) {
      loginError.value = 'Ingresa tu usuario y contraseña.'
      return
    }
    loggingIn.value = true
    try {
      const res = await configPanelApi.login(
        loginForm.value.usuario.trim(),
        loginForm.value.password
      )
      if (res.requiere_cambio_inicial && res.setup_token) {
        setupToken.value = res.setup_token
        setupForm.value = { usuario: '', nombre: '', password: '', password_confirmation: '' }
        loginForm.value.password = ''
        toast.info('Acceso inicial validado. Crea tu usuario y contraseña definitivos.')
        return
      }

      if (res.token && res.usuario) {
        setConfigToken(res.token)
        currentAdmin.value = res.usuario
        loginForm.value = { usuario: '', password: '' }
        await cargarConfiguracion()
        toast.success('Sesión iniciada')
      }
    } catch (e: any) {
      loginError.value = e?.response?.data?.message || 'Credenciales incorrectas.'
    } finally {
      loggingIn.value = false
    }
  }

  const handleCompletarRegistro = async () => {
    setupError.value = ''
    if (!setupToken.value) return
    if (setupForm.value.usuario.trim().length < 3) {
      setupError.value = 'El usuario debe tener al menos 3 caracteres.'
      return
    }
    if (setupForm.value.password.length < 8) {
      setupError.value = 'La contraseña debe tener al menos 8 caracteres.'
      return
    }
    if (setupForm.value.password !== setupForm.value.password_confirmation) {
      setupError.value = 'Las contraseñas no coinciden.'
      return
    }

    completingSetup.value = true
    try {
      const res = await configPanelApi.completarRegistro(setupToken.value, {
        usuario: setupForm.value.usuario.trim(),
        nombre: setupForm.value.nombre.trim() || undefined,
        password: setupForm.value.password,
        password_confirmation: setupForm.value.password_confirmation,
      })
      setConfigToken(res.token)
      currentAdmin.value = res.usuario
      setupToken.value = null
      requiereConfigInicial.value = false
      setupForm.value = { usuario: '', nombre: '', password: '', password_confirmation: '' }
      toast.success(res.message || 'Usuario definitivo creado correctamente')
      await cargarConfiguracion()
    } catch (e: any) {
      const errors = e?.response?.data?.errors
      const firstErr = errors ? Object.values(errors).flat()[0] : null
      setupError.value =
        (firstErr as string) || e?.response?.data?.message || 'No se pudo completar el registro.'
      if (e?.response?.status === 401 || e?.response?.status === 403) {
        setupToken.value = null
      }
    } finally {
      completingSetup.value = false
    }
  }

  const handleLogout = async () => {
    try {
      await configPanelApi.logout()
    } catch {
      // Ignorar errores de red al cerrar sesión
    }
    clearConfigToken()
    currentAdmin.value = null
    configMeta.value = null
    mpTestResult.value = null
    mailTestResult.value = null
    toast.info('Sesión cerrada')
    await inicializar()
  }

  const guardarPagos = async () => {
    savingPagos.value = true
    mpTestResult.value = null
    try {
      const res = await configPanelApi.guardarPagos({
        mercadopago_activo: pagosForm.value.mercadopago_activo,
        use_checkout_bricks: pagosForm.value.use_checkout_bricks,
        mercadopago_modo: pagosForm.value.mercadopago_modo,
        mercadopago_public_key: pagosForm.value.mercadopago_public_key.trim(),
        mercadopago_access_token: pagosForm.value.mercadopago_access_token.trim() || undefined,
        mercadopago_webhook_secret: pagosForm.value.mercadopago_webhook_secret.trim() || undefined,
        limpiar_access_token: pagosForm.value.limpiar_access_token,
        limpiar_webhook_secret: pagosForm.value.limpiar_webhook_secret,
      })
      hydrateForms(res.data)
      toast.success(res.message || 'Configuración de Mercado Pago guardada')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar la configuración de pagos')
    } finally {
      savingPagos.value = false
    }
  }

  const probarPagos = async () => {
    testingPagos.value = true
    mpTestResult.value = null
    try {
      const res = await configPanelApi.probarPagos(
        pagosForm.value.mercadopago_access_token.trim() || undefined
      )
      mpTestResult.value = { ok: true, message: res.message, cuenta: res.cuenta }
      toast.success('Conexión con Mercado Pago exitosa')
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'No se pudo validar la conexión con Mercado Pago'
      mpTestResult.value = { ok: false, message: msg }
      toast.error(msg)
    } finally {
      testingPagos.value = false
    }
  }

  const copiarWebhook = async () => {
    const url = configMeta.value?.pagos.webhook_url
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      copiedWebhook.value = true
      toast.success('URL de Webhook copiada')
      setTimeout(() => {
        copiedWebhook.value = false
      }, 2500)
    } catch {
      toast.error('No se pudo copiar la URL')
    }
  }

  const aplicarPresetSmtp = (preset: 'ionos-tls' | 'ionos-ssl' | 'gmail' | 'office365') => {
    if (preset === 'ionos-tls') {
      correoForm.value.mail_host = 'smtp.ionos.mx'
      correoForm.value.mail_port = 587
      correoForm.value.mail_encryption = 'tls'
    } else if (preset === 'ionos-ssl') {
      correoForm.value.mail_host = 'smtp.ionos.mx'
      correoForm.value.mail_port = 465
      correoForm.value.mail_encryption = 'ssl'
    } else if (preset === 'gmail') {
      correoForm.value.mail_host = 'smtp.gmail.com'
      correoForm.value.mail_port = 587
      correoForm.value.mail_encryption = 'tls'
    } else if (preset === 'office365') {
      correoForm.value.mail_host = 'smtp.office365.com'
      correoForm.value.mail_port = 587
      correoForm.value.mail_encryption = 'tls'
    }
  }

  const toggleTipoCorreo = (id: string) => {
    const list = correoForm.value.correo_tipos_habilitados
    if (list.includes(id)) {
      correoForm.value.correo_tipos_habilitados = list.filter(item => item !== id)
    } else {
      correoForm.value.correo_tipos_habilitados = [...list, id]
    }
  }

  const guardarCorreo = async () => {
    savingCorreo.value = true
    mailTestResult.value = null
    try {
      const res = await configPanelApi.guardarCorreo({
        mail_activo: correoForm.value.mail_activo,
        mail_host: correoForm.value.mail_host.trim(),
        mail_port: Number(correoForm.value.mail_port || 587),
        mail_encryption: correoForm.value.mail_encryption,
        mail_username: correoForm.value.mail_username.trim(),
        mail_password: correoForm.value.mail_password.trim() || undefined,
        limpiar_mail_password: correoForm.value.limpiar_mail_password,
        mail_from_address: correoForm.value.mail_from_address.trim(),
        mail_from_name: correoForm.value.mail_from_name.trim(),
        correo_verificacion_obligatoria: correoForm.value.correo_verificacion_obligatoria,
        correo_tipos_habilitados: correoForm.value.correo_tipos_habilitados,
        correo_codigo_expiracion_minutos: Number(correoForm.value.correo_codigo_expiracion_minutos),
        correo_reenvio_segundos: Number(correoForm.value.correo_reenvio_segundos),
        correo_max_intentos_codigo: Number(correoForm.value.correo_max_intentos_codigo),
      })
      hydrateForms(res.data)
      toast.success(res.message || 'Configuración de correo guardada')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar la configuración de correo')
    } finally {
      savingCorreo.value = false
    }
  }

  const probarCorreo = async () => {
    if (!testEmailDestino.value.trim()) {
      toast.warning('Ingresa un correo electrónico de destino para la prueba')
      return
    }
    testingCorreo.value = true
    mailTestResult.value = null
    try {
      const res = await configPanelApi.probarCorreo({
        destinatario: testEmailDestino.value.trim(),
        mail_host: correoForm.value.mail_host.trim() || undefined,
        mail_port: Number(correoForm.value.mail_port || 587),
        mail_encryption: correoForm.value.mail_encryption,
        mail_username: correoForm.value.mail_username.trim() || undefined,
        mail_password: correoForm.value.mail_password.trim() || undefined,
        mail_from_address: correoForm.value.mail_from_address.trim() || undefined,
        mail_from_name: correoForm.value.mail_from_name.trim() || undefined,
      })
      mailTestResult.value = { ok: true, message: res.message }
      toast.success('Correo de prueba enviado correctamente')
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'No se pudo enviar el correo de prueba'
      mailTestResult.value = { ok: false, message: msg }
      toast.error(msg)
    } finally {
      testingCorreo.value = false
    }
  }

  const guardarPassword = async () => {
    if (passwordForm.value.password.length < 8) {
      toast.error('La nueva contraseña debe tener al menos 8 caracteres')
      return
    }
    if (passwordForm.value.password !== passwordForm.value.password_confirmation) {
      toast.error('La confirmación de contraseña no coincide')
      return
    }
    changingPassword.value = true
    try {
      const res = await configPanelApi.cambiarPassword(passwordForm.value)
      passwordForm.value = { password_actual: '', password: '', password_confirmation: '' }
      toast.success(res.message || 'Contraseña actualizada')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo actualizar la contraseña')
    } finally {
      changingPassword.value = false
    }
  }

  const fmtDateTime = (iso: string | null | undefined) => {
    if (!iso) return '—'
    try {
      return new Date(iso).toLocaleString('es-MX')
    } catch {
      return iso
    }
  }

  onMounted(inicializar)
</script>

<template>
  <div class="cfg-shell">
    <!-- Cargando -->
    <div v-if="checkingAuth" class="cfg-center-box">
      <div class="cfg-auth-card">
        <div class="cfg-loading">
          <RefreshCw :size="24" class="spin" />
          <span>Verificando acceso al módulo de configuraciones…</span>
        </div>
      </div>
    </div>

    <!-- Migración pendiente -->
    <div v-else-if="migracionPendiente" class="cfg-center-box">
      <div class="cfg-auth-card">
        <div class="cfg-brand">
          <div class="cfg-brand-icon amber"><ShieldAlert :size="24" /></div>
          <div>
            <h1>Módulo pendiente de migración</h1>
            <p>Ejecuta las migraciones de la base de datos en el backend para activar este panel.</p>
          </div>
        </div>
        <button class="btn-primary full" @click="inicializar">
          <RefreshCw :size="16" /> Reintentar
        </button>
      </div>
    </div>

    <!-- Paso 2 del acceso inicial de 1 solo uso: Crear usuario y contraseña definitivos -->
    <div v-else-if="setupToken && !currentAdmin" class="cfg-center-box">
      <form class="cfg-auth-card" @submit.prevent="handleCompletarRegistro">
        <div class="cfg-brand">
          <div class="cfg-brand-icon violet"><UserCheck :size="24" /></div>
          <div>
            <span class="eyebrow">Paso 2 de 2 · Configuración inicial</span>
            <h1>Crea tu usuario definitivo</h1>
            <p>
              Define el usuario y la contraseña permanentes para administrar Pagos y Correo.
              Al guardar, el acceso temporal de un solo uso quedará invalidado para siempre.
            </p>
          </div>
        </div>

        <div v-if="setupError" class="alert alert-error">
          <XCircle :size="16" />
          <span>{{ setupError }}</span>
        </div>

        <div class="field">
          <label for="setup-user">Nuevo usuario *</label>
          <input
            id="setup-user"
            v-model="setupForm.usuario"
            type="text"
            autocomplete="username"
            placeholder="Ej. admin.plataforma o tu@correo.com"
            required
          />
          <small>Mínimo 3 caracteres. Letras, números o . _ @ + -</small>
        </div>

        <div class="field">
          <label for="setup-name">Nombre (opcional)</label>
          <input
            id="setup-name"
            v-model="setupForm.nombre"
            type="text"
            placeholder="Ej. Administrador de Plataforma"
          />
        </div>

        <div class="field">
          <label for="setup-pass">Contraseña definitiva *</label>
          <div class="input-with-btn">
            <input
              id="setup-pass"
              v-model="setupForm.password"
              :type="showSetupPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Mínimo 8 caracteres"
              required
            />
            <button
              type="button"
              class="eye-btn"
              @click="showSetupPassword = !showSetupPassword"
            >
              <EyeOff v-if="showSetupPassword" :size="16" />
              <Eye v-else :size="16" />
            </button>
          </div>
        </div>

        <div class="field">
          <label for="setup-pass-confirm">Confirmar contraseña *</label>
          <input
            id="setup-pass-confirm"
            v-model="setupForm.password_confirmation"
            :type="showSetupPassword ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="Repite la contraseña"
            required
          />
        </div>

        <button class="btn-primary full" type="submit" :disabled="completingSetup">
          <ShieldCheck :size="16" />
          {{ completingSetup ? 'Creando usuario…' : 'Guardar usuario y entrar al panel' }}
        </button>
      </form>
    </div>

    <!-- Login independiente -->
    <div v-else-if="!currentAdmin" class="cfg-center-box">
      <form class="cfg-auth-card" @submit.prevent="handleLogin">
        <div class="cfg-brand">
          <div class="cfg-brand-icon blue"><Settings :size="24" /></div>
          <div>
            <span class="eyebrow">CoreReports · Acceso independiente</span>
            <h1>Configuraciones de Plataforma</h1>
            <p>Pasarela de pagos (Mercado Pago) y correo saliente de la plataforma.</p>
          </div>
        </div>

        <div v-if="requiereConfigInicial" class="alert alert-info">
          <KeyRound :size="18" />
          <div>
            <strong>Primera vez: acceso de un solo uso</strong>
            <p>
              Ingresa con el usuario temporal de configuración inicial. En el siguiente paso
              crearás tu usuario y contraseña definitivos y el acceso temporal dejará de funcionar.
            </p>
          </div>
        </div>

        <div v-if="loginError" class="alert alert-error">
          <XCircle :size="16" />
          <span>{{ loginError }}</span>
        </div>

        <div class="field">
          <label for="cfg-user">Usuario</label>
          <input
            id="cfg-user"
            v-model="loginForm.usuario"
            type="text"
            autocomplete="username"
            :placeholder="requiereConfigInicial ? 'Usuario de acceso inicial' : 'Tu usuario de configuración'"
            required
          />
        </div>

        <div class="field">
          <label for="cfg-pass">Contraseña</label>
          <div class="input-with-btn">
            <input
              id="cfg-pass"
              v-model="loginForm.password"
              :type="showLoginPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="••••••••••••"
              required
            />
            <button
              type="button"
              class="eye-btn"
              @click="showLoginPassword = !showLoginPassword"
            >
              <EyeOff v-if="showLoginPassword" :size="16" />
              <Eye v-else :size="16" />
            </button>
          </div>
        </div>

        <button class="btn-primary full" type="submit" :disabled="loggingIn">
          <Lock :size="16" />
          {{ loggingIn ? 'Validando…' : 'Iniciar sesión' }}
        </button>
      </form>
    </div>

    <!-- Panel autenticado -->
    <div v-else class="cfg-workspace">
      <header class="cfg-topbar">
        <div class="cfg-topbar-left">
          <div class="cfg-brand-icon blue"><Settings :size="22" /></div>
          <div>
            <span class="eyebrow">CoreReports · Módulo Independiente</span>
            <h1>Configuraciones de Plataforma</h1>
          </div>
        </div>

        <div class="cfg-topbar-right">
          <div class="admin-pill">
            <ShieldCheck :size="15" />
            <span>{{ currentAdmin.nombre || currentAdmin.usuario }}</span>
          </div>
          <button
            class="btn-secondary"
            type="button"
            :disabled="loadingConfig"
            @click="cargarConfiguracion"
          >
            <RefreshCw :size="15" :class="{ spin: loadingConfig }" />
            Recargar
          </button>
          <button class="btn-danger-outline" type="button" @click="handleLogout">
            <LogOut :size="15" />
            Salir
          </button>
        </div>
      </header>

      <nav class="cfg-tabs">
        <button
          type="button"
          class="cfg-tab"
          :class="{ active: activeTab === 'pagos' }"
          @click="activeTab = 'pagos'"
        >
          <CreditCard :size="18" />
          <span>Pagos (Mercado Pago)</span>
          <span class="badge" :class="mpOrigen.cls">{{ mpOrigen.text }}</span>
        </button>

        <button
          type="button"
          class="cfg-tab"
          :class="{ active: activeTab === 'correo' }"
          @click="activeTab = 'correo'"
        >
          <Mail :size="18" />
          <span>Correo de Plataforma (SMTP)</span>
          <span class="badge" :class="mailOrigen.cls">{{ mailOrigen.text }}</span>
        </button>

        <button
          type="button"
          class="cfg-tab"
          :class="{ active: activeTab === 'seguridad' }"
          @click="activeTab = 'seguridad'"
        >
          <KeyRound :size="18" />
          <span>Acceso y Seguridad</span>
        </button>
      </nav>

      <!-- TAB 1: PAGOS (MERCADO PAGO) -->
      <section v-show="activeTab === 'pagos'" class="cfg-card">
        <div class="card-head">
          <div>
            <h2>Pasarela de Pagos — Mercado Pago</h2>
            <p>
              Configura las credenciales de la cuenta de Mercado Pago con la que la plataforma
              cobra las licencias y procesa los webhooks de confirmación.
            </p>
          </div>
          <span class="badge" :class="mpOrigen.cls">{{ mpOrigen.text }}</span>
        </div>

        <form class="cfg-form" @submit.prevent="guardarPagos">
          <label class="switch-row">
            <input v-model="pagosForm.mercadopago_activo" type="checkbox" />
            <div>
              <strong>Usar credenciales de Mercado Pago configuradas aquí</strong>
              <small>
                Si está desactivado, la plataforma usará las variables de entorno (.env) como
                respaldo.
              </small>
            </div>
          </label>

          <div class="bricks-toggle-card" :class="{ active: pagosForm.use_checkout_bricks }">
            <div class="bricks-toggle-info">
              <div class="bricks-toggle-title">
                <strong>Motor de cobro: API Checkout Bricks vs API actual (Checkout Pro)</strong>
                <span
                  class="badge"
                  :class="pagosForm.use_checkout_bricks ? 'badge-green' : 'badge-blue'"
                >
                  {{
                    pagosForm.use_checkout_bricks
                      ? 'ON · API Checkout Bricks (embebido)'
                      : 'OFF · API actual (Checkout Pro)'
                  }}
                </span>
              </div>
              <small>
                <strong>ON (Checkout Bricks):</strong> el cliente paga con tarjeta, efectivo (OXXO)
                o cuenta Mercado Pago sin salir de cReport (Payment Brick + Status Screen Brick).
                <strong>OFF (API actual):</strong> mantiene el flujo clásico de Checkout Pro por
                redirección como respaldo. Requiere Public Key configurada cuando está en ON.
              </small>
            </div>
            <label class="pill-switch" :aria-label="'Activar API Checkout Bricks'">
              <input
                id="mp-use-bricks"
                v-model="pagosForm.use_checkout_bricks"
                type="checkbox"
              />
              <span class="pill-slider"></span>
              <span class="pill-state">{{ pagosForm.use_checkout_bricks ? 'ON' : 'OFF' }}</span>
            </label>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="mp-modo">Entorno / Modo</label>
              <select id="mp-modo" v-model="pagosForm.mercadopago_modo">
                <option value="produccion">Producción (cobros reales)</option>
                <option value="sandbox">Sandbox / Pruebas (credenciales TEST)</option>
              </select>
            </div>

            <div class="field">
              <label for="mp-public-key">Public Key</label>
              <input
                id="mp-public-key"
                v-model="pagosForm.mercadopago_public_key"
                type="text"
                placeholder="APP_USR-... o TEST-..."
              />
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <div class="label-row">
                <label for="mp-token">Access Token *</label>
                <span v-if="configMeta?.pagos.has_access_token" class="saved-tag">
                  Guardado: {{ configMeta.pagos.access_token_preview }}
                </span>
              </div>
              <div class="input-with-btn">
                <input
                  id="mp-token"
                  v-model="pagosForm.mercadopago_access_token"
                  :type="showMpToken ? 'text' : 'password'"
                  autocomplete="off"
                  :placeholder="
                    configMeta?.pagos.has_access_token
                      ? 'Déjalo vacío para conservar el token actual'
                      : 'APP_USR-... o TEST-...'
                  "
                />
                <button type="button" class="eye-btn" @click="showMpToken = !showMpToken">
                  <EyeOff v-if="showMpToken" :size="16" />
                  <Eye v-else :size="16" />
                </button>
              </div>
              <small>Se almacena cifrado en base de datos y nunca se muestra en texto plano.</small>
            </div>

            <div class="field">
              <div class="label-row">
                <label for="mp-secret">Webhook Secret (Firma HMAC)</label>
                <span v-if="configMeta?.pagos.has_webhook_secret" class="saved-tag">
                  Guardado: {{ configMeta.pagos.webhook_secret_preview }}
                </span>
              </div>
              <div class="input-with-btn">
                <input
                  id="mp-secret"
                  v-model="pagosForm.mercadopago_webhook_secret"
                  :type="showMpSecret ? 'text' : 'password'"
                  autocomplete="off"
                  :placeholder="
                    configMeta?.pagos.has_webhook_secret
                      ? 'Déjalo vacío para conservar el secreto actual'
                      : 'Clave secreta de Webhooks en Mercado Pago Developers'
                  "
                />
                <button type="button" class="eye-btn" @click="showMpSecret = !showMpSecret">
                  <EyeOff v-if="showMpSecret" :size="16" />
                  <Eye v-else :size="16" />
                </button>
              </div>
              <small>Valida la autenticidad de las notificaciones IPN/Webhooks recibidas.</small>
            </div>
          </div>

          <div v-if="configMeta?.pagos.webhook_url" class="webhook-box">
            <div>
              <strong>URL de Webhook para configurar en Mercado Pago Developers</strong>
              <code>{{ configMeta.pagos.webhook_url }}</code>
            </div>
            <button type="button" class="btn-secondary" @click="copiarWebhook">
              <Check v-if="copiedWebhook" :size="15" />
              <Copy v-else :size="15" />
              {{ copiedWebhook ? 'Copiada' : 'Copiar URL' }}
            </button>
          </div>

          <div v-if="mpTestResult" class="alert" :class="mpTestResult.ok ? 'alert-success' : 'alert-error'">
            <CheckCircle2 v-if="mpTestResult.ok" :size="18" />
            <XCircle v-else :size="18" />
            <div>
              <strong>{{ mpTestResult.message }}</strong>
              <p v-if="mpTestResult.cuenta">
                Cuenta conectada: <b>{{ mpTestResult.cuenta.nickname || '—' }}</b>
                (ID: {{ mpTestResult.cuenta.id }}, {{ mpTestResult.cuenta.email || 'sin correo' }},
                país: {{ mpTestResult.cuenta.site_id || '—' }}, entorno: {{ mpTestResult.cuenta.entorno }})
              </p>
            </div>
          </div>

          <div class="actions-bar">
            <button
              type="button"
              class="btn-secondary"
              :disabled="testingPagos"
              @click="probarPagos"
            >
              <Sparkles :size="16" />
              {{ testingPagos ? 'Validando con Mercado Pago…' : 'Probar conexión Mercado Pago' }}
            </button>

            <button type="submit" class="btn-primary" :disabled="savingPagos">
              <Save :size="16" />
              {{ savingPagos ? 'Guardando…' : 'Guardar configuración de Pagos' }}
            </button>
          </div>
        </form>
      </section>

      <!-- TAB 2: CORREO DE LA PLATAFORMA (SMTP) -->
      <section v-show="activeTab === 'correo'" class="cfg-card">
        <div class="card-head">
          <div>
            <h2>Correo Saliente de la Plataforma (SMTP)</h2>
            <p>
              Configura la cuenta desde donde se envían a los clientes los códigos de validación,
              notificaciones de pagos, alertas de licencias y correos de recuperación de contraseña.
            </p>
          </div>
          <span class="badge" :class="mailOrigen.cls">{{ mailOrigen.text }}</span>
        </div>

        <form class="cfg-form" @submit.prevent="guardarCorreo">
          <label class="switch-row">
            <input v-model="correoForm.mail_activo" type="checkbox" />
            <div>
              <strong>Activar servidor SMTP de plataforma desde este panel</strong>
              <small>
                Cuando está activo, reemplaza la configuración SMTP de .env para todos los envíos
                de la plataforma.
              </small>
            </div>
          </label>

          <div class="presets-bar">
            <span>Plantillas rápidas:</span>
            <button type="button" class="chip" @click="aplicarPresetSmtp('ionos-tls')">
              IONOS · 587 STARTTLS
            </button>
            <button type="button" class="chip" @click="aplicarPresetSmtp('ionos-ssl')">
              IONOS · 465 SSL
            </button>
            <button type="button" class="chip" @click="aplicarPresetSmtp('gmail')">
              Gmail · 587 STARTTLS
            </button>
            <button type="button" class="chip" @click="aplicarPresetSmtp('office365')">
              Microsoft 365 · 587 TLS
            </button>
          </div>

          <div class="grid-3">
            <div class="field span-2">
              <label for="mail-host">Servidor SMTP (Host) *</label>
              <input
                id="mail-host"
                v-model="correoForm.mail_host"
                type="text"
                placeholder="smtp.ionos.mx"
              />
            </div>

            <div class="field">
              <label for="mail-port">Puerto *</label>
              <input
                id="mail-port"
                v-model.number="correoForm.mail_port"
                type="number"
                min="1"
                max="65535"
              />
            </div>
          </div>

          <div class="grid-3">
            <div class="field">
              <label for="mail-enc">Cifrado</label>
              <select id="mail-enc" v-model="correoForm.mail_encryption">
                <option value="tls">STARTTLS (tls · puerto 587)</option>
                <option value="ssl">SSL/TLS (ssl · puerto 465)</option>
                <option value="none">Sin cifrado</option>
              </select>
            </div>

            <div class="field">
              <label for="mail-user">Usuario SMTP *</label>
              <input
                id="mail-user"
                v-model="correoForm.mail_username"
                type="text"
                placeholder="soporte@corion.mx"
              />
            </div>

            <div class="field">
              <div class="label-row">
                <label for="mail-pass">Contraseña SMTP *</label>
                <span v-if="configMeta?.correo.has_mail_password" class="saved-tag">Guardada</span>
              </div>
              <div class="input-with-btn">
                <input
                  id="mail-pass"
                  v-model="correoForm.mail_password"
                  :type="showMailPassword ? 'text' : 'password'"
                  autocomplete="off"
                  :placeholder="
                    configMeta?.correo.has_mail_password
                      ? 'Vacío para conservar la actual'
                      : 'Contraseña del buzón'
                  "
                />
                <button
                  type="button"
                  class="eye-btn"
                  @click="showMailPassword = !showMailPassword"
                >
                  <EyeOff v-if="showMailPassword" :size="16" />
                  <Eye v-else :size="16" />
                </button>
              </div>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="mail-from-addr">Correo remitente (From) *</label>
              <input
                id="mail-from-addr"
                v-model="correoForm.mail_from_address"
                type="email"
                placeholder="soporte@corion.mx"
              />
            </div>

            <div class="field">
              <label for="mail-from-name">Nombre remitente</label>
              <input
                id="mail-from-name"
                v-model="correoForm.mail_from_name"
                type="text"
                placeholder="CoreReports"
              />
            </div>
          </div>

          <hr class="divider" />

          <div class="subsection-head">
            <h3>Reglas de correos de la plataforma</h3>
            <p>Controla qué correos envía la plataforma y cómo funciona la validación de cuenta.</p>
          </div>

          <label class="switch-row">
            <input v-model="correoForm.correo_verificacion_obligatoria" type="checkbox" />
            <div>
              <strong>Exigir verificación de correo al registrarse</strong>
              <small>
                Los usuarios nuevos deberán ingresar el código de validación enviado por correo
                antes de acceder al panel.
              </small>
            </div>
          </label>

          <div class="checkbox-grid">
            <label
              v-for="tipo in tiposCorreoOpciones"
              :key="tipo.id"
              class="check-card"
              :class="{ checked: correoForm.correo_tipos_habilitados.includes(tipo.id) }"
            >
              <input
                type="checkbox"
                :checked="correoForm.correo_tipos_habilitados.includes(tipo.id)"
                @change="toggleTipoCorreo(tipo.id)"
              />
              <div>
                <strong>{{ tipo.label }}</strong>
                <small>{{ tipo.desc }}</small>
              </div>
            </label>
          </div>

          <div class="grid-3">
            <div class="field">
              <label for="code-exp">Expiración del código (minutos)</label>
              <input
                id="code-exp"
                v-model.number="correoForm.correo_codigo_expiracion_minutos"
                type="number"
                min="5"
                max="1440"
              />
            </div>

            <div class="field">
              <label for="code-resend">Espera para reenvío (segundos)</label>
              <input
                id="code-resend"
                v-model.number="correoForm.correo_reenvio_segundos"
                type="number"
                min="10"
                max="600"
              />
            </div>

            <div class="field">
              <label for="code-attempts">Intentos máximos del código</label>
              <input
                id="code-attempts"
                v-model.number="correoForm.correo_max_intentos_codigo"
                type="number"
                min="1"
                max="20"
              />
            </div>
          </div>

          <div class="test-mail-box">
            <div class="field flex-1">
              <label for="test-email">Enviar correo de prueba</label>
              <input
                id="test-email"
                v-model="testEmailDestino"
                type="email"
                placeholder="correo-destino@ejemplo.com"
              />
            </div>
            <button
              type="button"
              class="btn-secondary"
              :disabled="testingCorreo"
              @click="probarCorreo"
            >
              <Send :size="16" />
              {{ testingCorreo ? 'Enviando prueba…' : 'Probar envío SMTP' }}
            </button>
          </div>

          <div
            v-if="mailTestResult"
            class="alert"
            :class="mailTestResult.ok ? 'alert-success' : 'alert-error'"
          >
            <CheckCircle2 v-if="mailTestResult.ok" :size="18" />
            <XCircle v-else :size="18" />
            <span>{{ mailTestResult.message }}</span>
          </div>

          <div class="actions-bar end">
            <button type="submit" class="btn-primary" :disabled="savingCorreo">
              <Save :size="16" />
              {{ savingCorreo ? 'Guardando…' : 'Guardar configuración de Correo' }}
            </button>
          </div>
        </form>
      </section>

      <!-- TAB 3: CUENTA Y SEGURIDAD -->
      <section v-show="activeTab === 'seguridad'" class="cfg-card">
        <div class="card-head">
          <div>
            <h2>Acceso del Panel de Configuraciones</h2>
            <p>
              Esta cuenta es exclusiva e independiente del sistema de empresas y del SuperAdmin.
            </p>
          </div>
        </div>

        <div class="account-summary">
          <div>
            <span>Usuario</span>
            <strong>{{ currentAdmin.usuario }}</strong>
          </div>
          <div>
            <span>Nombre</span>
            <strong>{{ currentAdmin.nombre || '—' }}</strong>
          </div>
          <div>
            <span>Último acceso</span>
            <strong>{{ fmtDateTime(currentAdmin.ultimo_acceso) }}</strong>
          </div>
          <div>
            <span>Creado</span>
            <strong>{{ fmtDateTime(currentAdmin.created_at) }}</strong>
          </div>
        </div>

        <form class="cfg-form narrow" @submit.prevent="guardarPassword">
          <h3>Cambiar contraseña</h3>

          <div class="field">
            <label for="cur-pass">Contraseña actual</label>
            <input
              id="cur-pass"
              v-model="passwordForm.password_actual"
              type="password"
              autocomplete="current-password"
              required
            />
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="new-pass">Nueva contraseña</label>
              <input
                id="new-pass"
                v-model="passwordForm.password"
                type="password"
                autocomplete="new-password"
                placeholder="Mínimo 8 caracteres"
                required
              />
            </div>

            <div class="field">
              <label for="new-pass-confirm">Confirmar nueva contraseña</label>
              <input
                id="new-pass-confirm"
                v-model="passwordForm.password_confirmation"
                type="password"
                autocomplete="new-password"
                required
              />
            </div>
          </div>

          <div class="actions-bar end">
            <button type="submit" class="btn-primary" :disabled="changingPassword">
              <KeyRound :size="16" />
              {{ changingPassword ? 'Actualizando…' : 'Actualizar contraseña' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
  .cfg-shell {
    min-height: 100dvh;
    background: linear-gradient(160deg, #f8fafc 0%, #eef2ff 100%);
    color: #0f172a;
    padding: 1.5rem;
  }

  .cfg-center-box {
    min-height: calc(100dvh - 3rem);
    display: grid;
    place-items: center;
  }

  .cfg-auth-card {
    width: 100%;
    max-width: 480px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 18px;
    padding: 2rem;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .cfg-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    padding: 1.5rem 0;
    color: #475569;
    font-weight: 500;
  }

  .cfg-brand {
    display: flex;
    gap: 0.9rem;
    align-items: flex-start;
  }

  .cfg-brand h1 {
    margin: 0.15rem 0 0.3rem;
    font-size: 1.35rem;
    color: #0f172a;
  }

  .cfg-brand p {
    margin: 0;
    color: #64748b;
    font-size: 0.88rem;
    line-height: 1.45;
  }

  .cfg-brand-icon {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .cfg-brand-icon.blue {
    background: #dbeafe;
    color: #1d4ed8;
  }
  .cfg-brand-icon.violet {
    background: #ede9fe;
    color: #6d28d9;
  }
  .cfg-brand-icon.amber {
    background: #fef3c7;
    color: #b45309;
  }

  .eyebrow {
    display: block;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #2563eb;
  }

  .cfg-workspace {
    max-width: 1120px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .cfg-topbar {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 1.15rem 1.4rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04);
  }

  .cfg-topbar-left {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .cfg-topbar-left h1 {
    margin: 0.1rem 0 0;
    font-size: 1.3rem;
    color: #0f172a;
  }

  .cfg-topbar-right {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .admin-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.75rem;
    border-radius: 999px;
    background: #f1f5f9;
    color: #334155;
    font-size: 0.82rem;
    font-weight: 600;
  }

  .cfg-tabs {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .cfg-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.75rem 1.1rem;
    border-radius: 12px;
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #334155;
    font: inherit;
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
    transition: all 0.15s;
  }

  .cfg-tab:hover {
    border-color: #93c5fd;
    color: #1d4ed8;
  }

  .cfg-tab.active {
    background: #1e3a8a;
    border-color: #1e3a8a;
    color: #ffffff;
    box-shadow: 0 8px 20px rgba(30, 58, 138, 0.2);
  }

  .cfg-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 1.5rem;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.04);
  }

  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding-bottom: 1.15rem;
    margin-bottom: 1.25rem;
    border-bottom: 1px solid #f1f5f9;
    flex-wrap: wrap;
  }

  .card-head h2 {
    margin: 0 0 0.25rem;
    font-size: 1.15rem;
    color: #0f172a;
  }

  .card-head p {
    margin: 0;
    color: #64748b;
    font-size: 0.88rem;
  }

  .cfg-form {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .cfg-form.narrow {
    max-width: 640px;
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }

  .span-2 {
    grid-column: span 2;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .field label {
    font-size: 0.82rem;
    font-weight: 600;
    color: #334155;
  }

  .field input,
  .field select {
    padding: 0.62rem 0.78rem;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    background: #ffffff;
    color: #0f172a;
    font: inherit;
    font-size: 0.92rem;
    width: 100%;
    box-sizing: border-box;
  }

  .field input:focus,
  .field select:focus {
    outline: none;
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
  }

  .field small {
    color: #64748b;
    font-size: 0.76rem;
  }

  .label-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .saved-tag {
    font-size: 0.72rem;
    font-weight: 600;
    color: #15803d;
    background: #dcfce7;
    padding: 0.12rem 0.5rem;
    border-radius: 999px;
  }

  .input-with-btn {
    position: relative;
    display: flex;
    align-items: center;
  }

  .input-with-btn input {
    padding-right: 2.5rem;
  }

  .eye-btn {
    position: absolute;
    right: 0.45rem;
    background: transparent;
    border: none;
    color: #64748b;
    cursor: pointer;
    padding: 0.35rem;
    display: grid;
    place-items: center;
  }

  .eye-btn:hover {
    color: #0f172a;
  }

  .switch-row {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    cursor: pointer;
  }

  .switch-row input {
    width: 18px;
    height: 18px;
    margin-top: 2px;
    accent-color: #2563eb;
    flex-shrink: 0;
  }

  .switch-row strong {
    display: block;
    font-size: 0.9rem;
    color: #0f172a;
  }

  .switch-row small {
    display: block;
    color: #64748b;
    font-size: 0.78rem;
    margin-top: 0.15rem;
  }

  .bricks-toggle-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.1rem;
    border-radius: 12px;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    transition: all 0.2s;
    flex-wrap: wrap;
  }

  .bricks-toggle-card.active {
    border-color: #86efac;
    background: #f0fdf4;
  }

  .bricks-toggle-info {
    flex: 1;
    min-width: 250px;
  }

  .bricks-toggle-title {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
    margin-bottom: 0.25rem;
  }

  .bricks-toggle-title strong {
    font-size: 0.92rem;
    color: #0f172a;
  }

  .bricks-toggle-info small {
    display: block;
    color: #475569;
    font-size: 0.79rem;
    line-height: 1.45;
  }

  .pill-switch {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    cursor: pointer;
    user-select: none;
    flex-shrink: 0;
  }

  .pill-switch input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
  }

  .pill-slider {
    position: relative;
    width: 48px;
    height: 26px;
    border-radius: 999px;
    background: #94a3b8;
    transition: background 0.2s;
  }

  .pill-slider::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 2px 4px rgba(15, 23, 42, 0.2);
    transition: transform 0.2s;
  }

  .pill-switch input:checked + .pill-slider {
    background: #16a34a;
  }

  .pill-switch input:checked + .pill-slider::after {
    transform: translateX(22px);
  }

  .pill-state {
    font-size: 0.78rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: #334155;
    min-width: 28px;
  }

  .presets-bar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.8rem;
    color: #64748b;
  }

  .chip {
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    color: #334155;
    border-radius: 999px;
    padding: 0.3rem 0.7rem;
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }

  .chip:hover {
    border-color: #2563eb;
    color: #1d4ed8;
    background: #eff6ff;
  }

  .webhook-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.85rem 1rem;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px dashed #94a3b8;
    flex-wrap: wrap;
  }

  .webhook-box strong {
    display: block;
    font-size: 0.8rem;
    color: #475569;
    margin-bottom: 0.25rem;
  }

  .webhook-box code {
    font-size: 0.84rem;
    color: #1e3a8a;
    word-break: break-all;
  }

  .divider {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 0.25rem 0;
  }

  .subsection-head h3 {
    margin: 0 0 0.2rem;
    font-size: 1rem;
    color: #0f172a;
  }

  .subsection-head p {
    margin: 0;
    font-size: 0.83rem;
    color: #64748b;
  }

  .checkbox-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.7rem;
  }

  .check-card {
    display: flex;
    gap: 0.65rem;
    align-items: flex-start;
    padding: 0.75rem 0.9rem;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    cursor: pointer;
  }

  .check-card.checked {
    border-color: #93c5fd;
    background: #eff6ff;
  }

  .check-card input {
    margin-top: 2px;
    accent-color: #2563eb;
  }

  .check-card strong {
    display: block;
    font-size: 0.84rem;
    color: #0f172a;
  }

  .check-card small {
    display: block;
    font-size: 0.75rem;
    color: #64748b;
  }

  .test-mail-box {
    display: flex;
    gap: 0.75rem;
    align-items: flex-end;
    padding: 0.95rem 1rem;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    flex-wrap: wrap;
  }

  .flex-1 {
    flex: 1;
    min-width: 240px;
  }

  .alert {
    display: flex;
    gap: 0.65rem;
    align-items: flex-start;
    padding: 0.85rem 1rem;
    border-radius: 12px;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .alert p {
    margin: 0.25rem 0 0;
  }

  .alert-info {
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    color: #1e40af;
  }

  .alert-success {
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    color: #166534;
  }

  .alert-error {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .badge-green {
    background: #dcfce7;
    color: #15803d;
  }
  .badge-blue {
    background: #dbeafe;
    color: #1d4ed8;
  }
  .badge-warn {
    background: #fef3c7;
    color: #b45309;
  }

  .actions-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 0.5rem;
  }

  .actions-bar.end {
    justify-content: flex-end;
  }

  .btn-primary,
  .btn-secondary,
  .btn-danger-outline {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    padding: 0.65rem 1.05rem;
    border-radius: 10px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }

  .btn-primary {
    background: #1d4ed8;
    border: 1px solid #1d4ed8;
    color: #ffffff;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1e40af;
  }

  .btn-secondary {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    color: #334155;
  }

  .btn-secondary:hover:not(:disabled) {
    border-color: #94a3b8;
    background: #f8fafc;
  }

  .btn-danger-outline {
    background: #ffffff;
    border: 1px solid #fecaca;
    color: #b91c1c;
  }

  .btn-danger-outline:hover {
    background: #fef2f2;
  }

  .btn-primary:disabled,
  .btn-secondary:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .full {
    width: 100%;
  }

  .account-summary {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.85rem;
    margin-bottom: 1.5rem;
  }

  .account-summary > div {
    padding: 0.85rem 1rem;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
  }

  .account-summary span {
    display: block;
    font-size: 0.74rem;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .account-summary strong {
    display: block;
    margin-top: 0.25rem;
    font-size: 0.92rem;
    color: #0f172a;
    word-break: break-word;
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

  @media (max-width: 768px) {
    .cfg-shell {
      padding: 0.85rem;
    }
    .grid-2,
    .grid-3,
    .checkbox-grid {
      grid-template-columns: 1fr;
    }
    .span-2 {
      grid-column: auto;
    }
  }
</style>

