<script setup lang="ts">
  import { ref, computed, watch, onMounted } from 'vue'
  import { useRouter } from 'vue-router'
  import { useAuthStore } from '../../stores/authStore'
  import { storeToRefs } from 'pinia'
  import QRCode from 'qrcode'
  import client from '../../api/client'
  import { getAllPages } from '../../api/paginate'
  import SelectorPasarela from '../../components/shared/SelectorPasarela.vue'
  import CheckoutBricksModal, {
    type BricksPlanSelection,
  } from '../../components/licencias/CheckoutBricksModal.vue'
  import { usePasarelas } from '../../composables/usePasarelas'
  import { useToast } from 'vue-toastification'
  import {
    Building2,
    User,
    Mail,
    UploadCloud,
    Users,
    Save,
    CreditCard,
    Eye,
    EyeOff,
    Share2,
    Copy,
    Check,
    ExternalLink,
    Send,
    ShieldAlert,
    ArrowRight,
    QrCode,
    Download,
  } from 'lucide-vue-next'

  const router = useRouter()
  const authStore = useAuthStore()
  const { currentUser } = storeToRefs(authStore)
  const toast = useToast()

  const planLabel = (code: string) =>
    (({ trial: 'Gratis', mensual: 'Mensual', anual: 'Anual' }) as any)[code] || code || '—'
  const tierLabel = (limit: number, rawTipo?: string) => {
    if (rawTipo === 'trial' || (limit > 0 && limit <= 2)) return 'Libre'
    if (limit <= 5) return '5 Usuarios'
    if (limit <= 10) return '10 Usuarios'
    if (limit <= 30) return '30 Usuarios'
    return 'Enterprise'
  }
  const fmtDate = (d: string) => (d ? String(d).slice(0, 10) : '—')

  // 2. Company data loaded from the API (camelCase view model)
  const company = ref<any>(null)
  const savingCompany = ref(false)

  const mapCompany = (raw: any) => {
    if (!raw) return null
    const rawTipo = String(raw.tipoLicencia ?? raw.tipo_licencia ?? 'trial')
    const rawLimite = Number(raw.limiteUsuarios ?? raw.limite_usuarios ?? 0)
    const limite = rawTipo === 'trial' ? 2 : rawLimite || 2
    return {
      idDependencia: raw.idDependencia ?? raw.id,
      nombre: raw.nombre || '',
      rfc: raw.rfc || '',
      correoContacto: raw.correoContacto || raw.correo_contacto || '',
      correoReportes: raw.correoReportes || raw.correo_reportes || '',
      telefono: raw.telefono || '',
      rawTipoLicencia: rawTipo,
      tipoLicencia: planLabel(rawTipo),
      fechaExpiracionLicencia: fmtDate(raw.fechaExpiracionLicencia ?? raw.fecha_expiracion),
      limiteUsuarios: limite,
      nivelUsuarios: tierLabel(limite, rawTipo),
      categoriasServicio: Array.isArray(raw.categoriasServicio ?? raw.categorias_servicio)
        ? (raw.categoriasServicio ?? raw.categorias_servicio).filter((c: unknown) => typeof c === 'string')
        : [],
      logo: raw.logo || '',
      slug: raw.slug || (raw.nombre ? raw.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : ''),
    }
  }

  const copiedPublicLink = ref(false)
  const qrPreviewDataUrl = ref('')
  const publicLink = computed(() => {
    if (!company.value?.slug) return ''
    const origin = window.location.origin
    return `${origin}/solicitar/${company.value.slug}`
  })

  watch(
    publicLink,
    async link => {
      if (!link) {
        qrPreviewDataUrl.value = ''
        return
      }
      try {
        qrPreviewDataUrl.value = await QRCode.toDataURL(link, {
          width: 240,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
      } catch {
        qrPreviewDataUrl.value = ''
      }
    },
    { immediate: true }
  )

  const triggerDownload = (href: string, filename: string) => {
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const downloadPublicQrPng = async () => {
    if (!publicLink.value) return
    try {
      const qrDataUrl = await QRCode.toDataURL(publicLink.value, {
        width: 760,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('QR load error'))
        img.src = qrDataUrl
      })

      const canvas = document.createElement('canvas')
      canvas.width = 880
      canvas.height = 1040
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 4
      ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)

      const nombreEmpresa = (company.value?.nombre || 'Portal de Clientes').trim()
      ctx.fillStyle = '#0f172a'
      ctx.font = 'bold 30px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(nombreEmpresa.slice(0, 42), canvas.width / 2, 84)

      ctx.drawImage(img, 60, 120, 760, 760)

      ctx.fillStyle = '#334155'
      ctx.font = 'bold 24px Arial, sans-serif'
      ctx.fillText('Escanea para reportar una falla o solicitar servicio', canvas.width / 2, 940)
      ctx.fillStyle = '#64748b'
      ctx.font = '18px Arial, sans-serif'
      ctx.fillText(publicLink.value, canvas.width / 2, 982)

      triggerDownload(
        canvas.toDataURL('image/png'),
        `qr-clientes-${company.value?.slug || 'portal'}.png`
      )
      toast.success('Código QR (PNG) descargado')
    } catch {
      toast.error('No se pudo generar el código QR')
    }
  }

  const downloadPublicQrSvg = async () => {
    if (!publicLink.value) return
    try {
      const svg = await QRCode.toString(publicLink.value, {
        type: 'svg',
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      triggerDownload(url, `qr-clientes-${company.value?.slug || 'portal'}.svg`)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success('Código QR (SVG) descargado')
    } catch {
      toast.error('No se pudo generar el QR en SVG')
    }
  }

  const copyPublicLink = async () => {
    if (!publicLink.value) return
    try {
      await navigator.clipboard.writeText(publicLink.value)
      copiedPublicLink.value = true
      toast.success('¡Enlace de clientes copiado al portapapeles!')
      setTimeout(() => {
        copiedPublicLink.value = false
      }, 3000)
    } catch {
      toast.error('No se pudo copiar el enlace')
    }
  }

  const loadCompany = async () => {
    try {
      // El endpoint /empresa resuelve la dependencia del usuario en sesión
      const res = await client.get('/empresa').then(r => r.data)
      company.value = mapCompany(res.data || res)
    } catch (err) {
      console.warn('Error al cargar /empresa, usando datos de la sesión como respaldo:', err)
      const sessionDep = (currentUser.value as any)?.dependencia
      if (sessionDep) {
        company.value = mapCompany(sessionDep)
      } else {
        company.value = null
      }
    }
  }

  const saveCompany = async () => {
    if (!company.value) return
    savingCompany.value = true
    try {
      const payload: Record<string, any> = {
        correoContacto: company.value.correoContacto || '',
        correoReportes: company.value.correoReportes || '',
        telefono: company.value.telefono || '',
      }
      if (company.value.nombre) {
        payload.nombre = company.value.nombre
      }
      if (company.value.rfc) {
        payload.rfc = company.value.rfc
      }

      const res = await client.put('/empresa', payload).then(r => r.data)
      const data = res.data || res
      company.value = mapCompany(data)
      toast.success('Datos de la empresa actualizados')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudieron guardar los datos')
    } finally {
      savingCompany.value = false
    }
  }

  // 2.b Logotipo de la empresa (multipart hacia /empresa/logo)
  const logoInput = ref<HTMLInputElement | null>(null)
  const uploadingLogo = ref(false)
  const isDraggingLogo = ref(false)
  const MAX_LOGO_BYTES = 4 * 1024 * 1024

  const pickLogo = () => logoInput.value?.click()

  const uploadLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('El archivo debe ser una imagen (PNG, JPG o WEBP)')
      return
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error('La imagen no debe superar los 4 MB')
      return
    }

    uploadingLogo.value = true
    try {
      const formData = new FormData()
      formData.append('logo', file)

      const res = await client
        .post('/empresa/logo', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then(r => r.data)

      const data = res.data || res
      if (company.value) company.value.logo = data.logo || company.value.logo
      toast.success('Logotipo actualizado')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo subir el logotipo')
    } finally {
      uploadingLogo.value = false
    }
  }

  const onLogoSelected = (event: Event) => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (file) uploadLogo(file)
    input.value = ''
  }

  const onLogoDropped = (event: DragEvent) => {
    isDraggingLogo.value = false
    const file = event.dataTransfer?.files?.[0]
    if (file) uploadLogo(file)
  }

  // 3. Team members: real users of this dependencia
  const localUsers = ref<any[]>([])

  const mapUser = (u: any) => {
    const depId = u.dependencia_id || (currentUser.value as any)?.dependencia_id || 1
    return {
      idUsuario: u.id,
      idDependencia: u.dependencia_id,
      numeroEmpleado: u.numero_empleado || `${depId}${String(u.id).padStart(3, '0')}`,
      rol: Number(u.rol),
      categoriaEspecialidad: u.categoria_especialidad || u.categoriaEspecialidad || '',
      nombre: u.nombre || '',
      apellidos: u.apellidos || '',
      correo: u.email || '',
      estado: u.estado ? 1 : 0,
      fechaCreacion: u.created_at,
      ultimoAcceso: u.ultimo_acceso,
    }
  }

  const loadUsers = async () => {
    try {
      const res = await getAllPages('/usuarios')
      const list = res.data || res || []
      localUsers.value = Array.isArray(list) ? list.map(mapUser) : []
    } catch {
      localUsers.value = []
    }
  }

  const teamMembers = computed(() => localUsers.value)

  // Cuenta solo los técnicos/usuarios operativos activos (el administrador no cuenta en el límite).
  const usedSeats = computed(() => {
    return localUsers.value.filter(u => u.estado === 1 && u.rol !== 1 && u.rol !== 2).length
  })

  const seatsPercentage = computed(() => {
    if (!company.value || !company.value.limiteUsuarios) return 0
    return (usedSeats.value / company.value.limiteUsuarios) * 100
  })

  const isOverSeatLimit = computed(() => {
    if (!company.value || !company.value.limiteUsuarios) return false
    return usedSeats.value > Number(company.value.limiteUsuarios)
  })

  const isAtSeatLimit = computed(() => {
    if (!company.value || !company.value.limiteUsuarios) return true
    return usedSeats.value >= Number(company.value.limiteUsuarios)
  })

  const excessSeats = computed(() => {
    if (!company.value || !company.value.limiteUsuarios) return 0
    return Math.max(0, usedSeats.value - Number(company.value.limiteUsuarios))
  })

  // Current user details to populate the admin field
  const adminName = computed(() => {
    const name = currentUser.value
      ? `${(currentUser.value as any)?.nombre ?? ''} ${(currentUser.value as any)?.apellidos ?? ''}`.trim()
      : ''
    return name || 'N/A'
  })

  const adminRoleLabel = computed(() => {
    return getRoleText(Number(currentUser.value?.rol ?? 3))
  })

  // Helper to get role text
  const getRoleText = (rol: number) => {
    switch (Number(rol)) {
      case 1:
        return 'Coordinador (Admin)'
      case 2:
        return 'Supervisor'
      case 5:
        return 'Auxiliar (Ayudante)'
      case 6:
        return 'Ingeniero de Soporte'
      case 3:
      default:
        return 'Técnico'
    }
  }

  // Previsualización del siguiente código de Usuario automático: {id_cliente}{consecutivo 3 dígitos} (ej. 11001, 11002...)
  const getNextUserCode = () => {
    const depId =
      company.value?.idDependencia ??
      (currentUser.value as any)?.dependencia_id ??
      (currentUser.value as any)?.idDependencia ??
      1
    const prefix = String(depId)
    const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d{3,})$`)
    let maxNum = 0
    for (const u of localUsers.value) {
      const code = String(u.numeroEmpleado || u.numero_empleado || '').trim()
      const match = code.match(pattern)
      if (match && match[1]) {
        const n = parseInt(match[1], 10)
        if (!isNaN(n) && n > maxNum) maxNum = n
      }
    }
    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`
  }

  // User Modal State
  const isUserModalOpen = ref(false)
  const isEditing = ref(false)
  const editingOriginalRol = ref<number>(3)
  const showPassword = ref(false)
  const userForm = ref({
    idUsuario: 0,
    nombre: '',
    apellidos: '',
    correo: '',
    numeroEmpleado: '',
    rol: 3,
    categoriaEspecialidad: '',
    password: '',
  })

  const isOperativeFormRole = computed(
    () => [2, 3, 5, 6].includes(Number(userForm.value.rol))
  )

  const companyCategoriesForUserModal = computed(() => {
    const base: string[] = Array.isArray(company.value?.categoriasServicio)
      ? [...company.value.categoriasServicio]
      : []
    const actual = (userForm.value.categoriaEspecialidad || '').trim()
    if (actual && !base.includes(actual)) {
      base.unshift(actual)
    }
    return base
  })

  // Verificación de 2 pasos para transferir el rol de Coordinador (Admin)
  const isTransferModalOpen = ref(false)
  const transferStep = ref<1 | 2>(1)
  const transferAck = ref(false)
  const transferKeyword = ref('')
  const transferAdminPassword = ref('')
  const showTransferPassword = ref(false)
  const transferringAdmin = ref(false)
  const transferError = ref('')

  const currentCoordinatorUser = computed(
    () => localUsers.value.find(u => Number(u.rol) === 1) || null
  )

  const currentCoordinatorName = computed(() => {
    const coord = currentCoordinatorUser.value
    if (coord) return `${coord.nombre} ${coord.apellidos}`.trim()
    return adminName.value
  })

  const isEditingCurrentCoordinator = computed(
    () => isEditing.value && editingOriginalRol.value === 1
  )

  const requiresAdminTransferVerification = computed(() => {
    if (Number(userForm.value.rol) !== 1) return false
    if (isEditing.value) {
      return editingOriginalRol.value !== 1
    }
    return Boolean(currentCoordinatorUser.value)
  })

  const openModalForAdd = () => {
    if (isAtSeatLimit.value) {
      toast.error(
        `Has alcanzado el límite de técnicos de tu Plan ${company.value?.nivelUsuarios || ''} (${company.value?.limiteUsuarios ?? 0} máx). Mejora tu plan para añadir más usuarios.`
      )
      return
    }
    userForm.value = {
      idUsuario: 0,
      nombre: '',
      apellidos: '',
      correo: '',
      numeroEmpleado: getNextUserCode(),
      rol: 3,
      categoriaEspecialidad: '',
      password: '',
    }
    editingOriginalRol.value = 3
    isEditing.value = false
    showPassword.value = false
    isUserModalOpen.value = true
  }

  const openModalForEdit = (user: any) => {
    const rawRol = Number(user.rol)
    const normalizedRol = [1, 2, 3, 5, 6].includes(rawRol) ? rawRol : 3
    userForm.value = {
      idUsuario: user.idUsuario,
      nombre: user.nombre,
      apellidos: user.apellidos,
      correo: user.correo,
      numeroEmpleado: user.numeroEmpleado,
      rol: normalizedRol,
      categoriaEspecialidad: user.categoriaEspecialidad || '',
      password: '', // Don't populate password
    }
    editingOriginalRol.value = normalizedRol
    isEditing.value = true
    showPassword.value = false
    isUserModalOpen.value = true
  }

  const abrirVerificacionTransferencia = () => {
    transferStep.value = 1
    transferAck.value = false
    transferKeyword.value = ''
    transferAdminPassword.value = ''
    showTransferPassword.value = false
    transferError.value = ''
    isTransferModalOpen.value = true
  }

  const cerrarVerificacionTransferencia = () => {
    isTransferModalOpen.value = false
    transferAdminPassword.value = ''
    transferKeyword.value = ''
    transferError.value = ''
  }

  const executeSaveUser = async (transferAuth?: {
    confirmar_cambio_admin: boolean
    password_admin: string
  }) => {
    const nuevaPassword = (userForm.value.password || '').trim()
    let respData: any = null

    const categoriaPayload = isOperativeFormRole.value
      ? (userForm.value.categoriaEspecialidad || '').trim() || null
      : null

    if (isEditing.value) {
      const payload: Record<string, any> = {
        nombre: userForm.value.nombre,
        apellidos: userForm.value.apellidos,
        email: userForm.value.correo,
        rol: userForm.value.rol,
        categoria_especialidad: categoriaPayload,
      }
      if (nuevaPassword) {
        payload.password = nuevaPassword
      }
      if (transferAuth) {
        payload.confirmar_cambio_admin = transferAuth.confirmar_cambio_admin
        payload.password_admin = transferAuth.password_admin
      }
      const res = await client.put(`/usuarios/${userForm.value.idUsuario}`, payload)
      respData = res.data
    } else {
      const payload: Record<string, any> = {
        nombre: userForm.value.nombre,
        apellidos: userForm.value.apellidos,
        email: userForm.value.correo,
        password: userForm.value.password,
        rol: userForm.value.rol,
        categoria_especialidad: categoriaPayload,
      }
      if (transferAuth) {
        payload.confirmar_cambio_admin = transferAuth.confirmar_cambio_admin
        payload.password_admin = transferAuth.password_admin
      }
      const res = await client.post('/usuarios', payload)
      respData = res.data
    }

    isTransferModalOpen.value = false
    isUserModalOpen.value = false

    if (respData?.transferencia_admin) {
      toast.success(
        `${userForm.value.nombre} ${userForm.value.apellidos} es ahora Coordinador (Admin). El coordinador anterior pasó automáticamente a Técnico.`
      )
      await authStore.fetchMe()
      if (respData?.sesion_cambio_a_tecnico || authStore.currentUser?.rol === 3) {
        router.push({ name: 'dashboard' })
        return
      }
    } else {
      const codigoAsignado = respData?.numero_empleado
      toast.success(
        isEditing.value
          ? 'Usuario actualizado'
          : codigoAsignado
            ? `Usuario creado · Usuario de acceso: ${codigoAsignado}`
            : 'Usuario creado correctamente'
      )
    }

    await loadUsers()
  }

  const saveUser = async () => {
    if (!userForm.value.nombre || !userForm.value.apellidos || !userForm.value.correo) {
      toast.warning('Completa nombre, apellidos y correo')
      return
    }
    if (isEditing.value) {
      const nuevaPassword = (userForm.value.password || '').trim()
      if (nuevaPassword && nuevaPassword.length < 6) {
        toast.warning('La contraseña debe tener al menos 6 caracteres')
        return
      }
    } else if (!userForm.value.password || userForm.value.password.length < 6) {
      toast.warning('La contraseña debe tener al menos 6 caracteres')
      return
    }

    // Cambio de Técnico -> Coordinador (Admin): exigir procedimiento de verificación de 2 pasos
    if (requiresAdminTransferVerification.value) {
      abrirVerificacionTransferencia()
      return
    }

    try {
      await executeSaveUser()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar el usuario')
    }
  }

  const confirmarTransferenciaPaso2 = async () => {
    transferError.value = ''
    if (transferKeyword.value.trim().toUpperCase() !== 'TRANSFERIR') {
      transferError.value = 'Escribe exactamente la palabra TRANSFERIR para confirmar.'
      return
    }
    if (!transferAdminPassword.value) {
      transferError.value = 'Ingresa tu contraseña actual de Coordinador.'
      return
    }

    transferringAdmin.value = true
    try {
      await executeSaveUser({
        confirmar_cambio_admin: true,
        password_admin: transferAdminPassword.value,
      })
    } catch (e: any) {
      transferError.value =
        e?.response?.data?.message || 'No se pudo completar la transferencia del rol.'
    } finally {
      transferringAdmin.value = false
    }
  }

  const removeUser = async (idUsuario: number) => {
    if (
      !confirm(
        '¿Archivar este usuario? Ya no aparecerá en Mi Perfil ni podrá ser asignado, su cupo de técnico quedará libre y sus reportes históricos conservarán su nombre.'
      )
    )
      return
    try {
      const res = await client.delete(`/usuarios/${idUsuario}`)
      toast.success(
        res.data?.message ||
          'Usuario archivado. Su cupo quedó libre y sus reportes conservan su nombre.'
      )
      isUserModalOpen.value = false
      await loadUsers()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo archivar el usuario')
    }
  }

  // Modal de Cambio de Plan + Checkout Bricks embebido
  const isPlanModalOpen = ref(false)
  const { pasarelas, seleccionada: pasarela, actual: pasarelaActual } = usePasarelas()
  const availablePlans = ref<any[]>([])
  const buyingPlanId = ref<string | number | null>(null)
  const bricksDisponible = ref(false)
  const bricksModalOpen = ref(false)
  const bricksSelection = ref<BricksPlanSelection | null>(null)
  const ultimoPlanBricks = ref<any | null>(null)

  const planKey = (plan: any) => plan?.token || plan?.codigo || plan?.id

  const plansError = ref(false)

  const esPlanGratis = (plan: any) => plan?.codigo === 'trial' || Number(plan?.precio) === 0
  const precioDePlan = (plan: any) =>
    plan?.tipo === 'anual' && plan?.precio_anual ? Number(plan.precio_anual) : Number(plan.precio || 0)
  const periodoDePlan = (plan: any) => (plan?.tipo === 'anual' ? 'año' : 'mes')
  const usuariosDePlan = (plan: any) => plan?.max_usuarios ?? plan?.limite_usuarios ?? null
  // Reparto del plan: 1 administrador (sin contar como técnico) + N técnicos.
  const repartoDePlan = (plan: any) => {
    const tecnicos = Number(usuariosDePlan(plan) || 0)
    const admins = Number(plan?.max_admins || 1)
    if (!tecnicos) return null
    return `${admins} ${admins === 1 ? 'admin' : 'admins'} + ${tecnicos} ${tecnicos === 1 ? 'técnico' : 'técnicos'}`
  }
  const reportesDePlan = (plan: any) => {
    const n = Number(plan?.max_reportes_mensuales ?? plan?.limite_reportes_mensuales ?? 0)
    if (!n) return null
    return n >= 99999 ? 'Reportes ilimitados' : `${n.toLocaleString('es-MX')} reportes/mes`
  }

  // Sin planes inventados: si la API falla se avisa en el modal.
  const loadPlans = async () => {
    plansError.value = false
    const [planesRes, bricksRes] = await Promise.allSettled([
      client.get('/licencias/disponibles').then(r => r.data),
      client.get('/pagos/bricks/config').then(r => r.data),
    ])

    if (planesRes.status === 'fulfilled') {
      const list = planesRes.value?.data || planesRes.value || []
      availablePlans.value = Array.isArray(list) ? list : []
    } else {
      availablePlans.value = []
      plansError.value = true
    }

    if (bricksRes.status === 'fulfilled') {
      bricksDisponible.value = Boolean(bricksRes.value?.data?.bricks_disponible)
    }
  }

  const showPlanInfo = async () => {
    if (availablePlans.value.length === 0) await loadPlans()
    isPlanModalOpen.value = true
  }

  const ejecutarCheckoutProPlan = async (plan: any) => {
    if (buyingPlanId.value !== null) return
    buyingPlanId.value = planKey(plan)
    try {
      const res = await client
        .post(
          plan.token ? '/licencias/comprar-mercadopago' : `/licencias/${plan.id}/comprar-mercadopago`,
          {
            licenciaToken: plan.token || undefined,
            pasarela: esPlanGratis(plan) ? undefined : pasarela.value || undefined,
          }
        )
        .then(r => r.data)
      const url = res?.init_point || res?.data?.init_point
      if (url) {
        toast.info(`Te llevamos a ${pasarelaActual.value?.nombre || 'la pasarela de pago'} para pagar.`)
        window.location.href = url
        return
      }
      toast.success(res?.message || 'Plan actualizado')
      isPlanModalOpen.value = false
      await authStore.fetchMe()
      await loadCompany()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo iniciar el pago. Intenta de nuevo.')
    } finally {
      buyingPlanId.value = null
    }
  }

  /**
   * Planes de pago: si Checkout Bricks está ON en /configuraciones se abre embebido
   * sin salir de cReport; si está OFF se usa Checkout Pro. El plan gratis se activa directo.
   */
  const selectPlan = async (plan: any) => {
    if (buyingPlanId.value !== null) return

    if (!esPlanGratis(plan) && bricksDisponible.value) {
      ultimoPlanBricks.value = plan
      bricksSelection.value = {
        planId: Number(plan.id),
        licenciaToken: plan.token || undefined,
        nombre: plan.nombre || `Plan ${plan.tipo || ''}`,
        periodo: plan.tipo === 'anual' ? 'anual' : 'mensual',
        dependenciaId: Number(
          company.value?.idDependencia || (currentUser.value as any)?.dependencia_id || 0
        ),
        montoVisual: precioDePlan(plan),
      }
      isPlanModalOpen.value = false
      bricksModalOpen.value = true
      return
    }

    await ejecutarCheckoutProPlan(plan)
  }

  const onBricksApproved = async () => {
    toast.success('¡Pago aprobado! Tu licencia está activa.')
    await authStore.fetchMe()
    await loadCompany()
  }

  const onBricksFallbackCheckoutPro = async () => {
    if (ultimoPlanBricks.value) {
      await ejecutarCheckoutProPlan(ultimoPlanBricks.value)
    }
  }

  // 2.c Configuración de Correo Saliente (SMTP) por Empresa
  const smtpForm = ref({
    smtp_activo: false,
    smtp_host: '',
    smtp_port: 587,
    smtp_encryption: 'tls',
    smtp_username: '',
    smtp_password: '',
    smtp_from_address: '',
    smtp_from_name: '',
    has_password: false,
  })
  const savingSmtp = ref(false)
  const testingSmtp = ref(false)
  const showSmtpPassword = ref(false)
  const smtpTestFeedback = ref<{ ok: boolean; text: string } | null>(null)

  const loadSmtp = async () => {
    try {
      const res = await client.get('/empresa/smtp').then(r => r.data)
      const data = res?.data || res
      if (data && typeof data === 'object') {
        smtpForm.value.smtp_activo = Boolean(data.smtp_activo)
        smtpForm.value.smtp_host = data.smtp_host || ''
        smtpForm.value.smtp_port = Number(data.smtp_port) || 587
        smtpForm.value.smtp_encryption = data.smtp_encryption || 'tls'
        smtpForm.value.smtp_username = data.smtp_username || ''
        smtpForm.value.smtp_from_address = data.smtp_from_address || data.smtp_username || ''
        smtpForm.value.smtp_from_name = data.smtp_from_name || company.value?.nombre || ''
        smtpForm.value.has_password = Boolean(data.has_password)
        smtpForm.value.smtp_password = ''
      }
    } catch {
      // Si aún no tiene configuración guardada
    }
  }

  const saveSmtp = async () => {
    if (savingSmtp.value) return
    if (
      smtpForm.value.smtp_activo &&
      (!smtpForm.value.smtp_host.trim() ||
        !smtpForm.value.smtp_username.trim() ||
        (!smtpForm.value.smtp_password.trim() && !smtpForm.value.has_password))
    ) {
      toast.warning(
        'Para activar el envío por SMTP completa Servidor (Host), Usuario y Contraseña.'
      )
      return
    }
    savingSmtp.value = true
    smtpTestFeedback.value = null
    try {
      const payload: Record<string, any> = {
        smtp_activo: smtpForm.value.smtp_activo,
        smtp_host: smtpForm.value.smtp_host.trim(),
        smtp_port: Number(smtpForm.value.smtp_port) || 587,
        smtp_encryption: smtpForm.value.smtp_encryption,
        smtp_username: smtpForm.value.smtp_username.trim(),
        smtp_from_address:
          smtpForm.value.smtp_from_address.trim() || smtpForm.value.smtp_username.trim(),
        smtp_from_name:
          smtpForm.value.smtp_from_name.trim() || company.value?.nombre || 'CoreReports',
      }
      if (smtpForm.value.smtp_password.trim()) {
        payload.smtp_password = smtpForm.value.smtp_password.trim()
      }
      const res = await client.put('/empresa/smtp', payload).then(r => r.data)
      const data = res?.data || res
      if (data && typeof data === 'object') {
        smtpForm.value.has_password = Boolean(data.has_password)
        smtpForm.value.smtp_password = ''
      }
      toast.success(res?.message || 'Configuración SMTP guardada correctamente')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar la configuración SMTP')
    } finally {
      savingSmtp.value = false
    }
  }

  const testSmtpConnection = async () => {
    if (testingSmtp.value) return
    if (
      !smtpForm.value.smtp_host.trim() ||
      !smtpForm.value.smtp_username.trim() ||
      (!smtpForm.value.smtp_password.trim() && !smtpForm.value.has_password)
    ) {
      toast.warning('Completa Servidor SMTP (Host), Usuario y Contraseña antes de probar.')
      return
    }
    testingSmtp.value = true
    smtpTestFeedback.value = null
    try {
      const payload: Record<string, any> = {
        smtp_host: smtpForm.value.smtp_host.trim(),
        smtp_port: Number(smtpForm.value.smtp_port) || 587,
        smtp_encryption: smtpForm.value.smtp_encryption,
        smtp_username: smtpForm.value.smtp_username.trim(),
        smtp_from_address:
          smtpForm.value.smtp_from_address.trim() || smtpForm.value.smtp_username.trim(),
        smtp_from_name:
          smtpForm.value.smtp_from_name.trim() || company.value?.nombre || 'CoreReports',
      }
      if (smtpForm.value.smtp_password.trim()) {
        payload.smtp_password = smtpForm.value.smtp_password.trim()
      }
      const res = await client.post('/empresa/smtp/probar', payload).then(r => r.data)
      const msg = res?.message || 'Conexión SMTP exitosa.'
      smtpTestFeedback.value = { ok: true, text: msg }
      toast.success(msg)
    } catch (e: any) {
      const msg =
        e?.response?.data?.message || 'Falló la prueba de conexión SMTP. Verifica tus datos.'
      smtpTestFeedback.value = { ok: false, text: msg }
      toast.error(msg)
    } finally {
      testingSmtp.value = false
    }
  }

  onMounted(() => {
    loadCompany()
    loadSmtp()
    loadUsers()
  })
</script>

<template>
  <div class="page-container-company">
    <!-- Main Header -->
    <div class="page-header">
      <div>
        <h2>Perfil de Empresa</h2>
        <p class="text-slate-500 mt-1">Configuración comercial y administración de usuarios</p>
      </div>
    </div>

    <div v-if="company" class="dashboard-grid">
      <!-- SECTION A: Datos de empresa -->
      <section class="settings-section">
        <div class="section-header">
          <Building2 class="text-blue-600" :size="20" />
          <h3>Datos de la Empresa</h3>
        </div>

        <div class="section-body card">
          <div class="form-grid-company">
            <!-- Left Side: Inputs -->
            <div class="inputs-area">
              <div class="form-group">
                <label>Empresa</label>
                <div class="input-with-icon">
                  <Building2 :size="16" class="icon-input" />
                  <input type="text" :value="company.nombre" readonly class="readonly-input" />
                </div>
              </div>

              <div class="form-group">
                <label>{{ adminRoleLabel }}</label>
                <div class="input-with-icon">
                  <User :size="16" class="icon-input" />
                  <input type="text" :value="adminName" readonly class="readonly-input" />
                </div>
              </div>

              <div class="form-group">
                <label>Correo de Contacto de la Empresa</label>
                <div class="input-with-icon">
                  <Mail :size="16" class="icon-input" />
                  <input
                    type="email"
                    v-model="company.correoContacto"
                    class="editable-input"
                    placeholder="contacto@tuempresa.com"
                  />
                </div>
              </div>

              <div class="form-group">
                <label>Correo para Recepción de Reportes</label>
                <div class="input-with-icon">
                  <Mail :size="16" class="icon-input" />
                  <input
                    type="email"
                    v-model="company.correoReportes"
                    class="editable-input"
                    placeholder="reportes@tuempresa.com"
                  />
                </div>
                <span class="text-xs text-slate-400 mt-1 block">
                  A este correo se enviarán copias y notificaciones de los reportes generados.
                </span>
              </div>

              <div class="form-group">
                <label>Teléfono de la Empresa</label>
                <input
                  type="text"
                  v-model="company.telefono"
                  class="editable-input w-full"
                  placeholder="(000) 000-0000"
                />
              </div>

              <div class="pt-2">
                <button
                  class="btn-primary flex items-center gap-2"
                  @click="saveCompany"
                  :disabled="savingCompany"
                >
                  <Save :size="16" />
                  {{ savingCompany ? 'Guardando...' : 'Guardar Datos de Empresa' }}
                </button>
              </div>
            </div>

            <!-- Right Side: Logo Upload -->
            <div class="logo-area">
              <label class="block mb-2 font-medium text-slate-700 text-sm"
                >Logotipo de la empresa</label
              >
              <div
                class="upload-box border-dashed"
                :class="{ 'is-dragging': isDraggingLogo, 'is-locked': uploadingLogo }"
                role="button"
                tabindex="0"
                @click="pickLogo"
                @keydown.enter.prevent="pickLogo"
                @keydown.space.prevent="pickLogo"
                @dragover.prevent="isDraggingLogo = true"
                @dragleave.prevent="isDraggingLogo = false"
                @drop.prevent="onLogoDropped"
              >
                <img
                  v-if="company.logo"
                  :src="company.logo"
                  alt="Logotipo de la empresa"
                  class="logo-preview"
                />
                <template v-if="!company.logo">
                  <UploadCloud :size="32" class="text-slate-400 mb-2" />
                  <span class="text-xs text-slate-400 mt-2">PNG, JPG o WEBP (Max 4 MB)</span>
                </template>
                <span class="text-sm text-blue-600 font-semibold cursor-pointer py-1">
                  {{
                    uploadingLogo
                      ? 'Subiendo...'
                      : company.logo
                        ? 'Cambiar logotipo'
                        : 'Haz clic para subir'
                  }}
                </span>
                <span v-if="!company.logo" class="text-xs text-slate-500 mt-1"
                  >o arrastra y suelta tu imagen aquí</span
                >
                <input
                  ref="logoInput"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  class="hidden"
                  @change="onLogoSelected"
                />
              </div>
              <p class="mt-2.5 text-xs text-slate-400 leading-relaxed text-center px-1">
                <strong class="text-slate-500 font-medium">Recomendado:</strong> 2560 × 1015 px (proporción horizontal 2.5:1) en PNG o JPG sin bordes vacíos para ajuste óptimo en PDF.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- SECTION: Configuración de Correo Saliente (SMTP) -->
      <section class="settings-section">
        <div class="section-header">
          <Mail class="text-blue-600" :size="20" />
          <h3>Configuración de Correo Saliente (SMTP)</h3>
        </div>

        <div class="section-body card flex flex-col gap-5">
          <div class="flex items-start justify-between flex-wrap gap-3 border-b border-slate-100 pb-4">
            <div>
              <label class="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  v-model="smtpForm.smtp_activo"
                  type="checkbox"
                  class="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                />
                <span class="text-sm font-semibold text-slate-800">
                  Habilitar envío de reportes desde el correo de nuestra empresa
                </span>
              </label>
              <p class="text-xs text-slate-500 mt-1">
                Configura el servidor SMTP de tu empresa para que los reportes en PDF salgan directamente desde tu dominio institucional.
              </p>
            </div>
            <span
              class="text-xs font-bold px-2.5 py-1 rounded-full"
              :class="
                smtpForm.smtp_activo
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              {{ smtpForm.smtp_activo ? 'SMTP Activo' : 'SMTP Inactivo' }}
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="form-group">
              <label>Servidor SMTP (Host)</label>
              <input
                v-model="smtpForm.smtp_host"
                type="text"
                class="editable-input w-full"
                placeholder="ej. smtp.gmail.com, smtp.ionos.mx"
              />
            </div>

            <div class="form-group">
              <label>Puerto</label>
              <input
                v-model.number="smtpForm.smtp_port"
                type="number"
                class="editable-input w-full"
                placeholder="587"
              />
            </div>

            <div class="form-group">
              <label>Seguridad / Encriptación</label>
              <select v-model="smtpForm.smtp_encryption" class="editable-input w-full">
                <option value="tls">TLS / STARTTLS (Recomendado - Puerto 587)</option>
                <option value="ssl">SSL (Puerto 465)</option>
                <option value="none">Ninguna</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="form-group">
              <label>Usuario / Correo Autenticación</label>
              <input
                v-model="smtpForm.smtp_username"
                type="text"
                class="editable-input w-full"
                placeholder="reportes@tuempresa.com"
              />
            </div>

            <div class="form-group">
              <div class="flex items-center justify-between">
                <label>Contraseña / App Password</label>
                <span
                  v-if="smtpForm.has_password && !smtpForm.smtp_password"
                  class="text-[11px] font-semibold text-emerald-600"
                >
                  Contraseña guardada (cifrada)
                </span>
              </div>
              <div class="relative flex items-center">
                <input
                  v-model="smtpForm.smtp_password"
                  :type="showSmtpPassword ? 'text' : 'password'"
                  class="editable-input w-full pr-10"
                  :placeholder="
                    smtpForm.has_password
                      ? '•••••••••••• (dejar vacío para conservar la actual)'
                      : 'Contraseña del correo o contraseña de aplicación'
                  "
                />
                <button
                  type="button"
                  class="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  @click="showSmtpPassword = !showSmtpPassword"
                >
                  <EyeOff v-if="showSmtpPassword" :size="16" />
                  <Eye v-else :size="16" />
                </button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="form-group">
              <label>Correo Remitente (From Address)</label>
              <input
                v-model="smtpForm.smtp_from_address"
                type="email"
                class="editable-input w-full"
                placeholder="reportes@tuempresa.com"
              />
              <span class="text-xs text-slate-400">
                Dirección desde la que aparecerán enviados los reportes.
              </span>
            </div>

            <div class="form-group">
              <label>Nombre a mostrar (From Name)</label>
              <input
                v-model="smtpForm.smtp_from_name"
                type="text"
                class="editable-input w-full"
                :placeholder="company.nombre || 'Nombre de tu empresa'"
              />
              <span class="text-xs text-slate-400">
                Ej: {{ company.nombre || 'Mi Empresa' }} - Control de Mantenimiento
              </span>
            </div>
          </div>

          <div
            v-if="smtpTestFeedback"
            class="rounded-lg p-3 text-xs font-medium border"
            :class="
              smtpTestFeedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            "
          >
            {{ smtpTestFeedback.text }}
          </div>

          <div class="flex items-center gap-3 flex-wrap pt-1">
            <button
              type="button"
              class="btn-primary flex items-center gap-2"
              :disabled="savingSmtp"
              @click="saveSmtp"
            >
              <Save :size="16" />
              <span>{{ savingSmtp ? 'Guardando...' : 'Guardar Configuración SMTP' }}</span>
            </button>

            <button
              type="button"
              class="btn-outline flex items-center gap-2"
              :disabled="testingSmtp"
              @click="testSmtpConnection"
            >
              <Send :size="15" />
              <span>{{ testingSmtp ? 'Probando conexión...' : 'Probar Conexión SMTP' }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- SECTION: Enlace para Clientes (Portal de Solicitud de Tickets) -->
      <section class="settings-section">
        <div class="section-header">
          <Share2 class="text-blue-600" :size="20" />
          <h3>Enlace Público para tus Clientes</h3>
        </div>

        <div class="section-body card flex flex-col gap-4">
          <p class="text-sm text-slate-600 leading-relaxed">
            Comparte esta liga con tus clientes, sucursales o personal en sitio para que puedan levantar tickets de servicio directamente <strong>sin necesidad de iniciar sesión</strong>.
          </p>

          <div class="flex items-center gap-2 flex-wrap">
            <div class="flex-1 min-w-[280px]">
              <input
                type="text"
                readonly
                :value="publicLink"
                class="w-full text-xs font-mono bg-slate-50 border border-slate-300 rounded px-3 py-2 text-slate-700 select-all focus:outline-none"
              />
            </div>
            <button
              type="button"
              @click="copyPublicLink"
              class="btn-primary flex items-center gap-1.5 text-xs px-4 py-2 cursor-pointer"
            >
              <Check v-if="copiedPublicLink" :size="15" />
              <Copy v-else :size="15" />
              <span>{{ copiedPublicLink ? '¡Enlace Copiado!' : 'Copiar Enlace' }}</span>
            </button>
            <a
              :href="publicLink"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-outline flex items-center gap-1.5 text-xs px-3 py-2"
            >
              <ExternalLink :size="15" />
              <span>Ver Formulario</span>
            </a>
          </div>

          <div v-if="qrPreviewDataUrl" class="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div class="bg-white p-2 rounded border border-slate-200 shrink-0">
              <img :src="qrPreviewDataUrl" alt="Código QR del enlace público" class="w-28 h-28 block" />
            </div>
            <div class="flex flex-col gap-2 flex-1 min-w-[220px]">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <QrCode :size="16" class="text-blue-600" />
                <span>Código QR para imprimir o compartir</span>
              </div>
              <p class="text-xs text-slate-600">
                Tus clientes pueden escanear este QR con su celular para abrir directamente el formulario de reportes.
              </p>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  @click="downloadPublicQrPng"
                  class="btn-primary flex items-center gap-1.5 text-xs px-3 py-1.5 cursor-pointer"
                >
                  <Download :size="14" />
                  <span>Descargar QR (PNG)</span>
                </button>
                <button
                  type="button"
                  @click="downloadPublicQrSvg"
                  class="btn-outline flex items-center gap-1.5 text-xs px-3 py-1.5 cursor-pointer"
                >
                  <Download :size="14" />
                  <span>Descargar SVG</span>
                </button>
              </div>
            </div>
          </div>

          <div class="bg-blue-50/70 border border-blue-200/60 rounded-lg p-3 text-xs text-blue-800 flex items-start gap-2">
            <span class="text-base leading-none">💡</span>
            <span>
              <strong>Recomendación:</strong> Puedes enviar este enlace por WhatsApp a los gerentes o encargados de tus clientes. Cuando manden un reporte, entrará directamente a tu panel de tickets con el nombre del lugar y sus datos de contacto.
            </span>
          </div>
        </div>
      </section>

      <!-- SECTION B: Suscripción y Facturación -->
      <section class="settings-section">
        <div class="section-header">
          <CreditCard class="text-purple-600" :size="20" />
          <h3>Suscripción y Facturación</h3>
        </div>

        <div class="section-body card flex flex-col gap-6">
          <div class="flex items-center justify-between border-b border-slate-100 pb-4 flex-wrap gap-3">
            <div>
              <p class="text-sm font-semibold text-slate-500 mb-1">Plan Actual</p>
              <div class="flex items-center gap-2">
                <span class="text-lg font-bold text-slate-800">{{ company.tipoLicencia }}</span>
                <span class="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full"
                  >Expira: {{ company.fechaExpiracionLicencia }}</span
                >
              </div>
            </div>
            <button @click="showPlanInfo" class="btn-outline flex items-center gap-2 text-sm">
              <CreditCard :size="16" />
              Cambiar / Mejorar Plan
            </button>
          </div>

          <div>
            <div class="flex justify-between items-end mb-2 gap-2 flex-wrap">
              <p class="text-sm font-semibold text-slate-700">
                Uso de Licencias (Seats):
                <span class="font-normal text-slate-500"
                  >Técnicos Asignados: {{ usedSeats }} de {{ company.limiteUsuarios }} (el
                  coordinador no cuenta como técnico · Plan {{ company.nivelUsuarios }})</span
                >
              </p>
              <span
                class="text-xs font-bold"
                :class="isAtSeatLimit ? 'text-red-600' : 'text-blue-600'"
                >{{
                  isOverSeatLimit
                    ? `Excedido (${usedSeats}/${company.limiteUsuarios})`
                    : `${Math.round(seatsPercentage)}%`
                }}</span
              >
            </div>

            <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                class="h-2.5 rounded-full transition-all duration-500"
                :class="isAtSeatLimit ? 'bg-red-500' : 'bg-blue-600'"
                :style="{ width: `${Math.min(seatsPercentage, 100)}%` }"
              ></div>
            </div>
          </div>

          <div class="pt-2">
            <button
              v-if="!isAtSeatLimit"
              type="button"
              @click="openModalForAdd"
              class="btn-primary flex items-center gap-2"
            >
              <User :size="16" />
              + Añadir Nuevo Usuario
            </button>
            <div v-else class="flex flex-col gap-3">
              <button
                type="button"
                class="btn-primary flex items-center gap-2 opacity-50 cursor-not-allowed w-max"
                disabled
              >
                <User :size="16" />
                + Añadir Nuevo Usuario
              </button>

              <!-- Error crítico cuando los técnicos activos superan el límite del plan -->
              <div
                v-if="isOverSeatLimit"
                class="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-3 flex-wrap"
              >
                <div class="flex items-center gap-3">
                  <div
                    class="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0 text-red-600"
                  >
                    <ShieldAlert :size="20" />
                  </div>
                  <div class="text-sm text-red-800">
                    <p class="font-bold">
                      Límite de técnicos excedido ({{ usedSeats }} de {{ company.limiteUsuarios }})
                    </p>
                    <p class="text-xs text-red-700 mt-0.5">
                      Tu Plan {{ company.nivelUsuarios }} permite máximo
                      {{ company.limiteUsuarios }} técnicos activos (el coordinador no cuenta).
                      Elimina {{ excessSeats }}
                      {{ excessSeats === 1 ? 'técnico' : 'técnicos' }} o mejora tu plan para
                      regularizar tu cuenta.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  @click="showPlanInfo"
                  class="text-xs font-bold px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Mejorar Plan
                </button>
              </div>

              <!-- Aviso cuando se alcanza exactamente el 100% del cupo -->
              <div
                v-else
                class="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center gap-3"
              >
                <div
                  class="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0 text-amber-600"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"
                    />
                    <path d="M12 9v4" />
                    <path d="M12 17h.01" />
                  </svg>
                </div>
                <button
                  type="button"
                  @click="showPlanInfo"
                  class="text-amber-800 font-bold text-sm text-left hover:underline cursor-pointer"
                >
                  Límite de técnicos alcanzado ({{ usedSeats }} de {{ company.limiteUsuarios }} en
                  Plan {{ company.nivelUsuarios }}). Haz clic aquí para mejorar tu plan.
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- SECTION C: Usuarios (Team Grid) -->
      <section class="settings-section">
        <div class="section-header">
          <Users class="text-indigo-600" :size="20" />
          <h3>Usuarios Asignados</h3>
        </div>

        <div class="section-body">
          <div class="users-grid">
            <div
              v-for="user in teamMembers"
              :key="user.idUsuario"
              class="user-card card relative group"
            >
              <button
                v-if="currentUser?.rol === 2 || currentUser?.rol === 1"
                @click="openModalForEdit(user)"
                class="absolute top-3 right-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity hover:text-blue-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  <path d="m15 5 4 4" />
                </svg>
              </button>
              <div class="user-avatar">
                {{ user.nombre.charAt(0) }}{{ user.apellidos.charAt(0) }}
              </div>
              <div class="user-info">
                <h4>{{ user.nombre }} {{ user.apellidos }}</h4>
                <div class="user-meta mt-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="user-badge">{{ getRoleText(user.rol) }}</span>
                    <span
                      v-if="[2, 3, 5, 6].includes(Number(user.rol)) && user.categoriaEspecialidad"
                      class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200"
                    >
                      {{ user.categoriaEspecialidad }}
                    </span>
                  </div>
                  <span class="text-xs text-slate-500 block mt-1"
                    >Usuario: {{ user.numeroEmpleado }}</span
                  >
                  <div class="text-sm text-slate-600 mt-2 flex items-center gap-1">
                    <Mail :size="12" class="text-slate-400" />
                    <span class="truncate">{{ user.correo }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div v-else class="empty-state">
      <p>No se encontraron datos de la empresa. Por favor, contacte a soporte.</p>
    </div>

    <!-- Plan Upgrade Modal -->
    <Teleport to="body">
      <div
        v-if="isPlanModalOpen"
        class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      >
        <div
          class="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 class="text-lg font-bold text-slate-800">Cambiar o Mejorar Plan</h3>
              <p class="text-xs text-slate-500 mt-0.5">
                {{
                  bricksDisponible
                    ? 'Paga directamente dentro de cReport con tarjeta, efectivo (OXXO) o Mercado Pago'
                    : pasarelas.length
                      ? `Pagas con ${pasarelas.map(p => p.nombre).join(' o ')}`
                      : 'El pago en línea no está disponible por ahora'
                }}
              </p>
            </div>
            <button @click="isPlanModalOpen = false" class="text-slate-400 hover:text-slate-600">
              ✕
            </button>
          </div>
          <div v-if="plansError || availablePlans.length === 0" class="p-6 text-sm text-slate-600">
            No se pudieron cargar los planes. Cierra esta ventana e inténtalo de nuevo.
          </div>
          <div v-if="!bricksDisponible && pasarelas.length > 1" class="px-6 pt-4">
            <SelectorPasarela v-model="pasarela" :pasarelas="pasarelas" />
          </div>
          <div v-if="!(plansError || availablePlans.length === 0)" class="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              v-for="plan in availablePlans"
              :key="planKey(plan)"
              class="border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-blue-500 transition-all"
            >
              <div>
                <h4 class="font-bold text-slate-900 text-base">
                  {{ plan.nombre || `Plan ${plan.tipo || ''}` }}
                </h4>
                <p class="text-2xl font-extrabold text-blue-600 mt-2">
                  <template v-if="esPlanGratis(plan)">Gratis</template>
                  <template v-else>
                    ${{ precioDePlan(plan).toLocaleString('es-MX') }}
                    <span class="text-xs font-normal text-slate-500">/{{ periodoDePlan(plan) }}</span>
                  </template>
                </p>
                <ul class="text-xs text-slate-600 mt-4 space-y-2 list-none p-0">
                  <li v-if="repartoDePlan(plan)">✓ {{ repartoDePlan(plan) }}</li>
                  <li v-else-if="usuariosDePlan(plan)">✓ Hasta {{ usuariosDePlan(plan) }} técnicos</li>
                  <li v-if="reportesDePlan(plan)">✓ {{ reportesDePlan(plan) }}</li>
                  <li>✓ Soporte y respaldos incluidos</li>
                </ul>
              </div>
              <button
                class="btn-primary w-full mt-5 text-sm"
                :disabled="buyingPlanId === planKey(plan)"
                @click="selectPlan(plan)"
              >
                {{
                  buyingPlanId === planKey(plan)
                    ? 'Procesando...'
                    : esPlanGratis(plan)
                      ? 'Cambiar a Gratis'
                      : bricksDisponible
                        ? 'Elegir plan y pagar'
                        : `Pagar con ${pasarelaActual?.nombre || 'tarjeta'}`
                }}
              </button>
            </div>

            <!-- Más de 30 usuarios: plan a la medida con un asesor -->
            <div
              class="border border-dashed border-slate-300 rounded-xl p-4 flex flex-col justify-between"
            >
              <div>
                <h4 class="font-bold text-slate-900 text-base">Enterprise</h4>
                <p class="text-lg font-extrabold text-slate-700 mt-2">A la medida</p>
                <ul class="text-xs text-slate-600 mt-4 space-y-2 list-none p-0">
                  <li>✓ Más de 30 usuarios</li>
                  <li>✓ Administradores y técnicos según tu operación</li>
                </ul>
              </div>
              <a
                class="btn-outline w-full mt-5 text-sm text-center"
                href="mailto:contacto@corion.mx?subject=Plan%20Enterprise%20coreReports"
              >
                Consultar con un asesor
              </a>
            </div>
          </div>
          <div class="px-6 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
            <button type="button" @click="isPlanModalOpen = false" class="btn-outline">
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Modal de Checkout Bricks (pago embebido sin salir de cReport) -->
    <CheckoutBricksModal
      :open="bricksModalOpen"
      :selection="bricksSelection"
      @close="bricksModalOpen = false"
      @approved="onBricksApproved"
      @fallback-checkout-pro="onBricksFallbackCheckoutPro"
    />

    <!-- User Form Modal -->
    <Teleport to="body">
      <div
        v-if="isUserModalOpen"
        class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      >
        <div
          class="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 class="text-lg font-bold text-slate-800">
              {{ isEditing ? 'Editar Usuario' : 'Añadir Nuevo Usuario' }}
            </h3>
            <button @click="isUserModalOpen = false" class="text-slate-400 hover:text-slate-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <div class="p-6 overflow-y-auto form-modal-content">
            <div class="grid grid-cols-2 gap-4 mb-4">
              <div class="form-group mb-0">
                <label>Nombre</label>
                <input
                  type="text"
                  v-model="userForm.nombre"
                  class="editable-input"
                  placeholder="Nombre"
                />
              </div>
              <div class="form-group mb-0">
                <label>Apellidos</label>
                <input
                  type="text"
                  v-model="userForm.apellidos"
                  class="editable-input"
                  placeholder="Apellidos"
                />
              </div>
            </div>

            <div class="form-group">
              <label>Correo Electrónico</label>
              <input
                type="email"
                v-model="userForm.correo"
                class="editable-input"
                placeholder="ejemplo@empresa.com"
              />
            </div>

            <div class="grid grid-cols-2 gap-4 mb-4">
              <div class="form-group mb-0">
                <label>Usuario</label>
                <input
                  type="text"
                  :value="isEditing ? userForm.numeroEmpleado : `${userForm.numeroEmpleado} (automático)`"
                  class="readonly-input"
                  readonly
                  disabled
                />
                <p class="text-xs text-slate-500 mt-1">
                  {{
                    isEditing
                      ? 'Asignado automáticamente para iniciar sesión (no editable).'
                      : 'Se asigna automáticamente al guardar (ej. 11001) para iniciar sesión.'
                  }}
                </p>
              </div>
              <div class="form-group mb-0">
                <label>Rol</label>
                <select
                  v-model="userForm.rol"
                  class="editable-input"
                  :disabled="isEditingCurrentCoordinator"
                >
                  <option :value="3">Técnico</option>
                  <option :value="5">Auxiliar (Ayudante)</option>
                  <option :value="2">Supervisor</option>
                  <option :value="6">Ingeniero de Soporte</option>
                  <option :value="1">Coordinador (Admin)</option>
                </select>
                <p v-if="isEditingCurrentCoordinator" class="text-xs text-slate-500 mt-1">
                  Para cambiar de Coordinador, edita al técnico que asumirá el rol y asígnale
                  Coordinador (Admin).
                </p>
                <p
                  v-else-if="requiresAdminTransferVerification"
                  class="text-xs text-amber-700 mt-1 font-medium"
                >
                  Al guardar se iniciará la verificación en 2 pasos y el coordinador actual pasará
                  automáticamente a Técnico.
                </p>
              </div>
            </div>

            <!-- Categoría / Especialidad: visible únicamente para Técnico y Auxiliar (Ayudante) -->
            <div v-if="isOperativeFormRole" class="form-group">
              <label>Categoría / Especialidad</label>
              <select
                v-if="companyCategoriesForUserModal.length > 0"
                v-model="userForm.categoriaEspecialidad"
                class="editable-input"
              >
                <option value="">Sin categoría asignada</option>
                <option
                  v-for="cat in companyCategoriesForUserModal"
                  :key="cat"
                  :value="cat"
                >
                  {{ cat }}
                </option>
              </select>
              <div
                v-else
                class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 flex items-center justify-between gap-2 flex-wrap"
              >
                <span>
                  Aún no has seleccionado categorías para tu empresa. Configúralas en
                  <strong>Gestión de Categorías y Áreas</strong>.
                </span>
                <button
                  type="button"
                  class="font-bold underline text-amber-900 cursor-pointer"
                  @click="(isUserModalOpen = false, router.push({ name: 'subareas-manager' }))"
                >
                  Ir a Categorías
                </button>
              </div>
            </div>

            <div class="form-group">
              <label>Contraseña</label>
              <div class="password-wrap">
                <input
                  v-model="userForm.password"
                  :type="showPassword ? 'text' : 'password'"
                  class="editable-input"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  class="password-toggle"
                  :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                  @click="showPassword = !showPassword"
                >
                  <EyeOff v-if="showPassword" :size="18" />
                  <Eye v-else :size="18" />
                </button>
              </div>
              <p v-if="isEditing" class="text-xs text-slate-500 mt-1">
                Dejar en blanco para mantener la contraseña actual.
              </p>
            </div>
          </div>

          <div
            class="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3"
          >
            <button
              v-if="isEditing && userForm.idUsuario !== (currentUser as any)?.id"
              @click="removeUser(userForm.idUsuario)"
              class="btn-outline text-red-600 border-red-200 hover:bg-red-50"
            >
              Eliminar Usuario
            </button>
            <div class="flex-1"></div>
            <button @click="isUserModalOpen = false" class="btn-outline">Cancelar</button>
            <button @click="saveUser" class="btn-primary">
              {{
                requiresAdminTransferVerification
                  ? 'Continuar verificación (2 pasos)'
                  : 'Guardar Usuario'
              }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Modal de Verificación en 2 Pasos para Transferir Rol de Coordinador (Admin) -->
    <Teleport to="body">
      <div
        v-if="isTransferModalOpen"
        class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        @click.self="cerrarVerificacionTransferencia"
      >
        <div
          class="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200"
        >
          <div class="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-center gap-3">
            <div
              class="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0"
            >
              <ShieldAlert :size="20" />
            </div>
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-amber-700">
                Verificación de seguridad · Paso {{ transferStep }} de 2
              </p>
              <h3 class="text-base font-bold text-slate-900 m-0">
                Transferir rol de Coordinador (Admin)
              </h3>
            </div>
          </div>

          <!-- Paso 1: Revisión y confirmación explícita -->
          <div v-if="transferStep === 1" class="p-6 space-y-4">
            <p class="text-sm text-slate-600 m-0">
              Cada licencia permite únicamente <strong>1 Coordinador (Admin)</strong>. Al confirmar
              esta operación se realizará el siguiente intercambio automático:
            </p>

            <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3 text-sm">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <span class="text-xs text-slate-500 block">Coordinador actual</span>
                  <strong class="text-slate-900">{{ currentCoordinatorName }}</strong>
                </div>
                <div class="flex items-center gap-1.5 text-xs font-semibold">
                  <span class="px-2 py-0.5 rounded bg-blue-100 text-blue-700">Coordinador</span>
                  <ArrowRight :size="14" class="text-slate-400" />
                  <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Técnico</span>
                </div>
              </div>
              <hr class="border-slate-200" />
              <div class="flex items-center justify-between gap-2">
                <div>
                  <span class="text-xs text-slate-500 block">Nuevo Coordinador (Admin)</span>
                  <strong class="text-slate-900">
                    {{ userForm.nombre }} {{ userForm.apellidos }}
                  </strong>
                </div>
                <div class="flex items-center gap-1.5 text-xs font-semibold">
                  <span class="px-2 py-0.5 rounded bg-slate-200 text-slate-700">Técnico</span>
                  <ArrowRight :size="14" class="text-slate-400" />
                  <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800"
                    >Coordinador</span
                  >
                </div>
              </div>
            </div>

            <div
              class="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 leading-relaxed"
            >
              <strong>Importante:</strong> Al completar el paso 2, tu cuenta pasará automáticamente
              a rol <strong>Técnico</strong> y dejarás de tener acceso a Mi Perfil, gestión de
              usuarios y configuración de empresa.
            </div>

            <label
              class="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer select-none"
            >
              <input
                v-model="transferAck"
                type="checkbox"
                class="mt-1 w-4 h-4 accent-blue-600"
              />
              <span>
                Confirmo que deseo transferir el rol de Coordinador (Admin) a
                <strong>{{ userForm.nombre }} {{ userForm.apellidos }}</strong> y que el coordinador
                actual pase a Técnico.
              </span>
            </label>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                class="btn-outline"
                @click="cerrarVerificacionTransferencia"
              >
                Cancelar
              </button>
              <button
                type="button"
                class="btn-primary"
                :disabled="!transferAck"
                @click="transferStep = 2"
              >
                Continuar al Paso 2
              </button>
            </div>
          </div>

          <!-- Paso 2: Palabra clave + contraseña del Coordinador actual -->
          <form v-else class="p-6 space-y-4" @submit.prevent="confirmarTransferenciaPaso2">
            <p class="text-sm text-slate-600 m-0">
              Para evitar cambios accidentales, escribe la palabra
              <strong>TRANSFERIR</strong> e ingresa tu contraseña actual de Coordinador.
            </p>

            <div
              v-if="transferError"
              class="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3 font-medium"
            >
              {{ transferError }}
            </div>

            <div class="form-group mb-0">
              <label for="transfer-keyword">Escribe TRANSFERIR para confirmar</label>
              <input
                id="transfer-keyword"
                v-model="transferKeyword"
                type="text"
                autocomplete="off"
                class="editable-input"
                placeholder="TRANSFERIR"
                required
              />
            </div>

            <div class="form-group mb-0">
              <label for="transfer-admin-pass">Contraseña actual del Coordinador</label>
              <div class="password-wrap">
                <input
                  id="transfer-admin-pass"
                  v-model="transferAdminPassword"
                  :type="showTransferPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  class="editable-input"
                  placeholder="Tu contraseña actual"
                  required
                />
                <button
                  type="button"
                  class="password-toggle"
                  @click="showTransferPassword = !showTransferPassword"
                >
                  <EyeOff v-if="showTransferPassword" :size="18" />
                  <Eye v-else :size="18" />
                </button>
              </div>
            </div>

            <div class="flex justify-between items-center gap-2 pt-2">
              <button type="button" class="btn-outline" @click="transferStep = 1">
                ← Volver al Paso 1
              </button>
              <div class="flex gap-2">
                <button
                  type="button"
                  class="btn-outline"
                  @click="cerrarVerificacionTransferencia"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  class="btn-primary"
                  :disabled="
                    transferringAdmin ||
                    transferKeyword.trim().toUpperCase() !== 'TRANSFERIR' ||
                    !transferAdminPassword
                  "
                >
                  {{ transferringAdmin ? 'Transfiriendo…' : 'Confirmar transferencia' }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
  .page-container-company {
    padding: 2rem;
    max-width: 1200px;
    margin: 0 auto;
    font-family:
      system-ui,
      -apple-system,
      sans-serif;
  }

  .page-header {
    margin-bottom: 2rem;
  }
  .page-header h2 {
    color: #0f172a;
    font-size: 1.75rem;
    font-weight: 700;
    margin: 0;
  }

  .dashboard-grid {
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }

  .settings-section {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .section-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding-bottom: 0.5rem;
    border-bottom: 2px solid #f1f5f9;
  }
  .section-header h3 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: #1e293b;
  }

  .card {
    background: white;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    padding: 1.5rem;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  }

  /* Form Styles */
  .form-group label {
    display: block;
    font-size: 0.85rem;
    font-weight: 600;
    color: #475569;
    margin-bottom: 0.5rem;
  }

  .input-with-icon {
    position: relative;
    display: flex;
    align-items: center;
  }
  .icon-input {
    position: absolute;
    left: 1rem;
    color: #94a3b8;
  }

  .readonly-input,
  .editable-input {
    width: 100%;
    padding: 0.65rem 1rem;
    border-radius: 6px;
    font-size: 0.95rem;
    outline: none;
    transition: all 0.2s;
  }

  .readonly-input {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    color: #475569;
    padding-left: 2.5rem;
    cursor: default;
  }

  .editable-input {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    color: #0f172a;
  }
  .input-with-icon .editable-input {
    padding-left: 2.5rem;
  }

  .editable-input:focus {
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  /* Mostrar/ocultar contraseña */
  .password-wrap {
    position: relative;
  }

  .password-wrap input {
    padding-right: 2.6rem;
  }

  .password-toggle {
    position: absolute;
    right: 0.6rem;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: none;
    border: none;
    cursor: pointer;
    color: #64748b;
  }

  .password-toggle:hover {
    color: #3b82f6;
  }

  /* SECTION A: Company Layout */
  .form-grid-company {
    display: grid;
    grid-template-columns: 3fr 2fr;
    gap: 2.5rem;
  }
  .inputs-area {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .upload-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 180px;
    border: 2px dashed #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    transition: all 0.2s;
  }
  .upload-box:hover {
    border-color: #3b82f6;
    background: #f0f9ff;
  }
  .upload-box.is-dragging {
    border-color: #2563eb;
    background: #eff6ff;
  }
  .upload-box.is-locked {
    opacity: 0.7;
    pointer-events: none;
  }
  .upload-box input[type='file'] {
    display: none;
  }
  .logo-preview {
    max-height: 90px;
    max-width: 100%;
    object-fit: contain;
  }

  /* SECTION B: Users Grid */
  .users-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 1.25rem;
  }

  .user-card {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.25rem;
    transition:
      transform 0.2s,
      box-shadow 0.2s;
  }
  .user-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05);
    border-color: #cbd5e1;
  }

  .user-avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%);
    color: #4f46e5;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    letter-spacing: 0.5px;
    flex-shrink: 0;
  }

  .user-info h4 {
    margin: 0;
    font-size: 1rem;
    color: #0f172a;
    font-weight: 600;
  }

  .user-badge {
    display: inline-block;
    padding: 0.15rem 0.5rem;
    background: #f1f5f9;
    color: #475569;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
  }

  /* Buttons */
  .btn-primary {
    background: #2563eb;
    color: white;
    border: none;
    padding: 0.6rem 1.25rem;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }
  .btn-primary:hover {
    background: #1d4ed8;
  }

  .btn-outline {
    background: transparent;
    color: #475569;
    border: 1px solid #cbd5e1;
    padding: 0.6rem 1.25rem;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }
  .btn-outline:hover {
    background: #f1f5f9;
    color: #0f172a;
  }

  .empty-state {
    text-align: center;
    padding: 4rem 2rem;
    color: #64748b;
    background: white;
    border-radius: 12px;
    border: 1px dashed #cbd5e1;
  }

  @media (max-width: 768px) {
    .form-grid-company {
      grid-template-columns: 1fr;
    }
  }
</style>
