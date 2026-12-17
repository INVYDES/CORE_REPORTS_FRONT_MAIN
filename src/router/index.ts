import { createRouter, createWebHistory } from 'vue-router'
import AuthLayout from '../layouts/AuthLayout.vue'
import AppLayout from '../layouts/AppLayout.vue'
import { useAuthStore } from '../stores/authStore'
import { appBase } from '../utils/basePath'

const router = createRouter({
  history: createWebHistory(appBase),
  // Al navegar: respeta atrás/adelante y hace scroll suave a los anclas (#precios, etc.).
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    return { top: 0 }
  },
  routes: [
    // Landing pública (home). Visible para todos, con o sin sesión.
    {
      path: '/',
      name: 'landing',
      component: () => import('../views/LandingView.vue'),
    },

    {
      path: '/',
      component: AuthLayout,
      children: [
        {
          path: 'login',
          name: 'login',
          component: () => import('../views/auth/LoginView.vue'),
          meta: { guestOnly: true },
        },
        {
          path: 'register',
          name: 'register',
          component: () => import('../views/auth/RegisterView.vue'),
          meta: { guestOnly: true },
        },
        {
          path: 'forgot-password',
          name: 'forgot-password',
          component: () => import('../views/auth/ForgotPasswordView.vue'),
          meta: { guestOnly: true },
        },
        {
          path: 'reset-password',
          name: 'reset-password',
          component: () => import('../views/auth/ResetPasswordView.vue'),
          meta: { guestOnly: true },
        },
        {
          path: 'verificar-correo',
          name: 'verify-email',
          component: () => import('../views/auth/VerifyEmailView.vue'),
        },
        {
          path: 'onboarding',
          name: 'onboarding',
          component: () => import('../views/auth/OnboardingWizardView.vue'),
          meta: { requiresAuth: true },
        },
      ],
    },

    {
      path: '/new-ticket',
      name: 'create-ticket',
      component: () => import('../views/admin/tickets/TicketCreateView.vue'),
      meta: { requiresAuth: true },
    },

    {
      path: '/licencias/exito',
      name: 'licencia-exito',
      component: () => import('../views/licencias/ExitoView.vue'),
    },
    {
      path: '/licencias/error',
      name: 'licencia-error',
      component: () => import('../views/licencias/ErrorView.vue'),
    },
    // Pago con tarjeta (formulario seguro de Mercado Pago). Público: se llega
    // recién registrado, a veces sin sesión.
    {
      path: '/licencias/pagar-tarjeta',
      name: 'licencia-pagar-tarjeta',
      component: () => import('../views/licencias/PagoTarjetaView.vue'),
    },
    {
      path: '/licencias/pendiente',
      name: 'licencia-pendiente',
      component: () => import('../views/licencias/PendienteView.vue'),
    },

    // Páginas legales públicas
    {
      path: '/aviso-de-privacidad',
      name: 'privacy',
      component: () => import('../views/LegalView.vue'),
      meta: { legal: 'privacy' },
    },
    {
      path: '/terminos',
      name: 'terms',
      component: () => import('../views/LegalView.vue'),
      meta: { legal: 'terms' },
    },
    {
      path: '/aviso-legal',
      name: 'legal-notice',
      component: () => import('../views/LegalView.vue'),
      meta: { legal: 'legal-notice' },
    },

    // Portal público de autoservicio de tickets para clientes por empresa
    {
      path: '/solicitar/:slug',
      name: 'public-ticket-create',
      component: () => import('../views/public/PublicTicketCreateView.vue'),
      meta: { requiresAuth: false },
    },

    // Panel independiente de configuraciones de plataforma (Pagos y Correo).
    // Cuenta con autenticación propia y acceso inicial de un solo uso; no depende de SuperAdmin.
    {
      path: '/configuraciones',
      name: 'platform-config',
      component: () => import('../views/config/PlatformConfigView.vue'),
      meta: { requiresAuth: false },
    },

    {
      path: '/app',
      component: AppLayout,
      meta: { requiresAuth: true },
      children: [
        // /app sin subruta mostraba el layout vacío.
        { path: '', redirect: { name: 'dashboard' } },
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('../views/admin/DashboardView.vue'),
        },

        {
          path: 'plataforma',
          name: 'plataforma',
          component: () => import('../views/admin/plataforma/PlatformView.vue'),
          meta: { allowedRoles: [4] },
        },

        {
          path: 'licencia',
          name: 'licencia',
          component: () => import('../views/admin/licencias/RenewLicenseView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'history',
          name: 'history',
          component: () => import('../views/admin/HistoryView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5, 6] },
        },

        {
          path: 'company-profile',
          name: 'company-profile',
          component: () => import('../views/admin/CompanyProfileView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'reports/new',
          name: 'reports-new',
          component: () => import('../views/admin/reports/ReportCreateView.vue'),
          meta: { allowedRoles: [2, 3, 5, 6] },
        },

        {
          path: 'reports/list',
          name: 'reports',
          component: () => import('../views/admin/reports/ReportListView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5, 6] },
        },

        {
          path: 'reports/:id',
          name: 'report-detail',
          component: () => import('../views/admin/reports/ReportDetailView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5, 6] },
        },

        {
          path: 'tickets',
          name: 'tickets',
          component: () => import('../views/admin/tickets/TicketListView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5] },
        },

        {
          path: 'tickets/:id',
          name: 'ticket-detail',
          component: () => import('../views/admin/tickets/TicketDetailedView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5] },
        },

        {
          path: 'schedule/manager',
          name: 'schedule-manager',
          component: () => import('../views/admin/services/ServiceCreateView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'schedule/list',
          name: 'schedule-list',
          component: () => import('../views/admin/services/ServiceListView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5, 6] },
        },

        {
          path: 'services/:id',
          name: 'service-detail',
          component: () => import('../views/admin/services/ServiceDetailedView.vue'),
          meta: { allowedRoles: [1, 2, 3, 5, 6] },
        },

        {
          path: 'contracts',
          name: 'contracts',
          component: () => import('../views/admin/contracts/ContractListView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'contracts/:id',
          name: 'contract-detail',
          component: () => import('../views/admin/contracts/ContractDetailView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'analysis',
          name: 'analysis',
          component: () => import('../views/admin/AnalysisView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'subareas',
          name: 'subareas-manager',
          component: () => import('../views/admin/company/SubareaManagerView.vue'),
          meta: { allowedRoles: [1] },
        },

        {
          path: 'evaluacion-servicio/:id',
          name: 'report-survey',
          component: () => import('../views/admin/reports/ReportSurveyView.vue'),
          meta: { allowedRoles: [0, 1, 2] },
        },
      ],
    },

    // Cualquier ruta no definida → 404 personalizada (al final de todas las rutas)
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
})

router.beforeEach(to => {
  const auth = useAuthStore()

  // Rutas solo para invitados: un usuario autenticado va a su panel
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: auth.isSuperAdmin ? 'plataforma' : 'dashboard' }
  }

  // Rutas protegidas: sin sesión → login
  const requiereAuth = to.meta.requiresAuth === true || to.meta.allowedRoles !== undefined
  if (requiereAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  // El SUPER_ADMIN solo opera el panel de plataforma.
  if (auth.isAuthenticated && auth.isSuperAdmin && requiereAuth && to.name !== 'plataforma') {
    return { name: 'plataforma' }
  }

  // Licencia vencida: solo puede entrar a renovar y a las pantallas de pago.
  const rutasSinLicencia = ['licencia', 'licencia-exito', 'licencia-error', 'licencia-pendiente']
  if (
    auth.isAuthenticated &&
    !auth.isSuperAdmin &&
    auth.isLicenciaVencida &&
    requiereAuth &&
    !rutasSinLicencia.includes(String(to.name))
  ) {
    return { name: 'licencia' }
  }

  // Control de roles
  const allowedRoles = to.meta.allowedRoles as number[] | undefined
  if (
    allowedRoles &&
    allowedRoles.length > 0 &&
    !(to.name === 'licencia' && auth.isLicenciaVencida)
  ) {
    const userRole = auth.currentUser?.rol
    if (userRole === undefined || !allowedRoles.includes(userRole)) {
      return { name: auth.isSuperAdmin ? 'plataforma' : 'dashboard' }
    }
  }

  return true
})

export default router
