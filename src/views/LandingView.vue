<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import type { Component } from 'vue'
  import type { ApexOptions } from 'apexcharts'
  import {
    Wrench,
    Ticket,
    ChartColumn,
    Users,
    ShieldCheck,
    Clock,
    Check,
    ArrowRight,
    Building2,
    CalendarClock,
    FileText,
    BellRing,
    Menu,
    X,
    Gauge,
    TrendingUp,
    AlertOctagon,
    Activity,
    CheckCircle2,
    ArrowUpRight,
    Zap,
    Sun,
    Moon,
    Globe,
    ChevronDown,
    Video,
    BookOpen,
    Newspaper,
    CalendarDays,
    Download,
    ExternalLink,
  } from 'lucide-vue-next'
  import { recursosApi, type RecursoItem, type RecursosPublicResponse, type TipoRecurso } from '../api/recursos'
  import StatCard from '../components/ui/StatCard.vue'
  import AppFooter from '../components/shared/AppFooter.vue'
  import PricingPlans from '../components/shared/PricingPlans.vue'
  import { useSeo, SITE_URL } from '../utils/seo'
  import { useTheme } from '../utils/theme'
  import { cambiarIdioma } from '../i18n'
  import type { CicloPago, PlanCatalogo } from '../config/planes'

  const { t, locale } = useI18n()
  const router = useRouter()
  const { oscuro, alternarTema } = useTheme()

  type EstadoCodigo = 'open' | 'progress' | 'scheduled' | 'done' | 'partial'
  type PrioridadCodigo = 'high' | 'medium' | 'low'

  const statusLabel = (code: EstadoCodigo): string =>
    ({
      open: t('landing.product.demo.statusOpen'),
      progress: t('landing.product.demo.statusProgress'),
      scheduled: t('landing.product.demo.statusScheduled'),
      done: t('landing.product.demo.statusFinished'),
      partial: t('landing.product.demo.statusPartial'),
    })[code]

  const priorityLabel = (code: PrioridadCodigo): string =>
    ({
      high: t('landing.product.demo.priorityHigh'),
      medium: t('landing.product.demo.priorityMedium'),
      low: t('landing.product.demo.priorityLow'),
    })[code]

  const getPriorityClass = (p: PrioridadCodigo): string =>
    ({
      high: 'bg-orange-100 text-orange-700',
      medium: 'bg-yellow-100 text-yellow-700',
      low: 'bg-green-100 text-green-700',
    })[p]

  const getStatusClass = (s: EstadoCodigo): string =>
    ({
      open: 'bg-blue-100 text-blue-700',
      progress: 'bg-purple-100 text-purple-700',
      scheduled: 'bg-blue-100 text-blue-700',
      done: 'bg-emerald-100 text-emerald-700',
      partial: 'bg-amber-100 text-amber-700',
    })[s]

  useSeo(() => ({
    title:
      locale.value === 'en'
        ? 'coreReports — Maintenance, tickets and technical reports'
        : 'coreReports — Gestión de mantenimiento, tickets y reportes técnicos',
    description: t('landing.hero.lead'),
    path: '/',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'coreReports',
        url: SITE_URL,
        logo: `${SITE_URL}/logo_creport.png`,
        email: 'contacto@corion.mx',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'coreReports',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: t('landing.hero.lead'),
        url: SITE_URL,
        inLanguage: locale.value,
        offers: [
          {
            '@type': 'Offer',
            name: t('landing.pricing.plans.free.name'),
            price: '0',
            priceCurrency: 'MXN',
          },
          {
            '@type': 'Offer',
            name: t('landing.pricing.plans.plan5.name'),
            price: '849',
            priceCurrency: 'MXN',
          },
          {
            '@type': 'Offer',
            name: t('landing.pricing.plans.plan10.name'),
            price: '1499',
            priceCurrency: 'MXN',
          },
          {
            '@type': 'Offer',
            name: t('landing.pricing.plans.plan30.name'),
            price: '4050',
            priceCurrency: 'MXN',
          },
        ],
      },
    ],
  }))

  const cambiarA = (idioma: 'es' | 'en') => cambiarIdioma(idioma)

  const menuOpen = ref(false)
  const headerScrolled = ref(false)
  const scrollProgress = ref(0)

  const onScroll = () => {
    headerScrolled.value = window.scrollY > 12
    const max = document.documentElement.scrollHeight - window.innerHeight
    scrollProgress.value = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0
  }

  const goTo = (id: string) => {
    menuOpen.value = false
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const navLinks = computed(() => [
    { id: 'producto', label: t('landing.nav.product') },
    { id: 'caracteristicas', label: t('landing.nav.features') },
    { id: 'como-funciona', label: t('landing.nav.how') },
    { id: 'precios', label: t('landing.nav.pricing') },
  ])

  const resourcesMenuOpen = ref(false)
  let resourcesCloseTimer: number | null = null
  const openResourcesMenu = () => {
    if (resourcesCloseTimer !== null) {
      window.clearTimeout(resourcesCloseTimer)
      resourcesCloseTimer = null
    }
    resourcesMenuOpen.value = true
  }
  const scheduleCloseResourcesMenu = () => {
    if (resourcesCloseTimer !== null) window.clearTimeout(resourcesCloseTimer)
    resourcesCloseTimer = window.setTimeout(() => {
      resourcesMenuOpen.value = false
      resourcesCloseTimer = null
    }, 220)
  }
  const activeResourceTab = ref<TipoRecurso>('tutorial')
  const recursosData = ref<RecursosPublicResponse>({
    tutoriales: [],
    manuales: [],
    blog: [],
    eventos: [],
  })
  const activeBlogPost = ref<RecursoItem | null>(null)

  const resourceTabs: { key: TipoRecurso; label: string; desc: string }[] = [
    { key: 'tutorial', label: 'Tutoriales', desc: 'Videos paso a paso en YouTube' },
    { key: 'manual', label: 'Manuales', desc: 'Guías descargables para admin y técnicos' },
    { key: 'blog', label: 'Blog', desc: 'Novedades y mejores prácticas' },
    { key: 'evento', label: 'Eventos', desc: 'Webinars, capacitaciones y lanzamientos' },
  ]

  const openResourceTab = (tab: TipoRecurso) => {
    activeResourceTab.value = tab
    resourcesMenuOpen.value = false
    goTo('recursos')
  }

  const youtubeEmbedUrl = (rawUrl?: string | null): string | null => {
    if (!rawUrl) return null
    const m = String(rawUrl).match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
    )
    return m?.[1] ? `https://www.youtube.com/embed/${m[1]}` : null
  }

  onMounted(async () => {
    try {
      const res = await recursosApi.publicList()
      if (res && typeof res === 'object') {
        recursosData.value = {
          tutoriales: Array.isArray(res.tutoriales) ? res.tutoriales : [],
          manuales: Array.isArray(res.manuales) ? res.manuales : [],
          blog: Array.isArray(res.blog) ? res.blog : [],
          eventos: Array.isArray(res.eventos) ? res.eventos : [],
        }
      }
    } catch {
      // Silencioso en landing si aún no hay recursos o sin conexión
    }
  })

  /* ------------------------- Datos de ejemplo ----------------------- */

  const demoTickets = computed(() => [
    {
      id: 1,
      folio: 'TCK-1042',
      subject: t('landing.product.demo.t1'),
      priority: 'high' as PrioridadCodigo,
      status: 'open' as EstadoCodigo,
    },
    {
      id: 2,
      folio: 'TCK-1043',
      subject: t('landing.product.demo.t2'),
      priority: 'medium' as PrioridadCodigo,
      status: 'progress' as EstadoCodigo,
    },
    {
      id: 3,
      folio: 'TCK-1044',
      subject: t('landing.product.demo.t3'),
      priority: 'low' as PrioridadCodigo,
      status: 'open' as EstadoCodigo,
    },
  ])

  const demoServicios = computed(() => [
    {
      id: 1,
      folio: 'SRV-091',
      subject: t('landing.product.demo.s1'),
      date: '19/10 · 09:00',
      status: 'scheduled' as EstadoCodigo,
    },
    {
      id: 2,
      folio: 'SRV-092',
      subject: t('landing.product.demo.s2'),
      date: '21/10 · 11:00',
      status: 'scheduled' as EstadoCodigo,
    },
    {
      id: 3,
      folio: 'SRV-093',
      subject: t('landing.product.demo.s3'),
      date: '24/10 · 16:00',
      status: 'scheduled' as EstadoCodigo,
    },
  ])

  const demoActividad = computed(() => [
    {
      id: 238,
      folio: 'REP-238',
      tipo: t('landing.product.demo.a1'),
      status: 'done' as EstadoCodigo,
      fecha: `${t('landing.product.demo.today')}, 10:24`,
    },
    {
      id: 237,
      folio: 'REP-237',
      tipo: t('landing.product.demo.a2'),
      status: 'partial' as EstadoCodigo,
      fecha: `${t('landing.product.demo.today')}, 08:51`,
    },
    {
      id: 236,
      folio: 'REP-236',
      tipo: t('landing.product.demo.a3'),
      status: 'done' as EstadoCodigo,
      fecha: `${t('landing.product.demo.yesterday')}, 17:40`,
    },
  ])

  const feed = computed(() => [
    { icon: Ticket, text: t('landing.hero.panel.feed1'), tag: 'open' as EstadoCodigo },
    { icon: BellRing, text: t('landing.hero.panel.feed2'), tag: 'scheduled' as EstadoCodigo },
    { icon: CheckCircle2, text: t('landing.hero.panel.feed3'), tag: 'done' as EstadoCodigo },
  ])
  const activeFeed = ref(0)
  let feedTimer: ReturnType<typeof setInterval> | undefined

  /* --------------------------- Gráfica ------------------------------ */

  const chartSeries = [
    { name: 'Tickets', data: [28, 34, 30, 42, 48, 44, 56, 62, 58, 71] },
    { name: 'Reportes', data: [16, 22, 26, 24, 33, 38, 41, 47, 52, 60] },
  ]

  const chartOptions: ApexOptions = {
    chart: {
      type: 'area',
      sparkline: { enabled: true },
      animations: { enabled: true, speed: 900, dynamicAnimation: { speed: 600 } },
      toolbar: { show: false },
      zoom: { enabled: false },
    },
    colors: ['#3b82f6', '#22c55e'],
    stroke: { curve: 'smooth', width: 2.5 },
    fill: {
      type: 'gradient',
      gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.02, stops: [0, 95] },
    },
    dataLabels: { enabled: false },
    grid: { show: false },
    xaxis: { labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
    yaxis: { labels: { show: false } },
    legend: { show: false },
    tooltip: { theme: 'light', x: { show: false } },
  }

  /* ------------------------- Contadores ----------------------------- */

  type Counter = {
    value: number
    display: number
    prefix?: string
    suffix?: string
    key: string
    started: boolean
  }
  const counters = ref<Counter[]>([
    { value: 96, display: 0, suffix: '%', key: 'sla', started: false },
    { value: 42, display: 0, prefix: '-', suffix: '%', key: 'response', started: false },
    { value: 100, display: 0, suffix: '%', key: 'evidence', started: false },
  ])

  const runCounter = (c: Counter) => {
    if (c.started) return
    c.started = true
    const start = performance.now()
    const duration = 1400
    const step = (now: number) => {
      const t2 = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t2, 3)
      c.display = Math.round(c.value * eased)
      if (t2 < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  /* ------------------------- Animaciones ---------------------------- */

  let revealObserver: IntersectionObserver | undefined
  let counterObserver: IntersectionObserver | undefined

  onMounted(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    revealObserver = new IntersectionObserver(
      entries => {
        entries.forEach(e => {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible')
            revealObserver?.unobserve(e.target)
          }
        })
      },
      { threshold: 0.15 }
    )
    document.querySelectorAll('[data-reveal]').forEach(el => revealObserver?.observe(el))

    counterObserver = new IntersectionObserver(
      entries => {
        entries.forEach(e => {
          if (e.isIntersecting) {
            counters.value.forEach(runCounter)
            counterObserver?.disconnect()
          }
        })
      },
      { threshold: 0.4 }
    )
    const statsEl = document.getElementById('stats-band')
    if (statsEl) counterObserver.observe(statsEl)

    feedTimer = setInterval(() => {
      activeFeed.value = (activeFeed.value + 1) % feed.value.length
    }, 3200)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
    revealObserver?.disconnect()
    counterObserver?.disconnect()
    if (feedTimer) clearInterval(feedTimer)
  })

  /* --------------------------- Contenido ---------------------------- */

  const features = computed<{ icon: Component; title: string; text: string }[]>(() => [
    {
      icon: Ticket,
      title: t('landing.features.items.tickets.title'),
      text: t('landing.features.items.tickets.text'),
    },
    {
      icon: CalendarClock,
      title: t('landing.features.items.services.title'),
      text: t('landing.features.items.services.text'),
    },
    {
      icon: FileText,
      title: t('landing.features.items.reports.title'),
      text: t('landing.features.items.reports.text'),
    },
    {
      icon: ChartColumn,
      title: t('landing.features.items.analytics.title'),
      text: t('landing.features.items.analytics.text'),
    },
    {
      icon: Users,
      title: t('landing.features.items.roles.title'),
      text: t('landing.features.items.roles.text'),
    },
    {
      icon: ShieldCheck,
      title: t('landing.features.items.security.title'),
      text: t('landing.features.items.security.text'),
    },
  ])

  const bullets = computed(() => [
    t('landing.how.bullets.b1'),
    t('landing.how.bullets.b2'),
    t('landing.how.bullets.b3'),
    t('landing.how.bullets.b4'),
  ])

  const steps = computed<{ icon: Component; number: string; title: string; text: string }[]>(() => [
    {
      icon: Building2,
      number: '1',
      title: t('landing.how.steps.one.title'),
      text: t('landing.how.steps.one.text'),
    },
    {
      icon: Wrench,
      number: '2',
      title: t('landing.how.steps.two.title'),
      text: t('landing.how.steps.two.text'),
    },
    {
      icon: TrendingUp,
      number: '3',
      title: t('landing.how.steps.three.title'),
      text: t('landing.how.steps.three.text'),
    },
  ])

  const elegirPlan = (payload: { plan: PlanCatalogo; ciclo: CicloPago }) => {
    if (payload.plan.empresarial) {
      window.location.href =
        'mailto:contacto@corion.mx?subject=Solicitud%20de%20plan%20Enterprise%20coreReports'
      return
    }

    router.push({
      name: 'register',
      query: { plan: payload.plan.codigo, ciclo: payload.ciclo },
    })
  }
</script>

<!------------------------------------------------------------------------------------------------------------------>

<template>
  <div class="landing">
    <!-- ============ HEADER ============ -->
    <header class="site-header" :class="{ 'is-scrolled': headerScrolled }">
      <span class="scroll-progress" :style="{ width: scrollProgress + '%' }"></span>

      <div class="container header-inner">
        <a class="brand" href="/" @click.prevent="goTo('top')" aria-label="cReport">
          <img
            src="/logo_creport_nav.png"
            alt="cReport"
            class="brand-logo"
          />
        </a>

        <nav class="nav-desktop">
          <a
            v-for="link in navLinks"
            :key="link.id"
            :href="`#${link.id}`"
            @click.prevent="goTo(link.id)"
          >
            {{ link.label }}
          </a>
          <div
            class="nav-dropdown-wrap"
            @mouseenter="openResourcesMenu"
            @mouseleave="scheduleCloseResourcesMenu"
          >
            <button
              type="button"
              class="nav-dropdown-btn"
              :aria-expanded="resourcesMenuOpen"
              @click="resourcesMenuOpen ? (resourcesMenuOpen = false) : openResourcesMenu()"
            >
              <span>{{ locale === 'en' ? 'Resources' : 'Recursos' }}</span>
              <ChevronDown :size="15" />
            </button>
            <div v-if="resourcesMenuOpen" class="nav-dropdown-menu">
              <button
                v-for="rt in resourceTabs"
                :key="rt.key"
                type="button"
                class="nav-dropdown-item"
                @click="openResourceTab(rt.key)"
              >
                <Video v-if="rt.key === 'tutorial'" :size="16" class="dd-ico" />
                <BookOpen v-else-if="rt.key === 'manual'" :size="16" class="dd-ico" />
                <Newspaper v-else-if="rt.key === 'blog'" :size="16" class="dd-ico" />
                <CalendarDays v-else :size="16" class="dd-ico" />
                <div>
                  <strong>{{ rt.label }}</strong>
                  <small>{{ rt.desc }}</small>
                </div>
              </button>
            </div>
          </div>
        </nav>

        <div class="header-actions">
          <div class="lang-switch" role="group" :aria-label="t('common.language')">
            <Globe :size="15" class="globe" />
            <button type="button" :class="{ active: locale === 'es' }" @click="cambiarA('es')">
              ES
            </button>
            <button type="button" :class="{ active: locale === 'en' }" @click="cambiarA('en')">
              EN
            </button>
          </div>

          <button
            class="icon-btn"
            type="button"
            :aria-label="oscuro ? t('common.themeLight') : t('common.themeDark')"
            :title="oscuro ? t('common.themeLight') : t('common.themeDark')"
            @click="alternarTema"
          >
            <Sun v-if="oscuro" :size="18" />
            <Moon v-else :size="18" />
          </button>

          <router-link class="btn btn-ghost hide-sm" :to="{ name: 'login' }">{{
            t('landing.nav.login')
          }}</router-link>
          <router-link class="btn btn-primary hide-sm" :to="{ name: 'register' }">
            {{ t('landing.nav.start') }} <ArrowRight :size="16" />
          </router-link>
        </div>

        <button
          class="menu-toggle"
          type="button"
          :aria-label="t('landing.nav.menu')"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" :size="24" />
          <Menu v-else :size="24" />
        </button>
      </div>

      <div v-if="menuOpen" class="nav-mobile">
        <a
          v-for="link in navLinks"
          :key="link.id"
          :href="`#${link.id}`"
          @click.prevent="goTo(link.id)"
        >
          {{ link.label }}
        </a>
        <div class="nav-mobile-resources">
          <span class="nav-mobile-label">{{ locale === 'en' ? 'Resources' : 'Recursos' }}</span>
          <button
            v-for="rt in resourceTabs"
            :key="rt.key"
            type="button"
            class="nav-mobile-sub"
            @click="openResourceTab(rt.key)"
          >
            {{ rt.label }}
          </button>
        </div>
        <router-link class="btn btn-ghost" :to="{ name: 'login' }" @click="menuOpen = false">{{
          t('landing.nav.login')
        }}</router-link>
        <router-link class="btn btn-primary" :to="{ name: 'register' }" @click="menuOpen = false">{{
          t('landing.nav.start')
        }}</router-link>
      </div>
    </header>

    <main id="top">
      <!-- ============ HERO ============ -->
      <section class="hero">
        <span class="orb orb-a" aria-hidden="true"></span>
        <span class="orb orb-b" aria-hidden="true"></span>

        <div class="container hero-inner">
          <div class="hero-copy">
            <span class="badge-live">
              <span class="pulse-dot"></span>
              {{ t('landing.hero.badge') }}
            </span>

            <h1>
              {{ t('landing.hero.title') }}
              <span class="grad">{{ t('landing.hero.titleAccent') }}</span>
            </h1>

            <p class="lead">{{ t('landing.hero.lead') }}</p>

            <div class="hero-cta">
              <router-link class="btn btn-primary btn-lg" :to="{ name: 'register' }">
                {{ t('landing.hero.ctaPrimary') }} <ArrowRight :size="18" />
              </router-link>
              <button class="btn btn-outline btn-lg" type="button" @click="goTo('producto')">
                {{ t('landing.hero.ctaSecondary') }} <ArrowUpRight :size="18" />
              </button>
            </div>

            <p class="hero-note">
              <Check :size="15" /> {{ t('landing.hero.note1') }} <Check :size="15" />
              {{ t('landing.hero.note2') }} <Check :size="15" /> {{ t('landing.hero.note3') }}
            </p>

            <div id="stats-band" class="hero-stats">
              <div v-for="c in counters" :key="c.key" class="hero-stat">
                <strong>{{ c.prefix }}{{ c.display }}{{ c.suffix }}</strong>
                <span>{{ t(`landing.hero.stats.${c.key}`) }}</span>
              </div>
            </div>
          </div>

          <!-- ===== Panel tipo dashboard ===== -->
          <div class="live-panel" data-reveal>
            <div class="panel-bar">
              <span class="dot dot-red"></span>
              <span class="dot dot-amber"></span>
              <span class="dot dot-green"></span>
              <span class="panel-title">{{ t('landing.hero.panel.title') }}</span>
              <span class="live-pill"
                ><span class="pulse-dot"></span> {{ t('landing.hero.panel.live') }}</span
              >
            </div>

            <div class="panel-kpis">
              <StatCard
                :title="t('landing.hero.panel.slaCard')"
                value="96%"
                :icon="Gauge"
                :trend="t('landing.hero.panel.slaTrend')"
                trend-color="green"
                color="#eef2ff"
              />
              <StatCard
                :title="t('landing.hero.panel.mttrCard')"
                value="3.2 h"
                :icon="Clock"
                :trend="t('landing.hero.panel.mttrTrend')"
                trend-color="green"
                color="#ecfdf5"
              />
            </div>

            <div class="panel-chart">
              <div class="panel-chart-head">
                <span>{{ t('landing.hero.panel.chartTitle') }}</span>
                <span class="chart-legend">
                  <i class="l-blue"></i>{{ t('landing.hero.panel.tickets') }} <i class="l-green"></i
                  >{{ t('landing.hero.panel.reports') }}
                </span>
              </div>
              <apexchart type="area" height="132" :options="chartOptions" :series="chartSeries" />
            </div>

            <div class="panel-feed">
              <div
                v-for="(f, i) in feed"
                :key="f.text"
                class="feed-row"
                :class="{ active: i === activeFeed }"
              >
                <span class="feed-icon"><component :is="f.icon" :size="16" /></span>
                <span class="feed-text">{{ f.text }}</span>
                <span class="tag" :class="getStatusClass(f.tag)">{{ statusLabel(f.tag) }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ MARQUESINA CLIENTES ============ -->
      <section class="clients-strip" aria-label="Clientes que confían en cReport">
        <div class="clients-marquee-wrap">
          <div class="clients-marquee-track">
            <div v-for="rep in 4" :key="rep" class="clients-marquee-group" :aria-hidden="rep > 1">
              <img src="/clients/veracruz-asur.png" alt="Veracruz ASUR" class="client-wm-logo" />
              <img src="/clients/mta.png" alt="MTA" class="client-wm-logo client-wm-sm" />
              <img src="/clients/merag.png" alt="MERAG Comercial" class="client-wm-logo client-wm-tall" />
              <img src="/clients/fufurucho.png" alt="Fufurucho" class="client-wm-logo" />
            </div>
          </div>
        </div>
      </section>

      <!-- ============ PRODUCTO ============ -->
      <section id="producto" class="section section-soft">
        <div class="container">
          <header class="section-head" data-reveal>
            <span class="eyebrow">{{ t('landing.product.eyebrow') }}</span>
            <h2>{{ t('landing.product.title') }}</h2>
            <p>{{ t('landing.product.lead') }}</p>
          </header>

          <div class="demo-grid">
            <div class="dash-card" data-reveal>
              <div class="card-header border-b-red">
                <AlertOctagon class="text-red-500" :size="20" />
                <h3>{{ t('landing.product.ticketsTitle') }}</h3>
                <span class="badge">{{ demoTickets.length }}</span>
              </div>
              <div class="card-body">
                <div class="list-container">
                  <div v-for="item in demoTickets" :key="item.id" class="list-item">
                    <div class="item-main">
                      <span class="folio">{{ item.folio }}</span>
                      <span class="subject">{{ item.subject }}</span>
                    </div>
                    <div class="item-meta">
                      <span class="tag" :class="getPriorityClass(item.priority)">{{
                        priorityLabel(item.priority)
                      }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="card-footer">
                <span class="card-link"
                  >{{ t('landing.product.ticketsFooter') }} <ArrowRight :size="14"
                /></span>
              </div>
            </div>

            <div class="dash-card" data-reveal>
              <div class="card-header border-b-blue">
                <CalendarClock class="text-blue-500" :size="20" />
                <h3>{{ t('landing.product.servicesTitle') }}</h3>
              </div>
              <div class="card-body">
                <div class="list-container">
                  <div v-for="item in demoServicios" :key="item.id" class="list-item">
                    <div class="item-main">
                      <span class="folio">{{ item.folio }}</span>
                      <span class="subject clamp-1">{{ item.subject }}</span>
                    </div>
                    <div class="item-meta meta-col">
                      <span class="date">{{ item.date }}</span>
                      <span class="tag" :class="getStatusClass(item.status)">{{
                        statusLabel(item.status)
                      }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="card-footer">
                <span class="card-link"
                  >{{ t('landing.product.servicesFooter') }} <BellRing :size="14"
                /></span>
              </div>
            </div>

            <div class="dash-card" data-reveal>
              <div class="card-header border-b-emerald">
                <Activity class="text-emerald-500" :size="20" />
                <h3>{{ t('landing.product.activityTitle') }}</h3>
              </div>
              <div class="card-body">
                <div class="timeline-container">
                  <div v-for="item in demoActividad" :key="item.id" class="timeline-item">
                    <div class="timeline-dot"></div>
                    <div class="timeline-content">
                      <div class="timeline-top">
                        <span class="folio">{{ item.folio }}</span>
                        <span class="date">{{ item.fecha }}</span>
                      </div>
                      <span class="timeline-meta"
                        >{{ t('landing.product.demo.typeLabel') }}: {{ item.tipo }}</span
                      >
                      <span class="timeline-meta"
                        >{{ t('landing.product.demo.statusLabel') }}:
                        {{ statusLabel(item.status) }}</span
                      >
                    </div>
                  </div>
                </div>
              </div>
              <div class="card-footer">
                <span class="card-link"
                  >{{ t('landing.product.activityFooter') }} <ShieldCheck :size="14"
                /></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ CARACTERÍSTICAS ============ -->
      <section id="caracteristicas" class="section">
        <div class="container">
          <header class="section-head" data-reveal>
            <span class="eyebrow">{{ t('landing.features.eyebrow') }}</span>
            <h2>{{ t('landing.features.title') }}</h2>
            <p>{{ t('landing.features.lead') }}</p>
          </header>

          <div class="feature-grid">
            <article v-for="f in features" :key="f.title" class="feature-card" data-reveal>
              <span class="feature-icon"><component :is="f.icon" :size="22" /></span>
              <h3>{{ f.title }}</h3>
              <p>{{ f.text }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- ============ CÓMO FUNCIONA ============ -->
      <section id="como-funciona" class="section section-dark">
        <div class="container">
          <header class="section-head section-head-light" data-reveal>
            <span class="eyebrow eyebrow-light">{{ t('landing.how.eyebrow') }}</span>
            <h2>{{ t('landing.how.title') }}</h2>
            <p>{{ t('landing.how.lead') }}</p>
          </header>

          <div class="steps">
            <article v-for="s in steps" :key="s.number" class="step-card" data-reveal>
              <span class="step-number">{{ s.number }}</span>
              <span class="step-icon"><component :is="s.icon" :size="20" /></span>
              <h3>{{ s.title }}</h3>
              <p>{{ s.text }}</p>
            </article>
          </div>

          <ul class="checklist" data-reveal>
            <li v-for="item in bullets" :key="item">
              <Check :size="18" /> <span>{{ item }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- ============ PRECIOS ============ -->
      <section id="precios" class="section section-pricing">
        <div class="container">
          <header class="section-head section-head-light" data-reveal>
            <span class="eyebrow eyebrow-light">{{ t('landing.pricing.eyebrow') }}</span>
            <h2>{{ t('landing.pricing.title') }}</h2>
            <p>{{ t('landing.pricing.lead') }}</p>
          </header>

          <PricingPlans data-reveal @select="elegirPlan" />

          <p class="pricing-note">{{ t('landing.pricing.note') }}</p>
        </div>
      </section>

      <!-- ============ RECURSOS ============ -->
      <section id="recursos" class="section section-soft">
        <div class="container">
          <header class="section-head">
            <span class="eyebrow">{{ locale === 'en' ? 'Resources' : 'Recursos' }}</span>
            <h2>{{ locale === 'en' ? 'Tutorials, Manuals, Blog & Events' : 'Tutoriales, Manuales, Blog y Eventos' }}</h2>
            <p>
              {{
                locale === 'en'
                  ? 'Everything your team needs to adopt coreReports quickly.'
                  : 'Material oficial para que administradores y técnicos aprovechen coreReports al máximo.'
              }}
            </p>
          </header>

          <div class="recursos-tabs" role="tablist">
            <button
              v-for="rt in resourceTabs"
              :key="rt.key"
              type="button"
              role="tab"
              class="recursos-tab"
              :class="{ active: activeResourceTab === rt.key }"
              @click="activeResourceTab = rt.key"
            >
              <Video v-if="rt.key === 'tutorial'" :size="16" />
              <BookOpen v-else-if="rt.key === 'manual'" :size="16" />
              <Newspaper v-else-if="rt.key === 'blog'" :size="16" />
              <CalendarDays v-else :size="16" />
              <span>{{ rt.label }}</span>
            </button>
          </div>

          <!-- Tutoriales YouTube -->
          <div v-if="activeResourceTab === 'tutorial'" class="recursos-grid">
            <div v-if="recursosData.tutoriales.length === 0" class="recursos-empty">
              Próximamente publicaremos nuevos video tutoriales en YouTube.
            </div>
            <article v-for="item in recursosData.tutoriales" :key="item.id" class="recurso-card">
              <div v-if="youtubeEmbedUrl(item.url)" class="yt-frame-wrap">
                <iframe
                  :src="youtubeEmbedUrl(item.url)!"
                  :title="item.titulo"
                  frameborder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowfullscreen
                ></iframe>
              </div>
              <div class="recurso-body">
                <h3>{{ item.titulo }}</h3>
                <p v-if="item.descripcion">{{ item.descripcion }}</p>
                <a
                  v-if="item.url"
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-outline btn-sm"
                >
                  <ExternalLink :size="15" /> Ver en YouTube
                </a>
              </div>
            </article>
          </div>

          <!-- Manuales -->
          <div v-else-if="activeResourceTab === 'manual'" class="recursos-grid">
            <div v-if="recursosData.manuales.length === 0" class="recursos-empty">
              Aún no hay manuales disponibles en esta sección.
            </div>
            <article v-for="item in recursosData.manuales" :key="item.id" class="recurso-card">
              <div class="recurso-body">
                <span class="recurso-tag"><BookOpen :size="14" /> Manual</span>
                <h3>{{ item.titulo }}</h3>
                <p v-if="item.descripcion">{{ item.descripcion }}</p>
                <small v-if="item.archivo_nombre" class="recurso-file">{{ item.archivo_nombre }}</small>
                <a
                  v-if="item.archivo_url || item.url"
                  :href="(item.archivo_url || item.url)!"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-primary btn-sm"
                >
                  <Download :size="15" /> Descargar manual
                </a>
              </div>
            </article>
          </div>

          <!-- Blog -->
          <div v-else-if="activeResourceTab === 'blog'" class="recursos-grid">
            <div v-if="recursosData.blog.length === 0" class="recursos-empty">
              Próximamente publicaremos artículos en nuestro blog.
            </div>
            <article v-for="item in recursosData.blog" :key="item.id" class="recurso-card">
              <div class="recurso-body">
                <span class="recurso-tag"><Newspaper :size="14" /> Blog</span>
                <h3>{{ item.titulo }}</h3>
                <p v-if="item.descripcion">{{ item.descripcion }}</p>
                <button type="button" class="btn btn-outline btn-sm" @click="activeBlogPost = item">
                  Leer artículo
                </button>
              </div>
            </article>
          </div>

          <!-- Eventos -->
          <div v-else class="recursos-grid">
            <div v-if="recursosData.eventos.length === 0" class="recursos-empty">
              No hay eventos programados por el momento.
            </div>
            <article v-for="item in recursosData.eventos" :key="item.id" class="recurso-card">
              <div class="recurso-body">
                <span class="recurso-tag">
                  <CalendarDays :size="14" />
                  {{ item.fecha_evento ? new Date(item.fecha_evento).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Próximo evento' }}
                </span>
                <h3>{{ item.titulo }}</h3>
                <p v-if="item.lugar_evento" class="recurso-place">{{ item.lugar_evento }}</p>
                <p v-if="item.descripcion">{{ item.descripcion }}</p>
                <a
                  v-if="item.url"
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-primary btn-sm"
                >
                  <ExternalLink :size="15" /> Más información / Registro
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- Modal lectura de artículo Blog -->
      <div v-if="activeBlogPost" class="blog-modal-overlay" @click.self="activeBlogPost = null">
        <div class="blog-modal-card">
          <header class="blog-modal-head">
            <h3>{{ activeBlogPost.titulo }}</h3>
            <button type="button" class="blog-modal-close" @click="activeBlogPost = null">
              <X :size="20" />
            </button>
          </header>
          <div class="blog-modal-body">
            <p v-if="activeBlogPost.descripcion" class="blog-lead">{{ activeBlogPost.descripcion }}</p>
            <div class="blog-content">{{ activeBlogPost.contenido || activeBlogPost.descripcion }}</div>
          </div>
        </div>
      </div>

      <!-- ============ CTA FINAL ============ -->
      <section class="cta-final">
        <div class="container cta-inner">
          <div data-reveal>
            <span class="cta-icon"><Zap :size="22" /></span>
            <h2>{{ t('landing.cta.title') }}</h2>
            <p>{{ t('landing.cta.text') }}</p>
          </div>
          <router-link class="btn btn-light btn-lg" :to="{ name: 'register' }" data-reveal>
            {{ t('landing.cta.button') }} <ArrowRight :size="18" />
          </router-link>
        </div>
      </section>
    </main>

    <!-- ============ FOOTER ============ -->
    <AppFooter />
  </div>
</template>

<!------------------------------------------------------------------------------------------------------------------>

<style scoped>
  .landing {
    --primary: #1e3a8a;
    --primary-dark: #172554;
    --blue: #3b82f6;
    --ink: #0f172a;
    --muted: #64748b;
    --line: #e2e8f0;
    --soft: #f8fafc;
    font-family: 'Inter', sans-serif;
    color: var(--ink);
    background: #fff;
    min-height: 100vh;
    overflow-x: hidden;
    transition:
      background-color 0.25s,
      color 0.25s;
  }

  .container {
    width: 100%;
    max-width: 1140px;
    margin: 0 auto;
    padding: 0 1.5rem;
  }

  h1,
  h2,
  h3 {
    color: var(--ink);
    margin: 0;
    line-height: 1.15;
  }
  p {
    margin: 0;
  }

  /* ---------- Animaciones de entrada ---------- */
  [data-reveal] {
    opacity: 0;
    transform: translateY(20px);
    transition:
      opacity 0.6s ease,
      transform 0.6s ease;
  }
  [data-reveal].is-visible {
    opacity: 1;
    transform: none;
  }

  /* ---------- Botones ---------- */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.65rem 1.15rem;
    border-radius: 8px;
    font-size: 0.92rem;
    font-weight: 600;
    text-decoration: none;
    border: 1px solid transparent;
    cursor: pointer;
    transition:
      background-color 0.2s,
      color 0.2s,
      border-color 0.2s,
      transform 0.15s,
      box-shadow 0.2s;
  }
  .btn:hover {
    transform: translateY(-1px);
  }
  .btn-primary {
    background: var(--primary);
    color: #fff;
    box-shadow: 0 8px 20px -10px rgba(30, 58, 138, 0.8);
  }
  .btn-primary:hover {
    background: var(--primary-dark);
  }
  .btn-outline {
    background: #fff;
    color: var(--primary);
    border-color: #c7d2fe;
  }
  .btn-outline:hover {
    border-color: var(--primary);
    box-shadow: 0 8px 20px -14px rgba(30, 58, 138, 0.6);
  }
  .btn-ghost {
    background: transparent;
    color: var(--ink);
  }
  .btn-ghost:hover {
    background: #f1f5f9;
  }
  .btn-light {
    background: #fff;
    color: var(--primary);
  }
  .btn-lg {
    padding: 0.85rem 1.5rem;
    font-size: 1rem;
  }
  .btn-block {
    width: 100%;
  }

  /* ---------- Header ---------- */
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid transparent;
    transition:
      border-color 0.2s,
      box-shadow 0.2s,
      background-color 0.25s;
  }
  .site-header.is-scrolled {
    border-bottom-color: var(--line);
    box-shadow: 0 6px 18px -12px rgba(15, 23, 42, 0.35);
  }
  .scroll-progress {
    position: absolute;
    top: 0;
    left: 0;
    height: 2px;
    background: linear-gradient(90deg, #1e3a8a, #3b82f6, #22c55e);
    transition: width 0.1s linear;
  }
  .header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    height: 68px;
  }
  .brand {
    text-decoration: none;
    display: inline-flex;
    align-items: center;
  }
  .brand-logo {
    height: 40px;
    width: auto;
    display: block;
    object-fit: contain;
  }
  .nav-desktop {
    display: flex;
    align-items: center;
    gap: 1.4rem;
  }
  .nav-desktop a {
    color: #334155;
    text-decoration: none;
    font-size: 0.9rem;
    font-weight: 500;
    transition: color 0.2s;
  }
  .nav-desktop a:hover {
    color: var(--primary);
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  /* Selector de idioma y tema */
  .lang-switch {
    display: inline-flex;
    align-items: center;
    gap: 0.1rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.15rem 0.3rem;
    background: #fff;
  }
  .lang-switch .globe {
    color: #94a3b8;
    margin: 0 0.2rem;
  }
  .lang-switch button {
    border: none;
    background: transparent;
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 700;
    padding: 0.25rem 0.45rem;
    border-radius: 999px;
    cursor: pointer;
    transition:
      background-color 0.2s,
      color 0.2s;
  }
  .lang-switch button:hover {
    color: var(--primary);
  }
  .lang-switch button.active {
    background: #eef2ff;
    color: var(--primary);
  }
  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 1px solid var(--line);
    background: #fff;
    color: #475569;
    cursor: pointer;
    transition:
      background-color 0.2s,
      color 0.2s,
      border-color 0.2s,
      transform 0.15s;
  }
  .icon-btn:hover {
    color: var(--primary);
    border-color: #c7d2fe;
    transform: translateY(-1px);
  }

  .menu-toggle {
    display: none;
    background: transparent;
    border: none;
    color: var(--ink);
    cursor: pointer;
    padding: 0.25rem;
  }
  .nav-mobile {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1rem 1.5rem 1.5rem;
    border-top: 1px solid var(--line);
    background: #fff;
  }
  .nav-mobile a {
    color: #334155;
    text-decoration: none;
    font-weight: 500;
    padding: 0.4rem 0;
  }

  /* ---------- Hero ---------- */
  .hero {
    position: relative;
    padding: 4.5rem 0 3rem;
    background:
      radial-gradient(900px 420px at 12% -10%, #e0e7ff 0%, rgba(224, 231, 255, 0) 70%),
      radial-gradient(700px 380px at 92% 0%, #eef2ff 0%, rgba(238, 242, 255, 0) 65%);
    overflow: hidden;
  }
  .orb {
    position: absolute;
    border-radius: 50%;
    filter: blur(60px);
    opacity: 0.45;
    pointer-events: none;
    animation: float 12s ease-in-out infinite;
  }
  .orb-a {
    width: 320px;
    height: 320px;
    background: #bfdbfe;
    top: -80px;
    right: 8%;
  }
  .orb-b {
    width: 260px;
    height: 260px;
    background: #bbf7d0;
    bottom: -120px;
    left: -60px;
    animation-delay: -6s;
  }
  @keyframes float {
    0%,
    100% {
      transform: translate3d(0, 0, 0) scale(1);
    }
    50% {
      transform: translate3d(0, -22px, 0) scale(1.06);
    }
  }

  .hero-inner {
    position: relative;
    display: grid;
    grid-template-columns: 1.02fr 0.98fr;
    gap: 3rem;
    align-items: center;
    z-index: 1;
  }
  .badge-live {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    background: #eef2ff;
    color: var(--primary);
    border: 1px solid #c7d2fe;
    border-radius: 999px;
    padding: 0.35rem 0.85rem;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .pulse-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #22c55e;
    box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.55);
    animation: pulse 1.8s infinite;
    display: inline-block;
  }
  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.55);
    }
    70% {
      box-shadow: 0 0 0 9px rgba(34, 197, 94, 0);
    }
    100% {
      box-shadow: 0 0 0 0 rgba(34, 197, 94, 0);
    }
  }

  .hero h1 {
    margin-top: 1.25rem;
    font-size: clamp(2rem, 4vw, 3rem);
    letter-spacing: -0.03em;
  }
  .grad {
    display: block;
    background: linear-gradient(100deg, #1e3a8a 0%, #2563eb 45%, #0ea5e9 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .lead {
    margin-top: 1.1rem;
    color: #475569;
    font-size: 1.05rem;
    line-height: 1.65;
    max-width: 34rem;
  }
  .hero-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.9rem;
  }
  .hero-note {
    margin-top: 1rem;
    color: var(--muted);
    font-size: 0.85rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 0.9rem;
  }
  .hero-note :deep(svg) {
    color: #16a34a;
    vertical-align: -2px;
  }

  .hero-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
    margin-top: 2.5rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--line);
  }
  .hero-stat strong {
    display: block;
    font-size: 1.7rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--primary);
    font-variant-numeric: tabular-nums;
  }
  .hero-stat span {
    color: var(--muted);
    font-size: 0.82rem;
    line-height: 1.4;
  }

  /* ---------- Panel tipo dashboard ---------- */
  .live-panel {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 18px;
    box-shadow: 0 40px 80px -40px rgba(15, 23, 42, 0.45);
    overflow: hidden;
    transition:
      transform 0.35s ease,
      box-shadow 0.35s ease,
      background-color 0.25s;
  }
  .live-panel:hover {
    transform: translateY(-6px) rotate(-0.3deg);
    box-shadow: 0 50px 90px -40px rgba(30, 58, 138, 0.5);
  }
  .panel-bar {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.7rem 0.95rem;
    border-bottom: 1px solid var(--line);
    background: #f8fafc;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
  }
  .dot-red {
    background: #fca5a5;
  }
  .dot-amber {
    background: #fcd34d;
  }
  .dot-green {
    background: #86efac;
  }
  .panel-title {
    margin-left: 0.6rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--muted);
  }
  .live-pill {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.68rem;
    font-weight: 700;
    color: #15803d;
    background: #dcfce7;
    border-radius: 999px;
    padding: 0.18rem 0.55rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .panel-kpis {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    padding: 1rem 1rem 0.25rem;
  }
  .panel-kpis :deep(.stat-card) {
    padding: 1rem;
    border-radius: 10px;
  }
  .panel-kpis :deep(.card-value) {
    font-size: 1.45rem;
  }

  .panel-chart {
    padding: 0.5rem 1rem 0.25rem;
  }
  .panel-chart-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--muted);
    margin-bottom: 0.25rem;
  }
  .chart-legend {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-weight: 500;
  }
  .chart-legend i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    display: inline-block;
    margin-left: 0.35rem;
  }
  .l-blue {
    background: #3b82f6;
  }
  .l-green {
    background: #22c55e;
  }

  .panel-feed {
    padding: 0.35rem 0.75rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .feed-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 0.6rem;
    border-radius: 8px;
    background: #f8fafc;
    border: 1px solid transparent;
    font-size: 0.8rem;
    color: #334155;
    transition:
      background 0.3s,
      border-color 0.3s,
      transform 0.3s;
  }
  .feed-row.active {
    background: #eef2ff;
    border-color: #c7d2fe;
    transform: translateX(2px);
  }
  .feed-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 7px;
    background: #fff;
    color: var(--primary);
    border: 1px solid var(--line);
    flex-shrink: 0;
  }
  .feed-text {
    flex: 1;
    line-height: 1.25;
  }
  .tag {
    font-size: 0.64rem;
    font-weight: 700;
    padding: 0.18rem 0.5rem;
    border-radius: 4px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  /* ---------- Secciones ---------- */
  .section {
    padding: 5rem 0;
  }
  .section-soft {
    background: var(--soft);
  }
  .section-dark {
    background: #0f172a;
  }
  .section-dark h2,
  .section-dark p {
    color: #e2e8f0;
  }
  .section-head {
    max-width: 42rem;
    margin: 0 auto 3rem;
    text-align: center;
  }
  .section-head-light h2 {
    color: #fff;
  }
  .section-head-light p {
    color: #cbd5e1;
  }
  .eyebrow {
    display: inline-block;
    color: var(--primary);
    font-weight: 700;
    font-size: 0.78rem;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    margin-bottom: 0.7rem;
  }
  .eyebrow-light {
    color: #93c5fd;
  }
  .section-head h2,
  .cta-final h2 {
    font-size: clamp(1.6rem, 3vw, 2.25rem);
    letter-spacing: -0.02em;
  }
  .section-head p,
  .cta-final p {
    margin-top: 0.9rem;
    color: var(--muted);
    font-size: 1rem;
    line-height: 1.65;
  }

  /* ---------- Tarjetas del dashboard ---------- */
  .demo-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.5rem;
  }
  .dash-card {
    background: #fff;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition:
      transform 0.3s ease,
      box-shadow 0.3s ease,
      background-color 0.25s;
  }
  .dash-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 24px 48px -28px rgba(15, 23, 42, 0.45);
  }
  .card-header {
    padding: 1.1rem 1.25rem;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }
  .card-header h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #1e293b;
    flex-grow: 1;
  }
  .border-b-red {
    border-bottom: 2px solid #ef4444;
  }
  .border-b-blue {
    border-bottom: 2px solid #3b82f6;
  }
  .border-b-emerald {
    border-bottom: 2px solid #10b981;
  }
  .badge {
    background: #fee2e2;
    color: #b91c1c;
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
  }
  .card-body {
    flex-grow: 1;
  }
  .card-footer {
    padding: 0.8rem 1.25rem;
    border-top: 1px solid #e2e8f0;
    background: #fff;
  }
  .card-link {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.8rem;
    font-weight: 600;
    color: #2563eb;
  }
  .list-container {
    display: flex;
    flex-direction: column;
  }
  .list-item {
    padding: 1rem 1.25rem;
    border-bottom: 1px solid #f1f5f9;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    transition: background 0.2s;
  }
  .list-item:hover {
    background: #f8fafc;
  }
  .list-item:last-child {
    border-bottom: none;
  }
  .item-main {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }
  .folio {
    font-weight: 700;
    font-size: 0.82rem;
    color: #475569;
  }
  .subject {
    font-size: 0.9rem;
    font-weight: 500;
    color: #0f172a;
    line-height: 1.25;
  }
  .clamp-1 {
    display: -webkit-box;
    -webkit-line-clamp: 1;
    line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .item-meta {
    display: flex;
    align-items: center;
  }
  .meta-col {
    flex-direction: column;
    align-items: flex-end;
    gap: 0.3rem;
  }
  .date {
    font-size: 0.72rem;
    font-weight: 600;
    color: #64748b;
    white-space: nowrap;
  }
  .timeline-container {
    padding: 1.1rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .timeline-item {
    display: flex;
    gap: 0.8rem;
    position: relative;
  }
  .timeline-item::before {
    content: '';
    position: absolute;
    left: 5px;
    top: 18px;
    bottom: -18px;
    width: 2px;
    background: #e2e8f0;
  }
  .timeline-item:last-child::before {
    display: none;
  }
  .timeline-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #10b981;
    margin-top: 5px;
    z-index: 1;
    border: 2px solid #fff;
    box-shadow: 0 0 0 2px #10b981;
    flex-shrink: 0;
  }
  .timeline-content {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    padding: 0.7rem 0.8rem;
    border-radius: 8px;
    flex-grow: 1;
  }
  .timeline-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }
  .timeline-meta {
    display: block;
    font-size: 0.74rem;
    color: #64748b;
    margin-top: 0.15rem;
  }

  /* ---------- Características ---------- */
  .feature-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.25rem;
  }
  .feature-card {
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 1.5rem;
    background: #fff;
    transition:
      border-color 0.25s,
      transform 0.25s,
      box-shadow 0.25s,
      background-color 0.25s;
  }
  .feature-card:hover {
    border-color: #c7d2fe;
    transform: translateY(-3px);
    box-shadow: 0 20px 40px -28px rgba(30, 58, 138, 0.5);
  }
  .feature-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 10px;
    background: #eef2ff;
    color: var(--primary);
    margin-bottom: 1rem;
  }
  .feature-card h3 {
    font-size: 1.05rem;
    margin-bottom: 0.5rem;
  }
  .feature-card p {
    color: var(--muted);
    font-size: 0.92rem;
    line-height: 1.6;
  }

  /* ---------- Cómo funciona ---------- */
  .steps {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.25rem;
  }
  .step-card {
    position: relative;
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 12px;
    padding: 2rem 1.5rem 1.5rem;
    background: rgba(255, 255, 255, 0.04);
    transition:
      transform 0.25s,
      background 0.25s;
  }
  .step-card:hover {
    transform: translateY(-3px);
    background: rgba(255, 255, 255, 0.07);
  }
  .step-number {
    position: absolute;
    top: -16px;
    left: 1.5rem;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--blue);
    color: #fff;
    font-weight: 700;
    font-size: 0.9rem;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8px 16px -8px rgba(59, 130, 246, 0.9);
  }
  .step-icon {
    color: #93c5fd;
    display: inline-flex;
    margin-bottom: 0.75rem;
  }
  .step-card h3 {
    font-size: 1.05rem;
    margin-bottom: 0.5rem;
    color: #fff;
  }
  .step-card p {
    color: #94a3b8;
    font-size: 0.92rem;
    line-height: 1.6;
  }

  .checklist {
    list-style: none;
    margin: 2.5rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.85rem;
  }
  .checklist li {
    display: flex;
    align-items: flex-start;
    gap: 0.7rem;
    color: #e2e8f0;
    font-size: 0.92rem;
    line-height: 1.5;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 10px;
    padding: 0.8rem 1rem;
  }
  .checklist li :deep(svg) {
    color: #4ade80;
    flex-shrink: 0;
    margin-top: 2px;
  }

  .nav-dropdown-wrap {
    position: relative;
  }
  .nav-dropdown-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: transparent;
    border: 0;
    color: #334155;
    font-family: inherit;
    font-size: 0.9rem;
    font-weight: 500;
    line-height: inherit;
    cursor: pointer;
    padding: 0.35rem 0;
    transition: color 0.2s;
  }
  .nav-dropdown-btn:hover {
    color: var(--primary);
  }
  .nav-dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    min-width: 260px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    box-shadow: 0 18px 38px -12px rgba(15, 23, 42, 0.22);
    padding: 0.45rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    z-index: 90;
  }
  .nav-dropdown-menu::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: -10px;
    height: 12px;
  }
  .nav-dropdown-item {
    display: flex;
    align-items: flex-start;
    gap: 0.65rem;
    width: 100%;
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 8px;
    padding: 0.55rem 0.7rem;
    cursor: pointer;
    color: #0f172a;
  }
  .nav-dropdown-item:hover {
    background: #eff6ff;
  }
  .nav-dropdown-item .dd-ico {
    color: #2563eb;
    margin-top: 2px;
    flex-shrink: 0;
  }
  .nav-dropdown-item strong {
    display: block;
    font-size: 0.88rem;
  }
  .nav-dropdown-item small {
    display: block;
    font-size: 0.75rem;
    color: #64748b;
  }
  .nav-mobile-resources {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.35rem 0;
    border-top: 1px solid #e2e8f0;
    border-bottom: 1px solid #e2e8f0;
  }
  .nav-mobile-label {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: #64748b;
  }
  .nav-mobile-sub {
    text-align: left;
    background: transparent;
    border: 0;
    padding: 0.35rem 0.5rem;
    font: inherit;
    font-size: 0.9rem;
    color: inherit;
    cursor: pointer;
  }
  .recursos-tabs {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-bottom: 1.75rem;
  }
  .recursos-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.6rem 1.1rem;
    border-radius: 999px;
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #334155;
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .recursos-tab.active {
    background: #1e3a8a;
    border-color: #1e3a8a;
    color: #fff;
  }
  .recursos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 1.25rem;
  }
  .recursos-empty {
    grid-column: 1 / -1;
    text-align: center;
    padding: 2rem;
    background: #fff;
    border: 1px dashed #cbd5e1;
    border-radius: 12px;
    color: #64748b;
  }
  .recurso-card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 6px 20px -12px rgba(15, 23, 42, 0.15);
  }
  .yt-frame-wrap {
    position: relative;
    padding-top: 56.25%;
    background: #0f172a;
  }
  .yt-frame-wrap iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .recurso-body {
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    flex: 1;
  }
  .recurso-body h3 {
    margin: 0;
    font-size: 1.05rem;
    color: #0f172a;
  }
  .recurso-body p {
    margin: 0;
    font-size: 0.88rem;
    color: #475569;
    line-height: 1.5;
  }
  .recurso-tag {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.75rem;
    font-weight: 700;
    color: #1d4ed8;
    background: #eff6ff;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    width: fit-content;
  }
  .recurso-file, .recurso-place {
    font-size: 0.8rem;
    color: #64748b;
  }
  .btn-sm {
    margin-top: auto;
    align-self: flex-start;
    padding: 0.45rem 0.9rem;
    font-size: 0.84rem;
  }
  .blog-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    z-index: 120;
  }
  .blog-modal-card {
    background: #fff;
    border-radius: 14px;
    max-width: 720px;
    width: 100%;
    max-height: 85vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .blog-modal-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.25rem;
    border-bottom: 1px solid #e2e8f0;
  }
  .blog-modal-head h3 {
    margin: 0;
    font-size: 1.15rem;
    color: #0f172a;
  }
  .blog-modal-close {
    background: none;
    border: 0;
    cursor: pointer;
    color: #64748b;
  }
  .blog-modal-body {
    padding: 1.25rem;
    overflow-y: auto;
  }
  .blog-lead {
    font-weight: 600;
    color: #334155;
    margin-top: 0;
  }
  .blog-content {
    white-space: pre-wrap;
    color: #1e293b;
    line-height: 1.65;
  }

  /* ---------- Precios ---------- */
  .section-pricing {
    background: #0b1220;
  }
  .pricing-note {
    text-align: center;
    color: #94a3b8;
    font-size: 0.85rem;
    margin-top: 2rem;
  }

  /* ---------- CTA final ---------- */
  .cta-final {
    background: linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%);
    padding: 4rem 0;
    position: relative;
    overflow: hidden;
  }
  .cta-final::after {
    content: '';
    position: absolute;
    width: 420px;
    height: 420px;
    right: -120px;
    top: -160px;
    background: radial-gradient(circle, rgba(59, 130, 246, 0.35), transparent 70%);
    pointer-events: none;
  }
  .cta-inner {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2rem;
    flex-wrap: wrap;
    z-index: 1;
  }
  .cta-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.12);
    color: #bfdbfe;
    margin-bottom: 0.9rem;
  }
  .cta-final h2,
  .cta-final p {
    color: #fff;
  }
  .cta-final p {
    color: #cbd5e1;
  }

  /* ---------- Responsive ---------- */
  @media (max-width: 980px) {
    .hero-inner {
      grid-template-columns: 1fr;
    }
    .live-panel {
      order: 2;
    }
    .demo-grid {
      grid-template-columns: repeat(2, 1fr);
    }
    .feature-grid,
    .steps {
      grid-template-columns: repeat(2, 1fr);
    }
    .nav-desktop {
      display: none;
    }
  }
  @media (max-width: 768px) {
    .hide-sm {
      display: none;
    }
    .menu-toggle {
      display: inline-flex;
    }
    .hero {
      padding: 3rem 0 2rem;
    }
    .hero-stats {
      grid-template-columns: 1fr;
      gap: 0.9rem;
    }
    .section {
      padding: 3.5rem 0;
    }
    .cta-inner {
      flex-direction: column;
      align-items: flex-start;
    }
    .checklist {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 620px) {
    .demo-grid,
    .feature-grid,
    .steps {
      grid-template-columns: 1fr;
    }
    .panel-kpis {
      grid-template-columns: 1fr;
    }
    .lang-switch .globe {
      display: none;
    }
  }

  /* ---------- Modo oscuro ---------- */
  html.theme-dark .landing {
    background: #0b1220;
    color: #e2e8f0;
  }
  html.theme-dark .site-header {
    background: rgba(11, 18, 32, 0.94);
    border-bottom-color: #1e293b;
  }
  html.theme-dark .brand-logo {
    background: rgba(255, 255, 255, 0.94);
    padding: 4px 10px;
    border-radius: 10px;
  }
  html.theme-dark .nav-desktop a,
  html.theme-dark .nav-desktop .nav-dropdown-btn {
    color: #cbd5e1;
  }
  html.theme-dark .nav-desktop a:hover,
  html.theme-dark .nav-desktop .nav-dropdown-btn:hover {
    color: #fff;
  }
  html.theme-dark .nav-mobile {
    background: #0b1220;
    border-color: #1e293b;
  }
  html.theme-dark .nav-mobile a {
    color: #cbd5e1;
  }
  html.theme-dark .lang-switch {
    background: #111a2e;
    border-color: #1e293b;
  }
  html.theme-dark .lang-switch button {
    color: #94a3b8;
  }
  html.theme-dark .lang-switch button.active {
    background: #172554;
    color: #bfdbfe;
  }
  html.theme-dark .icon-btn {
    background: #111a2e;
    border-color: #1e293b;
    color: #cbd5e1;
  }
  html.theme-dark .icon-btn:hover {
    color: #fff;
    border-color: #1d4ed8;
  }
  html.theme-dark .menu-toggle {
    color: #e2e8f0;
  }
  html.theme-dark .hero {
    background:
      radial-gradient(900px 420px at 12% -10%, #172554 0%, rgba(23, 37, 84, 0) 70%),
      radial-gradient(700px 380px at 92% 0%, #0f172a 0%, rgba(15, 23, 42, 0) 65%);
  }

  /* ---------- Marquesina discreta de clientes ---------- */
  .clients-strip {
    background: #e9edf3;
    border-top: 1px solid #d8e0ea;
    border-bottom: 1px solid #d8e0ea;
    padding: 0.9rem 0;
    overflow: hidden;
  }
  .clients-marquee-wrap {
    position: relative;
    width: 100%;
    overflow: hidden;
    -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%);
    mask-image: linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%);
  }
  .clients-marquee-track {
    display: flex;
    width: max-content;
    animation: clients-marquee-scroll 30s linear infinite;
  }
  .clients-strip:hover .clients-marquee-track {
    animation-play-state: paused;
  }
  .clients-marquee-group {
    display: flex;
    align-items: center;
    gap: 4rem;
    padding-right: 4rem;
  }
  .client-wm-logo {
    height: 26px;
    width: auto;
    max-width: 150px;
    object-fit: contain;
    filter: grayscale(100%) contrast(1.1);
    opacity: 0.42;
    transition: opacity 0.25s ease;
    user-select: none;
    pointer-events: auto;
  }
  .client-wm-logo.client-wm-sm {
    height: 22px;
  }
  .client-wm-logo.client-wm-tall {
    height: 32px;
  }
  .client-wm-logo:hover {
    opacity: 0.72;
  }
  @keyframes clients-marquee-scroll {
    0% {
      transform: translateX(0);
    }
    100% {
      transform: translateX(-50%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .clients-marquee-track {
      animation: none;
    }
  }
  html.theme-dark .orb-a {
    background: #1d4ed8;
    opacity: 0.3;
  }
  html.theme-dark .orb-b {
    background: #065f46;
    opacity: 0.3;
  }
  html.theme-dark .badge-live {
    background: #172554;
    border-color: #1d4ed8;
    color: #bfdbfe;
  }
  html.theme-dark h1,
  html.theme-dark h2,
  html.theme-dark h3 {
    color: #f1f5f9;
  }
  html.theme-dark .blog-modal-head h3 {
    color: #0f172a;
  }
  html.theme-dark .lead,
  html.theme-dark .hero-note {
    color: #94a3b8;
  }
  html.theme-dark .hero-stats {
    border-color: #1e293b;
  }
  html.theme-dark .hero-stat strong {
    color: #93c5fd;
  }
  html.theme-dark .hero-stat span {
    color: #94a3b8;
  }
  html.theme-dark .btn-outline {
    background: #111a2e;
    color: #bfdbfe;
    border-color: #1e293b;
  }
  html.theme-dark .btn-outline:hover {
    border-color: #1d4ed8;
  }
  html.theme-dark .btn-ghost {
    color: #e2e8f0;
  }
  html.theme-dark .btn-ghost:hover {
    background: #1e293b;
  }
  html.theme-dark .live-panel {
    background: #111a2e;
    border-color: #1e293b;
  }
  html.theme-dark .panel-bar {
    background: #0f172a;
    border-color: #1e293b;
  }
  html.theme-dark .panel-title {
    color: #94a3b8;
  }
  html.theme-dark .feed-row {
    background: #0f172a;
    color: #cbd5e1;
  }
  html.theme-dark .feed-row.active {
    background: #172554;
    border-color: #1d4ed8;
  }
  html.theme-dark .feed-icon {
    background: #111a2e;
    border-color: #1e293b;
    color: #93c5fd;
  }
  html.theme-dark .panel-kpis :deep(.stat-card) {
    background: #0f172a;
    border-color: #1e293b;
  }
  html.theme-dark .panel-kpis :deep(.card-title) {
    color: #94a3b8;
  }
  html.theme-dark .panel-kpis :deep(.card-value) {
    color: #f1f5f9;
  }
  html.theme-dark .section-soft {
    background: #0f172a;
  }
  html.theme-dark .section-head p {
    color: #94a3b8;
  }
  html.theme-dark .dash-card {
    background: #111a2e;
    border-color: #1e293b;
  }
  html.theme-dark .card-header {
    background: #0f172a;
    border-color: #1e293b;
  }
  html.theme-dark .card-header h3 {
    color: #e2e8f0;
  }
  html.theme-dark .list-item {
    border-color: #1e293b;
  }
  html.theme-dark .list-item:hover {
    background: #16233c;
  }
  html.theme-dark .subject {
    color: #e2e8f0;
  }
  html.theme-dark .folio {
    color: #94a3b8;
  }
  html.theme-dark .date {
    color: #94a3b8;
  }
  html.theme-dark .card-footer {
    background: #111a2e;
    border-color: #1e293b;
  }
  html.theme-dark .card-link {
    color: #93c5fd;
  }
  html.theme-dark .timeline-content {
    background: #0f172a;
    border-color: #1e293b;
  }
  html.theme-dark .timeline-meta {
    color: #94a3b8;
  }
  html.theme-dark .timeline-item::before {
    background: #1e293b;
  }
  html.theme-dark .timeline-dot {
    border-color: #111a2e;
  }
  html.theme-dark .feature-card {
    background: #111a2e;
    border-color: #1e293b;
  }
  html.theme-dark .feature-card p {
    color: #94a3b8;
  }
  html.theme-dark .feature-icon {
    background: #172554;
    color: #93c5fd;
  }
  html.theme-dark .pricing-note {
    color: #94a3b8;
  }
</style>
