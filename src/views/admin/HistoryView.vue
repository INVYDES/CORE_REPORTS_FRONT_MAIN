<script setup lang="ts">
  import { ref, computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useAuthStore } from '../../stores/authStore'
  import { storeToRefs } from 'pinia'
  import client from '../../api/client'
  import { getAllPages } from '../../api/paginate'
  import { stripUtcSuffix, utcALocal } from '../../utils/reportMeta'
  import { onMounted } from 'vue'
  import {
    ChevronLeft,
    ChevronRight,
    CalendarClock,
    Ticket,
    CheckCircle2,
    CalendarDays,
    Download,
    FileCode2,
    X,
  } from 'lucide-vue-next'
  import { useToast } from 'vue-toastification'
  import {
    buildHistoryMsProjectXml,
    downloadXmlFile,
    type MsProjectExportItem,
  } from '../../utils/msProjectXml'

  const router = useRouter()
  const toast = useToast()
  const authStore = useAuthStore()
  const { currentUser } = storeToRefs(authStore)

  const idDep =
    (currentUser.value as any)?.idDependencia ?? (currentUser.value as any)?.dependencia_id
  const rawTickets = ref<any[]>([])
  const rawServices = ref<any[]>([])
  const rawReportes = ref<any[]>([])
  const rawUsers = ref<any[]>([])
  onMounted(async () => {
    try {
      const [tRes, sRes, rRes, uRes] = await Promise.all([
        getAllPages('/tickets').catch(() => ({ data: [] })),
        getAllPages('/servicios').catch(() => ({ data: [] })),
        getAllPages('/reportes').catch(() => ({ data: [] })),
        client
          .get('/tecnicos')
          .then(r => r.data)
          .catch(() => ({ data: [] })),
      ])
      rawTickets.value = tRes.data || tRes || []
      rawServices.value = sRes.data || sRes || []
      rawReportes.value = rRes.data || rRes || []
      rawUsers.value = uRes.data || uRes || []
    } catch {}
  })

  // State for calendar
  const currentDate = ref(new Date()) // Currently displayed month
  const today = new Date() // Today's actual date

  // State for selection
  const selectedDate = ref<Date>(today)
  const activeCategory = ref<'Cerradas' | 'Servicios' | 'Tickets'>('Cerradas')

  // Month navigation
  const prevMonth = () => {
    currentDate.value = new Date(
      currentDate.value.getFullYear(),
      currentDate.value.getMonth() - 1,
      1
    )
  }
  const nextMonth = () => {
    currentDate.value = new Date(
      currentDate.value.getFullYear(),
      currentDate.value.getMonth() + 1,
      1
    )
  }
  const goToToday = () => {
    currentDate.value = new Date()
    selectedDate.value = new Date()
  }

  const monthNames = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ]
  const currentMonthName = computed(() => monthNames[currentDate.value.getMonth()])
  const currentYear = computed(() => currentDate.value.getFullYear())

  const selectDate = (date: Date) => {
    selectedDate.value = date
  }

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    )
  }

  // Generate calendar grid
  const daysInMonth = computed(() => {
    const year = currentDate.value.getFullYear()
    const month = currentDate.value.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)

    const days = []

    // Add padding days from previous month to align first day to Monday
    let firstDayIndex = firstDay.getDay() - 1
    if (firstDayIndex === -1) firstDayIndex = 6 // Sunday is 6

    for (let i = 0; i < firstDayIndex; i++) {
      days.push({ date: new Date(year, month, -firstDayIndex + i + 1), isCurrentMonth: false })
    }

    // Add days of current month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push({ date: new Date(year, month, i), isCurrentMonth: true })
    }

    // Add padding days for next month to complete the grid (up to 42 days)
    const remainingDays = 42 - days.length
    for (let i = 1; i <= remainingDays; i++) {
      days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false })
    }

    return days
  })

  // Define items format
  interface HistoryItem {
    id: number
    folio: string
    worker: string
    description: string
    status: string
    type: 'Servicio' | 'Ticket'
    isClosed: boolean
    route: string
    dateStr: string // YYYY-MM-DD
    startDateStr?: string
    endDateStr?: string
  }

  const expandDateRange = (startStr: string, endStr: string): string[] => {
    const isIsoDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)
    const s = isIsoDay(startStr) ? startStr : ''
    const e = isIsoDay(endStr) ? endStr : ''
    if (!s && !e) return []
    if (!s) return [e]
    if (!e || s >= e) return [s]

    const [sy, sm, sd] = s.split('-').map(Number)
    const [ey, em, ed] = e.split('-').map(Number)
    let cur = Date.UTC(sy!, sm! - 1, sd!)
    const end = Date.UTC(ey!, em! - 1, ed!)
    const days: string[] = []
    const maxDays = 366
    while (cur <= end && days.length < maxDays) {
      const dt = new Date(cur)
      const y = dt.getUTCFullYear()
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
      const d = String(dt.getUTCDate()).padStart(2, '0')
      days.push(`${y}-${m}-${d}`)
      cur += 86400000
    }
    return days
  }

  const findUserName = (idOrName: any) => {
    if (!idOrName) return 'Sin asignar'
    if (typeof idOrName === 'string' && isNaN(Number(idOrName))) return idOrName
    const u = rawUsers.value.find(
      (x: any) => Number(x.id ?? x.idUsuario) === Number(idOrName)
    )
    return u ? `${u.nombre} ${u.apellidos || ''}`.trim() : 'Sin asignar'
  }

  // Solo técnicos y auxiliares activos en el selector de filtro (archivados se agrupan en "Otros técnicos")
  const filterableTechnicians = computed(() =>
    rawUsers.value.filter((u: any) => Number(u.rol) === 3 || Number(u.rol) === 5)
  )

  const activeTechIds = computed(
    () => new Set(filterableTechnicians.value.map((u: any) => Number(u.id ?? u.idUsuario)))
  )

  const adminUserIds = computed(
    () =>
      new Set(
        rawUsers.value
          .filter((u: any) => [1, 2, 4].includes(Number(u.rol)))
          .map((u: any) => Number(u.id ?? u.idUsuario))
      )
  )

  const isArchivedHistoryUser = (uid: any, userObj?: any): boolean => {
    const id = Number(uid)
    if (!id) return false
    const rol = userObj?.rol !== undefined ? Number(userObj.rol) : null
    if (rol === 1 || rol === 2 || rol === 4) return false
    if (adminUserIds.value.has(id)) return false
    return Boolean(userObj?.deleted_at) || !activeTechIds.value.has(id)
  }

  const hasArchivedInHistory = computed(() => {
    const inTickets = rawTickets.value.some((t: any) =>
      isArchivedHistoryUser(t.usuario_asignado_id, t.asignado)
    )
    const inServices = rawServices.value.some((s: any) =>
      isArchivedHistoryUser(s.usuario_asignado_id, s.asignado)
    )
    const inReports = rawReportes.value.some((r: any) =>
      isArchivedHistoryUser(r.creado_por ?? r.creadoPor, r.creador)
    )
    return inTickets || inServices || inReports
  })

  // Filtro de usuario para Admins: por defecto toda la empresa o un técnico específico.
  const workerFilter = ref<string>('all')

  const isFilteringOtrosTecnicos = computed(
    () => currentUser.value?.rol !== 3 && currentUser.value?.rol !== 5 && workerFilter.value === 'otros_tecnicos'
  )

  const targetUserId = computed<number | null>(() => {
    const uid = Number((currentUser.value as any)?.id ?? (currentUser.value as any)?.idUsuario)
    if (currentUser.value?.rol === 3 || currentUser.value?.rol === 5) return uid
    if (workerFilter.value === 'all' || workerFilter.value === 'otros_tecnicos' || !workerFilter.value) {
      return null
    }
    const parsed = Number(workerFilter.value)
    return isNaN(parsed) ? null : parsed
  })

  const humanStatusLabel = (raw?: string | null) => {
    const key = String(raw || '')
      .trim()
      .toLowerCase()
    const map: Record<string, string> = {
      abierto: 'Abierto',
      en_proceso: 'En Proceso',
      'en proceso': 'En Proceso',
      resuelto: 'Resuelto',
      cerrado: 'Cerrado',
      programado: 'Programado',
      realizado: 'Realizado',
      vencido: 'Vencido',
      parcial: 'Trabajo Parcial',
      'abierto / trabajo parcial': 'Trabajo Parcial',
      finalizado: 'Finalizado',
      'cerrado / trabajo finalizado': 'Finalizado',
      descartado: 'Descartado',
    }
    return map[key] || String(raw || 'En Proceso')
  }

  // Filter and map all data globally for this user's enterprise
  const allTickets = computed<HistoryItem[]>(() => {
    const filterUid = targetUserId.value
    return rawTickets.value
      .filter((t: any) => {
        const dep = t.dependencia_id ?? t.idDependencia
        if (dep !== undefined && idDep !== undefined && dep !== idDep) return false
        if (isFilteringOtrosTecnicos.value) {
          return isArchivedHistoryUser(t.usuario_asignado_id, t.asignado)
        }
        if (filterUid !== null) {
          return Number(t.usuario_asignado_id) === filterUid
        }
        return true
      })
      .map(t => {
        const tid = Number(t.id ?? t.idTicket)
        const finalReport = rawReportes.value.find(
          (r: any) =>
            Number(r.ticket_id) === tid &&
            String(r.estatus || '').toLowerCase() === 'finalizado'
        )
        const hasFinalizadoReport = !!finalReport
        const rawEst = String(t.estatus || '').toLowerCase()
        const isClosed =
          hasFinalizadoReport || ['resuelto', 'cerrado', 'finalizado'].includes(rawEst)
        const effectiveStatus = hasFinalizadoReport
          ? 'Resuelto'
          : humanStatusLabel(t.estatus)
        const closedDateRaw =
          t.fecha_cierre ||
          finalReport?.fecha_inicio ||
          finalReport?.fechaElaboracion ||
          t.fecha_atencion ||
          t.fecha_solicitud ||
          t.fechaSolicitud
        const openDateRaw = t.fecha_solicitud || t.fechaSolicitud
        const chosenRaw = isClosed ? closedDateRaw : openDateRaw
        return {
          id: tid,
          folio: t.folio,
          worker:
            (t.asignado
              ? `${t.asignado.nombre || ''} ${t.asignado.apellidos || ''}`.trim()
              : '') ||
            t.atendio ||
            (t.usuario_asignado_id ? findUserName(t.usuario_asignado_id) : t.solicitante || ''),
          description: t.asunto || t.descripcion || 'Sin asunto',
          status: effectiveStatus,
          type: 'Ticket' as const,
          isClosed,
          route: 'ticket-detail',
          dateStr: (chosenRaw
            ? stripUtcSuffix(String(chosenRaw))
            : utcALocal(t.created_at)
          ).slice(0, 10),
        }
      })
      .filter(t => t.dateStr)
  })

  const allServices = computed<HistoryItem[]>(() => {
    const filterUid = targetUserId.value
    const items: HistoryItem[] = []
    for (const s of rawServices.value) {
      const dep = s.dependencia_id ?? s.idDependencia
      if (dep !== undefined && idDep !== undefined && dep !== idDep) continue
      if (isFilteringOtrosTecnicos.value) {
        if (!isArchivedHistoryUser(s.usuario_asignado_id, s.asignado)) continue
      } else if (filterUid !== null) {
        if (Number(s.usuario_asignado_id) !== filterUid) continue
      }

      const sid = Number(s.id ?? s.idServicio)
      const hasFinalizadoReport = rawReportes.value.some(
        (r: any) =>
          Number(r.servicio_id) === sid &&
          String(r.estatus || '').toLowerCase() === 'finalizado'
      )
      const rawEst = String(s.estatus || '').toLowerCase()
      const isClosed =
        hasFinalizadoReport || ['realizado', 'finalizado', 'completado', 'cerrado'].includes(rawEst)
      const effectiveStatus = hasFinalizadoReport
        ? 'Realizado'
        : humanStatusLabel(s.estatus)

      const startRaw = s.fecha_asignacion || s.fechaAsignacion
      const endRaw = s.fecha_vencimiento || s.fechaVencimiento
      const startDay = startRaw ? stripUtcSuffix(String(startRaw)).slice(0, 10) : ''
      const endDay = endRaw ? stripUtcSuffix(String(endRaw)).slice(0, 10) : ''
      const fallbackDay = utcALocal(s.created_at).slice(0, 10)
      const dayList =
        startDay || endDay
          ? expandDateRange(startDay || endDay, endDay || startDay)
          : fallbackDay
            ? [fallbackDay]
            : []

      const workerName =
        (s.asignado
          ? `${s.asignado.nombre || ''} ${s.asignado.apellidos || ''}`.trim()
          : '') ||
        s.asignadoA ||
        findUserName(s.usuario_asignado_id)

      const startStr = dayList[0] || ''
      const endStr = dayList[dayList.length - 1] || startStr

      for (const dStr of dayList) {
        items.push({
          id: sid,
          folio: s.folio,
          worker: workerName,
          description: s.asunto || s.descripcion || 'Servicio programado',
          status: effectiveStatus,
          type: 'Servicio' as const,
          isClosed,
          route: 'service-detail',
          dateStr: dStr,
          startDateStr: startStr,
          endDateStr: endStr,
        })
      }
    }
    return items
  })

  const openServices = computed(() => allServices.value.filter(s => !s.isClosed))
  const openTickets = computed(() => allTickets.value.filter(t => !t.isClosed))
  const closedActivities = computed(() => [
    ...allServices.value.filter(s => s.isClosed),
    ...allTickets.value.filter(t => t.isClosed),
  ])

  const allItems = computed(() => [...allTickets.value, ...allServices.value])

  // Build a map for fast lookup by YYYY-MM-DD
  const itemsByDate = computed(() => {
    const map = new Map<
      string,
      { closed: number; closedServices: number; closedTickets: number; services: number; tickets: number }
    >()
    allItems.value.forEach(item => {
      if (!map.has(item.dateStr)) {
        map.set(item.dateStr, {
          closed: 0,
          closedServices: 0,
          closedTickets: 0,
          services: 0,
          tickets: 0,
        })
      }
      const counts = map.get(item.dateStr)!
      if (item.isClosed) {
        counts.closed++
        if (item.type === 'Servicio') counts.closedServices++
        if (item.type === 'Ticket') counts.closedTickets++
      } else {
        if (item.type === 'Servicio') counts.services++
        if (item.type === 'Ticket') counts.tickets++
      }
    })
    return map
  })

  const getCountsForDate = (date: Date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const key = `${year}-${month}-${day}`

    return (
      itemsByDate.value.get(key) || {
        closed: 0,
        closedServices: 0,
        closedTickets: 0,
        services: 0,
        tickets: 0,
      }
    )
  }

  const selectedDateCounts = computed(() => {
    if (!selectedDate.value) {
      return { closed: 0, closedServices: 0, closedTickets: 0, services: 0, tickets: 0 }
    }
    return getCountsForDate(selectedDate.value)
  })

  const displayDateStr = computed(() => {
    if (!selectedDate.value) return ''
    const date = selectedDate.value
    return `${date.getDate()} de ${monthNames[date.getMonth()]} de ${date.getFullYear()}`
  })

  const filteredList = computed(() => {
    if (!selectedDate.value) return []
    const date = selectedDate.value
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const key = `${year}-${month}-${day}`

    if (activeCategory.value === 'Cerradas') {
      return closedActivities.value.filter(i => i.dateStr === key)
    }
    if (activeCategory.value === 'Servicios') {
      return openServices.value.filter(i => i.dateStr === key)
    }
    return openTickets.value.filter(i => i.dateStr === key)
  })

  const navigateTo = (routeName: string, id: number) => {
    router.push({ name: routeName, params: { id } })
  }

  const getStatusClass = (status: string) => {
    const s = String(status || '').toLowerCase()
    if (s.includes('abierto') || s.includes('programado')) return 'bg-blue-100 text-blue-700'
    if (s.includes('proceso') || s.includes('progreso') || s.includes('parcial'))
      return 'bg-purple-100 text-purple-700'
    if (s.includes('vencido') || s.includes('descartado')) return 'bg-red-100 text-red-700'
    return 'bg-emerald-100 text-emerald-700'
  }

  const setCategory = (category: 'Cerradas' | 'Servicios' | 'Tickets') => {
    activeCategory.value = category
  }

  const activeCategoryTitle = computed(() => {
    if (activeCategory.value === 'Cerradas') return 'Actividades Cerradas'
    if (activeCategory.value === 'Servicios') return 'Serv. Programados'
    return 'Tickets'
  })

  // --- Exportar a XML para MS Project con rango de fechas ---
  const showExportXmlModal = ref(false)
  const exportStartDate = ref('')
  const exportEndDate = ref('')
  const exportInclude = ref({
    Servicios: true,
    Tickets: true,
    Reportes: true,
  })

  const openExportXmlModal = () => {
    const y = currentDate.value.getFullYear()
    const m = currentDate.value.getMonth()
    const pad = (n: number) => String(n).padStart(2, '0')
    const lastDay = new Date(y, m + 1, 0).getDate()
    exportStartDate.value = `${y}-${pad(m + 1)}-01`
    exportEndDate.value = `${y}-${pad(m + 1)}-${pad(lastDay)}`
    showExportXmlModal.value = true
  }

  const exportableItems = computed<MsProjectExportItem[]>(() => {
    const from = exportStartDate.value
    const to = exportEndDate.value
    if (!from || !to) return []
    const inRange = (d: string) => d >= from && d <= to

    const list: MsProjectExportItem[] = []
    if (exportInclude.value.Servicios) {
      const seenServiceIds = new Set<number>()
      for (const s of allServices.value) {
        if (!inRange(s.dateStr) || seenServiceIds.has(s.id)) continue
        seenServiceIds.add(s.id)
        list.push({
          folio: s.folio || `SRV-${s.id}`,
          tipo: 'Servicio',
          titulo: s.description,
          estatus: s.status,
          fechaInicio: s.startDateStr || s.dateStr,
          fechaFin: s.endDateStr || s.dateStr,
          responsable: s.worker,
        })
      }
    }
    if (exportInclude.value.Tickets) {
      for (const t of allTickets.value) {
        if (!inRange(t.dateStr)) continue
        list.push({
          folio: t.folio || `TKT-${t.id}`,
          tipo: 'Ticket',
          titulo: t.description,
          estatus: t.status,
          fechaInicio: t.dateStr,
          fechaFin: t.dateStr,
          responsable: t.worker,
        })
      }
    }
    if (exportInclude.value.Reportes) {
      for (const r of rawReportes.value) {
        const rawDate =
          r.fecha_inicio || r.fechaElaboracion
            ? stripUtcSuffix(String(r.fecha_inicio || r.fechaElaboracion))
            : utcALocal(r.created_at)
        const dStr = rawDate.replace(' ', 'T').slice(0, 10)
        if (!dStr || !inRange(dStr)) continue
        list.push({
          folio: r.folio || `REP-${r.id}`,
          tipo: 'Reporte',
          titulo: String(r.fallaReportada || r.desarrollo || 'Reporte'),
          estatus: humanStatusLabel(r.estatus || 'parcial'),
          fechaInicio: dStr,
          fechaFin: dStr,
          responsable: r.creador ? `${r.creador.nombre || ''} ${r.creador.apellidos || ''}`.trim() : '',
        })
      }
    }
    return list.sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
  })

  const confirmExportXml = () => {
    if (!exportStartDate.value || !exportEndDate.value) {
      toast.warning('Selecciona el rango de fechas a exportar.')
      return
    }
    if (exportStartDate.value > exportEndDate.value) {
      toast.warning('La fecha de inicio no puede ser mayor a la fecha final.')
      return
    }
    if (exportableItems.value.length === 0) {
      toast.warning('No hay actividades en ese rango de fechas para exportar.')
      return
    }

    const xml = buildHistoryMsProjectXml({
      projectName: `Historial_coreReports_${exportStartDate.value}_a_${exportEndDate.value}`,
      startDate: exportStartDate.value,
      endDate: exportEndDate.value,
      items: exportableItems.value,
    })
    downloadXmlFile(xml, `historial_msproject_${exportStartDate.value}_a_${exportEndDate.value}.xml`)
    toast.success(`Exportadas ${exportableItems.value.length} actividades a XML de MS Project.`)
    showExportXmlModal.value = false
  }
</script>

<template>
  <div class="history-root px-4 mx-auto w-full max-w-7xl">
    <div class="header-section flex justify-between items-center mb-6">
      <div>
        <h2>Historial de Actividades</h2>
        <p class="text-slate-500 mt-1">Navega por el calendario para ver los registros del día</p>
      </div>
      <div class="flex items-center gap-3">
        <select
          v-if="Number(currentUser?.rol) === 1 || Number(currentUser?.rol) === 2"
          v-model="workerFilter"
          class="btn-today"
          style="padding-right: 1.5rem; font-weight: 600"
        >
          <option value="all">Toda la empresa (Todos)</option>
          <option
            v-for="u in filterableTechnicians"
            :key="u.id ?? u.idUsuario"
            :value="String(u.id ?? u.idUsuario)"
          >
            {{ u.nombre }} {{ u.apellidos || '' }}
          </option>
          <option v-if="hasArchivedInHistory" value="otros_tecnicos">Otros técnicos</option>
        </select>
        <button class="btn-today" @click="openExportXmlModal" style="display:inline-flex;align-items:center;gap:6px;background:#eef2ff;color:#3730a3;">
          <Download :size="16" />
          <span>Exportar .xml (MS Project)</span>
        </button>
        <button class="btn-today" @click="goToToday">Hoy</button>
      </div>
    </div>

    <div class="grid-history">
      <!-- CALENDAR SECTION -->
      <div class="calendar-card">
        <div class="calendar-header">
          <button class="nav-btn" @click="prevMonth">
            <ChevronLeft :size="20" />
          </button>
          <h3 class="month-title">{{ currentMonthName }} {{ currentYear }}</h3>
          <button class="nav-btn" @click="nextMonth">
            <ChevronRight :size="20" />
          </button>
        </div>

        <div class="calendar-grid-header">
          <span>Lun</span>
          <span>Mar</span>
          <span>Mié</span>
          <span>Jue</span>
          <span>Vie</span>
          <span>Sáb</span>
          <span>Dom</span>
        </div>

        <div class="calendar-grid">
          <div
            v-for="(day, index) in daysInMonth"
            :key="index"
            class="calendar-day"
            :class="[
              { 'other-month': !day.isCurrentMonth },
              { 'is-today': isSameDay(day.date, today) },
              { 'is-selected': isSameDay(day.date, selectedDate) },
            ]"
            @click="selectDate(day.date)"
          >
            <span class="day-number">{{ day.date.getDate() }}</span>

            <!-- Indicators -->
            <div class="indicators">
              <div
                class="indicator svc-closed"
                v-if="getCountsForDate(day.date).closedServices > 0"
                title="Servicios cerrados / realizados"
              >
                <CalendarClock :size="10" />
                <span>{{ getCountsForDate(day.date).closedServices }}</span>
              </div>
              <div
                class="indicator tkt-closed"
                v-if="getCountsForDate(day.date).closedTickets > 0"
                title="Tickets cerrados / resueltos"
              >
                <Ticket :size="10" />
                <span>{{ getCountsForDate(day.date).closedTickets }}</span>
              </div>
              <div
                class="indicator svc"
                v-if="getCountsForDate(day.date).services > 0"
                title="Servicios programados o en proceso"
              >
                <CalendarClock :size="10" />
                <span>{{ getCountsForDate(day.date).services }}</span>
              </div>
              <div
                class="indicator tkt"
                v-if="getCountsForDate(day.date).tickets > 0"
                title="Tickets abiertos o en proceso"
              >
                <Ticket :size="10" />
                <span>{{ getCountsForDate(day.date).tickets }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- DETAILS SECTION -->
      <div class="details-sidebar">
        <!-- UPPER CARD: Summary -->
        <div class="summary-card">
          <div class="summary-header">
            <CalendarDays :size="20" class="text-slate-500" />
            <h3>Resumen del Día</h3>
            <span class="selected-date-badge">{{ displayDateStr }}</span>
          </div>
          <div class="summary-body">
            <button
              class="summary-btn"
              :class="{ active: activeCategory === 'Cerradas' }"
              @click="setCategory('Cerradas')"
            >
              <div class="btn-icon rep-icon"><CheckCircle2 :size="18" /></div>
              <div class="btn-text">
                <span class="btn-label">Actividades Cerradas</span>
                <span class="btn-count">{{ selectedDateCounts.closed }}</span>
              </div>
            </button>

            <button
              class="summary-btn"
              :class="{ active: activeCategory === 'Servicios' }"
              @click="setCategory('Servicios')"
            >
              <div class="btn-icon svc-icon"><CalendarClock :size="18" /></div>
              <div class="btn-text">
                <span class="btn-label">Serv. Programados</span>
                <span class="btn-count">{{ selectedDateCounts.services }}</span>
              </div>
            </button>

            <button
              class="summary-btn"
              :class="{ active: activeCategory === 'Tickets' }"
              @click="setCategory('Tickets')"
            >
              <div class="btn-icon tkt-icon"><Ticket :size="18" /></div>
              <div class="btn-text">
                <span class="btn-label">Tickets</span>
                <span class="btn-count">{{ selectedDateCounts.tickets }}</span>
              </div>
            </button>
          </div>
        </div>

        <!-- LOWER CARD: List -->
        <div class="list-card">
          <div class="list-header" :class="activeCategory === 'Cerradas' ? 'border-reportes' : `border-${activeCategory.toLowerCase()}`">
            <h3>Detalle de {{ activeCategoryTitle }}</h3>
            <span class="badge">{{ filteredList.length }}</span>
          </div>

          <div class="list-body">
            <div v-if="filteredList.length === 0" class="empty-state">
              <CheckCircle2 :size="32" class="text-slate-300 mb-2" />
              <p>No hay {{ activeCategoryTitle.toLowerCase() }} en esta fecha.</p>
            </div>
            <div v-else class="list-container">
              <div
                v-for="item in filteredList"
                :key="`${item.type}-${item.id}`"
                class="list-item"
                @click="navigateTo(item.route, item.id)"
              >
                <div class="item-main">
                  <div class="flex justify-between items-start">
                    <span
                      class="folio"
                      :class="item.type === 'Servicio' ? 'text-servicios' : 'text-tickets'"
                    >{{ item.folio }}</span>
                    <span class="tag" :class="getStatusClass(item.status)">{{ item.status }}</span>
                  </div>
                  <span class="worker">{{ item.worker }}</span>
                  <span
                    v-if="item.startDateStr && item.endDateStr && item.startDateStr !== item.endDateStr"
                    class="text-[11px] font-medium text-indigo-600 block mt-0.5"
                  >
                    Programado: {{ item.startDateStr }} al {{ item.endDateStr }}
                  </span>
                  <span class="desc clamp-2">{{ item.description }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Exportar a MS Project (.xml) por rango de fechas -->
    <div
      v-if="showExportXmlModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      @click.self="showExportXmlModal = false"
    >
      <div class="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        <div class="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div class="flex items-center gap-2">
            <FileCode2 :size="20" class="text-indigo-600" />
            <h3 class="text-base font-bold text-slate-900 m-0">Exportar a MS Project (.xml)</h3>
          </div>
          <button type="button" @click="showExportXmlModal = false" class="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X :size="20" />
          </button>
        </div>

        <div class="p-5 flex flex-col gap-4 text-sm">
          <p class="text-xs text-slate-600 m-0">
            Selecciona el rango de fechas y los tipos de actividad que deseas exportar como cronograma XML compatible con Microsoft Project.
          </p>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Fecha inicio</label>
              <input
                v-model="exportStartDate"
                type="date"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Fecha fin</label>
              <input
                v-model="exportEndDate"
                type="date"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-2">Incluir en la exportación</label>
            <div class="flex flex-wrap gap-4 text-xs text-slate-700">
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" v-model="exportInclude.Servicios" />
                <span>Servicios Programados</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" v-model="exportInclude.Tickets" />
                <span>Tickets</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" v-model="exportInclude.Reportes" />
                <span>Reportes</span>
              </label>
            </div>
          </div>

          <div class="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
            Actividades encontradas en el rango: <strong>{{ exportableItems.length }}</strong>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            @click="showExportXmlModal = false"
            class="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmExportXml"
            :disabled="exportableItems.length === 0"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Download :size="14" />
            <span>Descargar .xml</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .history-root {
    font-family:
      system-ui,
      -apple-system,
      sans-serif;
    animation: fadeIn 0.3s ease;
    padding-bottom: 2rem;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  h2 {
    color: #0f172a;
    font-size: 1.75rem;
    font-weight: 700;
    margin: 0;
  }

  .btn-today {
    padding: 0.5rem 1rem;
    border-radius: 6px;
    background: #e2e8f0;
    color: #334155;
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
    transition: background 0.2s;
    border: none;
  }
  .btn-today:hover {
    background: #cbd5e1;
  }

  .grid-history {
    display: grid;
    grid-template-columns: 2fr 1.2fr;
    gap: 1.5rem;
    height: 600px;
  }

  @media (max-width: 1024px) {
    .grid-history {
      grid-template-columns: 1fr;
      height: auto;
    }
  }

  /* ================= CALENDAR ================= */
  .calendar-card {
    background: #ffffff;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .calendar-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem;
    border-bottom: 1px solid #f1f5f9;
  }

  .month-title {
    font-size: 1.25rem;
    font-weight: 700;
    color: #1e293b;
    margin: 0;
    text-transform: capitalize;
  }

  .nav-btn {
    background: transparent;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: #64748b;
    transition: all 0.2s;
  }
  .nav-btn:hover {
    background: #f1f5f9;
    color: #0f172a;
  }

  .calendar-grid-header {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    text-align: center;
    padding: 1rem 0;
    font-weight: 600;
    font-size: 0.85rem;
    color: #64748b;
    background: #f8fafc;
    border-bottom: 1px solid #f1f5f9;
  }

  .calendar-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    grid-auto-rows: 1fr;
    flex-grow: 1;
    background: #f1f5f9;
    gap: 1px;
  }

  .calendar-day {
    background: #ffffff;
    min-height: 80px;
    padding: 0.5rem;
    cursor: pointer;
    transition: background 0.2s;
    display: flex;
    flex-direction: column;
  }
  .calendar-day:hover {
    background: #f8fafc;
  }
  .other-month {
    background: #fafaf9;
    color: #94a3b8;
  }

  .is-today .day-number {
    background: #3b82f6;
    color: white;
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
  }
  .is-selected {
    background: #eff6ff;
    box-shadow: inset 0 0 0 2px #3b82f6;
  }

  .day-number {
    font-weight: 600;
    font-size: 0.9rem;
    margin-bottom: 0.5rem;
    align-self: flex-start;
  }

  /* Indicators inside day */
  .indicators {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-top: auto;
  }
  .indicator {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 0.7rem;
    font-weight: 700;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .indicator.rep {
    background: #d1fae5;
    color: #059669;
  }
  .indicator.svc-closed {
    background: #d1fae5;
    border: 1.5px solid #2563eb;
    color: #2563eb;
  }
  .indicator.tkt-closed {
    background: #d1fae5;
    border: 1.5px solid #ea580c;
    color: #ea580c;
  }
  .indicator.svc {
    background: #dbeafe;
    color: #2563eb;
  }
  .indicator.tkt {
    background: #ffedd5;
    color: #ea580c;
  }

  /* ================= DETAILS SECTION ================= */
  .details-sidebar {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    height: 100%;
  }

  .summary-card,
  .list-card {
    background: #ffffff;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
    display: flex;
    flex-direction: column;
  }

  .summary-card {
    flex-shrink: 0;
  }

  .list-card {
    flex-grow: 1;
    overflow: hidden;
    height: 100%;
  }

  /* Base card headers */
  .summary-header,
  .list-header {
    padding: 1rem 1.25rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }
  .summary-header h3,
  .list-header h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #1e293b;
    flex-grow: 1;
  }
  .selected-date-badge {
    background: #e2e8f0;
    color: #475569;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 600;
  }

  .list-header.border-reportes {
    border-bottom: 2px solid #10b981;
  }
  .list-header.border-servicios {
    border-bottom: 2px solid #3b82f6;
  }
  .list-header.border-tickets {
    border-bottom: 2px solid #f97316;
  }

  .badge {
    background: #e2e8f0;
    color: #475569;
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
  }

  /* Summary Buttons */
  .summary-body {
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .summary-btn {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 1rem;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    cursor: pointer;
    text-align: left;
    transition: all 0.2s;
  }
  .summary-btn:hover {
    background: #f1f5f9;
  }
  .summary-btn.active {
    background: #ffffff;
    border-color: #cbd5e1;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); /* lifted effect */
    transform: translateX(-4px); /* pop out */
  }

  /* Colors for specific active states */
  .summary-btn.active:has(.rep-icon) {
    border-left: 4px solid #10b981;
  }
  .summary-btn.active:has(.svc-icon) {
    border-left: 4px solid #3b82f6;
  }
  .summary-btn.active:has(.tkt-icon) {
    border-left: 4px solid #f97316;
  }

  .btn-icon {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .rep-icon {
    background: #d1fae5;
    color: #10b981;
  }
  .svc-icon {
    background: #dbeafe;
    color: #3b82f6;
  }
  .tkt-icon {
    background: #ffedd5;
    color: #ea580c;
  }

  .btn-text {
    display: flex;
    flex-direction: column;
    flex-grow: 1;
  }
  .btn-label {
    font-size: 0.85rem;
    font-weight: 600;
    color: #64748b;
  }
  .summary-btn.active .btn-label {
    color: #0f172a;
  }
  .btn-count {
    font-size: 1.25rem;
    font-weight: 700;
    color: #1e293b;
    line-height: 1.2;
  }

  /* List content */
  .list-body {
    flex-grow: 1;
    overflow-y: auto;
    padding: 0;
  }
  .empty-state {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: #94a3b8;
    text-align: center;
    padding: 2rem;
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
    cursor: pointer;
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
    width: 100%;
  }
  .folio {
    font-weight: 700;
    font-size: 0.85rem;
  }
  .text-reportes {
    color: #059669;
  }
  .text-servicios {
    color: #2563eb;
  }
  .text-tickets {
    color: #ea580c;
  }

  .worker {
    font-size: 0.8rem;
    font-weight: 600;
    color: #64748b;
  }
  .desc {
    font-size: 0.8rem;
    color: #475569;
    line-height: 1.4;
    margin-top: 2px;
  }
  .clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .tag {
    font-size: 0.65rem;
    font-weight: 600;
    padding: 0.2rem 0.4rem;
    border-radius: 4px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
</style>
