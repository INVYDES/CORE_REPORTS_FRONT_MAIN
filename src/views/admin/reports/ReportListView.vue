<script setup lang="ts">
  import { ref, onMounted, computed, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'

  // Import session
  import { useAuthStore } from '../../../stores/authStore'
  import { storeToRefs } from 'pinia'

  // Store
  const authStore = useAuthStore()
  const { currentUser } = storeToRefs(authStore)

  import client from '../../../api/client'
  import { getAllPages } from '../../../api/paginate'
  import { usePaginacion } from '../../../composables/usePaginacion'
  import ListPagination from '../../../components/shared/ListPagination.vue'
  import { downloadBlob } from '../../../utils/download'
  import {
    unpackReportDesarrollo,
    formatLocalDateShort,
    formatLocalDateOnly,
    parseLocalDate,
    utcALocal,
  } from '../../../utils/reportMeta'
  import { Star, FileDown } from 'lucide-vue-next'
  import { useToast } from 'vue-toastification'
  import AreaFilterBanner from '../../../components/shared/AreaFilterBanner.vue'

  const router = useRouter()
  const route = useRoute()
  const toast = useToast()
  const areaId = computed(() => {
    const raw = Array.isArray(route.query.area_id) ? route.query.area_id[0] : route.query.area_id
    const id = Number(raw)
    return Number.isFinite(id) && id > 0 ? id : null
  })
  const areaName = computed(() =>
    typeof route.query.area_nombre === 'string' ? route.query.area_nombre : ''
  )
  const clearAreaFilter = () => router.replace({ name: 'reports' })

  const searchQuery = ref('')
  const filterTipo = ref('Todos') // 'Todos', 'Ticket', 'Servicio Programado'
  const filterUsuario = ref('Todos') // 'Todos' or user ID
  const dateFilter = ref('')

  const reports = ref<any[]>([])
  const users = ref<any[]>([])
  const surveyIds = ref<Set<number>>(new Set())
  const isExporting = ref(false)

  const exportReports = async (formato: 'csv' | 'xlsx') => {
    if (isExporting.value) return
    isExporting.value = true
    try {
      const fecha = new Date().toISOString().slice(0, 10)
      const headers = ['Folio', 'Tipo', 'Origen', 'Elaboró', 'Fecha', 'Estatus', 'Actividades']
      const rows = filteredReports.value.map((r: any) => {
        const orig = getOrigenDetails(r)
        return [
          r.folio || '',
          r.tipoReporte || '',
          `${orig.folio} ${orig.asunto}`.trim(),
          getUserName(r.creadoPor, r.creadorNombre),
          r.fechaElaboracion || '',
          r.estatusReporte || '',
          r.desarrolloActividades || '',
        ]
      })

      if (formato === 'xlsx') {
        const escHtml = (v: any) =>
          String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
        const ths = headers
          .map(
            h =>
              `<th style="background:#1e3a8a;color:#ffffff;font-weight:bold;padding:8px;border:1px solid #cbd5e1;">${escHtml(h)}</th>`
          )
          .join('')
        const trs = rows
          .map(
            row =>
              `<tr>${row.map(cell => `<td style="padding:6px 8px;border:1px solid #cbd5e1;vertical-align:top;">${escHtml(cell)}</td>`).join('')}</tr>`
          )
          .join('')
        const html = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"></head><body><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`
        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
        downloadBlob(blob, `reportes-${fecha}.xls`)
        toast.success('Archivo Excel descargado correctamente')
      } else {
        const escCsv = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const csvLines = rows.map(r => r.map(escCsv).join(','))
        const csv =
          '\uFEFF' + headers.map(escCsv).join(',') + '\r\n' + csvLines.join('\r\n') + '\r\n'
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        downloadBlob(blob, `reportes-${fecha}.csv`)
        toast.success('Archivo CSV descargado correctamente')
      }
    } catch {
      toast.error('No se pudo generar la exportación')
    } finally {
      isExporting.value = false
    }
  }

  const tipoLabel = (code: string) =>
    (({ ticket: 'Ticket', servicio: 'Servicio Programado', libre: 'Libre' }) as any)[code] || code
  const estatusLabel = (code: string) =>
    (
      ({
        finalizado: 'Cerrado / Trabajo Finalizado',
        abierto: 'Abierto / Trabajo Parcial',
        parcial: 'Abierto / Trabajo Parcial',
        descartado: 'Descartado / Cancelado',
      }) as any
    )[code] || code
  const fmtShort = (iso?: string | null) => formatLocalDateShort(iso)

  const getUserName = (id: number | null | undefined, fallbackName?: string | null) => {
    if (!id && !fallbackName) return 'Sin Asignar'
    const u = id ? users.value.find((x: any) => Number(x.id) === Number(id)) : null
    if (u) return `${u.nombre || ''} ${u.apellidos || ''}`.trim()
    if (fallbackName && fallbackName.trim()) return fallbackName.trim()
    return 'Técnico archivado'
  }

  // Get the Title/Folio of the parent Ticket or Service (resuelto en el fetch con datos reales)
  const getOrigenDetails = (reporte: any) => {
    if (reporte.tipoReporte === 'Libre' || !reporte.origenDatosId) {
      return { folio: 'N/A', asunto: 'Reporte Independiente / Libre' }
    }
    const rawFolio = String(reporte.originFolio || `#${reporte.origenDatosId}`)
    const cleanFolio = rawFolio.replace(/^(Ticket|Servicio):\s*/i, '')
    if (reporte.tipoReporte === 'Ticket') {
      return {
        folio: cleanFolio,
        asunto: reporte.originAsunto || '',
      }
    }
    if (reporte.tipoReporte === 'Servicio Programado') {
      return {
        folio: cleanFolio,
        asunto: reporte.originAsunto || '',
      }
    }
    return { folio: cleanFolio, asunto: 'Tipo de origen desconocido' }
  }

  // Check if the report has a customer survey
  const hasSurvey = (reporteId: number) => {
    return surveyIds.value.has(reporteId)
  }

  // Form date for display
  const formatDate = (dateString: string) => {
    return formatLocalDateOnly(dateString)
  }

  const loadReports = async () => {
    try {
      const params: Record<string, unknown> = {}
      if (areaId.value) params.area_id = areaId.value
      const res = await getAllPages('/reportes', params)
      const list = res.data || res || []
      reports.value = (Array.isArray(list) ? list : []).map((x: any) => {
        const origen = x.ticket || x.servicio || null
        const creadorObj = x.creador || x.responsable || x.ejecutores?.[0]?.usuario || null
        const creadorNombre = creadorObj
          ? `${creadorObj.nombre || ''} ${creadorObj.apellidos || ''}`.trim()
          : ''
        return {
          idReporte: x.id,
          folio: x.folio,
          idDependencia: x.dependencia_id,
          creadoPor: x.creado_por,
          creadorNombre,
          creadorRol: creadorObj?.rol !== undefined ? Number(creadorObj.rol) : null,
          creadorArchivado: Boolean(creadorObj?.deleted_at),
          responsableId: x.responsable_id ?? null,
          tipoReporte: tipoLabel(x.tipo),
          origenDatosId: x.ticket_id ?? x.servicio_id ?? null,
          reporteOrigenId: x.reporte_origen_id ?? null,
          originFolio: origen?.folio || '',
          originAsunto: origen?.asunto || '',
          fechaRaw: String(x.fecha_inicio || utcALocal(x.created_at)).slice(0, 10),
          fechaInicioRaw: x.fecha_inicio || utcALocal(x.created_at) || '',
          fechaElaboracion: fmtShort(x.fecha_inicio),
          desarrolloActividades: unpackReportDesarrollo(x.desarrollo || '').text,
          estatusRaw: String(x.estatus || '').toLowerCase(),
          estatusReporte: estatusLabel(x.estatus),
          ejecutoresIds: (x.ejecutores || []).map((e: any) => Number(e.usuario_id)),
        }
      })
    } catch {
      /* no-op */
    }
  }

  const loadUsers = async () => {
    try {
      const res = await client.get('/tecnicos').then(r => r.data)
      const list = res.data || res || []
      if (Array.isArray(list)) users.value = list
    } catch {
      /* no-op */
    }
  }

  const loadSurveys = async () => {
    try {
      const res = await getAllPages('/encuestas')
      const list = res.data || res || []
      if (Array.isArray(list)) surveyIds.value = new Set(list.map((e: any) => e.reporte_id))
    } catch {
      /* no-op */
    }
  }

  onMounted(() => {
    loadReports()
    loadUsers()
    loadSurveys()
  })
  watch(areaId, loadReports)

  const activeTechIds = computed(() => {
    const set = new Set<number>()
    users.value.forEach((u: any) => {
      if (Number(u.rol) !== 3 && Number(u.rol) !== 5) return
      const id = Number(u.id ?? u.idUsuario)
      if (id) set.add(id)
    })
    return set
  })

  const adminUserIds = computed(() => {
    const set = new Set<number>()
    users.value.forEach((u: any) => {
      const rol = Number(u.rol)
      if (rol === 1 || rol === 2 || rol === 4) {
        const id = Number(u.id ?? u.idUsuario)
        if (id) set.add(id)
      }
    })
    return set
  })

  const isArchivedTechnicianReport = (r: any): boolean => {
    const id = Number(r.creadoPor)
    if (!id) return false
    if (r.creadorRol === 1 || r.creadorRol === 2 || r.creadorRol === 4) return false
    if (adminUserIds.value.has(id)) return false
    return Boolean(r.creadorArchivado) || !activeTechIds.value.has(id)
  }

  // Lista de técnicos activos para filtrar (todos los archivados se agrupan en "Otros técnicos")
  const availableUsers = computed(() => {
    const map = new Map<number, string>()
    users.value.forEach((u: any) => {
      const id = Number(u.id ?? u.idUsuario)
      if (!id || (Number(u.rol) !== 3 && Number(u.rol) !== 5)) return
      const name = `${u.nombre || ''} ${u.apellidos || ''}`.trim()
      if (name) map.set(id, name)
    })
    return Array.from(map.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  })

  const hasArchivedTechnicians = computed(() =>
    reports.value.some((r: any) => isArchivedTechnicianReport(r))
  )

  const reportSortBucket = (r: any): number => {
    const est = String(r.estatusRaw || r.estatusReporte || '').toLowerCase()
    if (est.includes('finalizado') || est.includes('cerrado') || est.includes('descartado')) {
      return 2
    }
    const sinAsignar =
      !r.creadoPor &&
      !r.responsableId &&
      (!Array.isArray(r.ejecutoresIds) || r.ejecutoresIds.length === 0)
    if (sinAsignar) return 0
    return 1
  }

  const reportTimestamp = (r: any): number => {
    return (
      parseLocalDate(r.fechaInicioRaw || r.fechaElaboracion || r.fechaRaw)?.getTime() ||
      Number(r.idReporte || 0)
    )
  }

  // Filter Engine (ordenado: 1) Sin asignar más antiguos primero, 2) En proceso, 3) Finalizados)
  const filteredReports = computed(() => {
    const depId =
      (currentUser.value as any)?.dependencia_id ?? (currentUser.value as any)?.idDependencia
    const uid = (currentUser.value as any)?.id ?? (currentUser.value as any)?.idUsuario
    return (
      reports.value
        // Multi-tenant security: only show reports for this enterprise
        .filter(
          r => r.idDependencia === undefined || depId === undefined || r.idDependencia === depId
        )
        // Role security (#23): technicians only see reports created by themselves
        .filter(r => {
          const rol = Number(currentUser.value?.rol)
          if ([2, 3, 5, 6].includes(rol) && uid !== undefined) {
            return Number(r.creadoPor) === Number(uid)
          }
          return true
        })
        // Filter by user (Admin Técnico / Admins)
        .filter(r => {
          if (filterUsuario.value === 'Todos' || !filterUsuario.value) return true
          if (filterUsuario.value === 'otros_tecnicos') {
            return isArchivedTechnicianReport(r)
          }
          const targetId = Number(filterUsuario.value)
          const creadorMatch = Number(r.creadoPor) === targetId
          const ejecutorMatch = Array.isArray(r.ejecutoresIds) && r.ejecutoresIds.includes(targetId)
          return creadorMatch || ejecutorMatch
        })
        // Filter by type dropdown
        .filter(r => filterTipo.value === 'Todos' || r.tipoReporte === filterTipo.value)
        // Search bar (Search by Report Folio or origin folio)
        .filter(r => {
          if (!searchQuery.value) return true
          const query = searchQuery.value.toLowerCase()
          const folioMatch = (r.folio || '').toLowerCase().includes(query)
          const originDetails = getOrigenDetails(r)
          const originMatch = (originDetails?.folio || '').toLowerCase().includes(query)
          return folioMatch || originMatch
        })
        // Filter by Date
        .filter(r => {
          if (!dateFilter.value) return true
          const dStr = String(dateFilter.value).slice(0, 10)
          const [y, m, d] = dStr.includes('-') ? dStr.split('-') : ['', '', '']
          const dLatam = y && m && d ? `${d}/${m}/${y}` : ''
          return (
            (r.fechaRaw && r.fechaRaw.startsWith(dStr)) ||
            (r.fechaElaboracion && r.fechaElaboracion.startsWith(dStr)) ||
            (Boolean(dLatam) && Boolean(r.fechaElaboracion) && r.fechaElaboracion.startsWith(dLatam))
          )
        })
        .sort((a: any, b: any) => {
          const ba = reportSortBucket(a)
          const bb = reportSortBucket(b)
          if (ba !== bb) return ba - bb
          const da = reportTimestamp(a)
          const db = reportTimestamp(b)
          // Sin asignar: los más antiguos primero (los más atrasados arriba)
          if (ba === 0) {
            return da !== db ? da - db : Number(a.idReporte || 0) - Number(b.idReporte || 0)
          }
          // En proceso y Finalizados: más recientes primero
          return db !== da ? db - da : Number(b.idReporte || 0) - Number(a.idReporte || 0)
        })
    )
  })

  // Si un mismo Ticket, Servicio o cadena Libre tiene parciales + cierre,
  // mostrar solo el de cierre con "parciales(N)" debajo de FINALIZADO.
  const displayedReports = computed(() => {
    const list = filteredReports.value

    const groupStats = new Map<string, { hasFinalizado: boolean; parcialCount: number }>()
    const getGroupKey = (r: any): string | null => {
      if (r.tipoReporte === 'Ticket' && (r.origenDatosId || r.originFolio)) {
        return `ticket:${r.origenDatosId || r.originFolio}`
      }
      if (r.tipoReporte === 'Servicio Programado' && (r.origenDatosId || r.originFolio)) {
        return `servicio:${r.origenDatosId || r.originFolio}`
      }
      if (r.tipoReporte === 'Libre') return `libre:${r.reporteOrigenId || r.idReporte}`
      return null
    }
    const isFinalizado = (r: any) => {
      const est = String(r.estatusRaw || r.estatusReporte || '').toLowerCase()
      return est.includes('finalizado') || est.includes('cerrado')
    }
    const isParcial = (r: any) => {
      const est = String(r.estatusRaw || r.estatusReporte || '').toLowerCase()
      return !isFinalizado(r) && !est.includes('descartado') && !est.includes('cancelado')
    }

    list.forEach(r => {
      const key = getGroupKey(r)
      if (!key) return
      const cur = groupStats.get(key) || { hasFinalizado: false, parcialCount: 0 }
      if (isFinalizado(r)) cur.hasFinalizado = true
      else if (isParcial(r)) cur.parcialCount += 1
      groupStats.set(key, cur)
    })

    return list
      .filter(r => {
        const key = getGroupKey(r)
        if (!key) return true
        const stats = groupStats.get(key)
        if (!stats?.hasFinalizado) return true
        return isFinalizado(r)
      })
      .map(r => {
        const key = getGroupKey(r)
        const stats = key ? groupStats.get(key) : null
        return {
          ...r,
          parcialesCount: stats?.hasFinalizado && isFinalizado(r) ? stats.parcialCount : 0,
        }
      })
  })

  const paginacion = usePaginacion(displayedReports)
</script>
<!------------------------------------------------------------------------------------------------------------------>
<template>
  <div class="page-container-report-list">
    <!-- Header -->
    <div class="page-header">
      <!-- Header title-->
      <h2>Gestión de Reportes</h2>

      <div class="header-actions">
        <button class="btn-export" :disabled="isExporting" @click="exportReports('csv')">
          <FileDown :size="16" />
          <span>Exportar CSV</span>
        </button>
      </div>
    </div>

    <AreaFilterBanner :area-id="areaId" :area-name="areaName" @clear="clearAreaFilter" />

    <!-- Filter Rows-->
    <div class="filters-row">
      <!-- Search box -->
      <div class="search-box">
        <!-- Search Icon-->
        <span class="search-icon">🔍</span>

        <!-- Input search box -->
        <input
          type="text"
          v-model="searchQuery"
          placeholder="Buscar reporte por folio o asunto..."
        />
      </div>

      <!-- Date Filter -->
      <DateFilter v-model="dateFilter" style="max-width: 200px" />

      <!-- User Filter (Solo Administradores) -->
      <select
        v-if="Number(currentUser?.rol) === 1 || Number(currentUser?.rol) === 2"
        v-model="filterUsuario"
        class="filter-dropdown filter-user-dropdown"
        title="Filtrar por técnico o elaborador"
      >
        <option value="Todos">Todos los Usuarios</option>
        <option v-for="u in availableUsers" :key="u.id" :value="String(u.id)">
          {{ u.nombre }}
        </option>
        <option v-if="hasArchivedTechnicians" value="otros_tecnicos">Otros técnicos</option>
      </select>

      <!-- Dropdown List Filter Type-->
      <select v-model="filterTipo" class="filter-dropdown">
        <option value="Todos">Todos los Tipos</option>
        <option value="Ticket">Tickets</option>
        <option value="Servicio Programado">Servicios Programados</option>
        <option value="Libre">Libres</option>
      </select>
    </div>

    <!-- List card-->
    <div class="list-card">
      <!-- Table cols-->
      <div class="list-header">
        <div class="col-folio">REPORTE</div>
        <div class="col-details">DETALLES DEL REPORTE</div>
        <div class="col-user">ELABORÓ</div>
        <div class="col-status text-center">ESTATUS</div>
        <div class="col-action"></div>
      </div>

      <!-- Filtered Reports: Empty State -->
      <div v-if="filteredReports.length === 0" class="empty-state">
        <p>No se encontraron reportes con los filtros actuales.</p>
      </div>

      <!-- Table Filtered reports-->
      <div
        v-for="report in paginacion.visibles.value"
        :key="report.idReporte"
        class="list-item cursor-pointer"
        @click="router.push({ name: 'report-detail', params: { id: report.idReporte } })"
      >
        <!-- Col Folio -->
        <div class="col-folio">
          <span class="font-semibold text-slate-900">{{ report.folio }}</span>
          <span class="text-sm text-slate-500 mt-1 block"
            >Elab: {{ formatDate(report.fechaElaboracion) }}</span
          >
        </div>

        <!-- Col details -->
        <div class="col-details">
          <div class="details-title">
            <span
              class="badge-origin"
              :class="{
                'bg-ticket': report.tipoReporte === 'Ticket',
                'bg-servicio': report.tipoReporte === 'Servicio Programado',
                'bg-libre': report.tipoReporte === 'Libre',
              }"
            >
              {{ report.tipoReporte === 'Libre' ? 'Libre' : getOrigenDetails(report).folio }}
            </span>
            <p></p>
            <span class="font-semibold text-slate-900 ml-2">{{
              getOrigenDetails(report).asunto
            }}</span>
          </div>

          <!-- Activities decription - truncado limpio a máximo 2 renglones -->
          <p class="report-desarrollo-clamp text-sm text-slate-500 mt-1 m-0">
            {{ (report.desarrolloActividades || 'Sin descripción de actividades.').slice(0, 160) }}
          </p>
        </div>

        <!-- Creado por col-->
        <div class="col-user">
          <span class="text-sm text-slate-900">{{
            getUserName(report.creadoPor, report.creadorNombre)
          }}</span>
        </div>

        <!-- Col Status-->
        <div class="col-status flex justify-center items-center gap-2">
          <div class="flex flex-col items-center">
            <!-- Pill Status -->
            <span
              class="status-pill text-center leading-tight"
              :class="
                report.estatusReporte === 'Cerrado / Trabajo Finalizado'
                  ? 'pill-success'
                  : 'pill-warning'
              "
            >
              {{
                report.estatusReporte === 'Cerrado / Trabajo Finalizado'
                  ? 'FINALIZADO'
                  : 'TRABAJO PARCIAL'
              }}
            </span>
            <span
              v-if="
                report.estatusReporte === 'Cerrado / Trabajo Finalizado' &&
                Number(report.parcialesCount || 0) > 0
              "
              class="parciales-sub"
            >
              parciales({{ report.parcialesCount }})
            </span>
          </div>
          <!-- Survey Indicator -->
          <Star
            v-if="currentUser?.rol !== 3"
            :size="18"
            class="flex-shrink-0"
            :class="hasSurvey(report.idReporte) ? 'text-amber-400' : 'text-slate-300'"
            :fill="hasSurvey(report.idReporte) ? 'currentColor' : 'none'"
            :title="hasSurvey(report.idReporte) ? 'Evaluación Completada' : 'Evaluación Pendiente'"
          />
        </div>

        <!-- Wtf is this? xd I don't remember it ahdashas-->
        <div class="col-action flex justify-center items-center">
          <button
            @click="router.push({ name: 'report-detail', params: { id: report.idReporte } })"
            class="bg-transparent border-none text-2xl text-slate-400 cursor-pointer transition hover:text-blue-500 p-0"
            title="Ver detalles"
          >
            ›
          </button>
        </div>
      </div>

      <ListPagination
        :pagina="paginacion.pagina.value"
        :total-paginas="paginacion.totalPaginas.value"
        :total="paginacion.total.value"
        :desde="paginacion.desde.value"
        :hasta="paginacion.hasta.value"
        etiqueta="reportes"
        @ir="paginacion.irA"
      />
    </div>
  </div>
</template>
<!------------------------------------------------------------------------------------------------------------------>
<style scoped>
  /* Main Container & Header */
  .page-container-report-list {
    padding: 2rem;
    max-width: 1200px;
    margin: 0 auto;
    font-family:
      system-ui,
      -apple-system,
      sans-serif;
  }
  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 2rem;
  }
  .page-header h2 {
    margin: 0;
    color: #0f172a;
    font-size: 1.75rem;
  }
  .header-actions {
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .btn-export {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.55rem 0.9rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #fff;
    color: #334155;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .btn-export:hover:not(:disabled) {
    background: #f8fafc;
    border-color: #94a3b8;
  }
  .btn-export-primary {
    background: #1d4ed8;
    border-color: #1d4ed8;
    color: #fff;
  }
  .btn-export-primary:hover:not(:disabled) {
    background: #1e40af;
    border-color: #1e40af;
  }
  .btn-export:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  /* Filters */
  .filters-row {
    display: flex;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }
  .search-box {
    flex-grow: 1;
    position: relative;
    display: flex;
    align-items: center;
  }
  .search-icon {
    position: absolute;
    left: 1rem;
    color: #94a3b8;
  }
  .search-box input {
    width: 100%;
    padding: 0.6rem 1rem 0.6rem 2.5rem;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    background: white;
    color: #1e293b;
    outline: none;
    transition: border-color 0.2s;
  }
  .search-box input:focus {
    border-color: #3b82f6;
  }
  .filter-dropdown {
    padding: 0.6rem 2rem 0.6rem 1rem;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    background: white;
    outline: none;
    cursor: pointer;
    color: #475569;
  }
  .filter-user-dropdown {
    min-width: 170px;
    max-width: 240px;
  }

  /* Main Card Container */
  .list-card {
    background: white;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    overflow: hidden;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  }

  /* Grid Layout for Rows */
  .list-header,
  .list-item {
    display: grid;
    grid-template-columns: 150px 1fr 180px 150px 40px;
    gap: 1rem;
    padding: 1rem 1.5rem;
  }
  .list-header {
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    font-size: 0.75rem;
    font-weight: 700;
    color: #64748b;
    letter-spacing: 0.05em;
  }
  .list-item {
    border-bottom: 1px solid #e2e8f0;
    align-items: center;
    position: relative;
  }
  .list-item:last-child {
    border-bottom: none;
  }
  .list-item:hover {
    background: #f8fafc;
  }

  /* Left Red Accent Line (Like your design) */
  .list-item::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: transparent;
    transition: 0.2s;
  }
  .list-item:hover::before {
    background: #ef4444;
  } /* Red accent on hover */

  /* Badges and Pills */
  .badge-origin {
    padding: 0.15rem 0.5rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .bg-ticket {
    background: #fee2e2;
    color: #641515;
  } /* Soft red */
  .bg-servicio {
    background: #e0e7ff;
    color: #4f46e5;
  } /* Soft indigo */
  .bg-libre {
    background: #f1f5f9;
    color: #475569;
  } /* Soft gray */

  .status-pill {
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.05em;
  }
  .pill-warning {
    background: #fee2e2;
    color: #ef4444;
  } /* Reddish for pending/parcial */
  .pill-success {
    background: #dcfce3;
    color: #166534;
  } /* Green for finalized */

  .empty-state {
    padding: 3rem;
    text-align: center;
    color: #64748b;
  }

  .report-desarrollo-clamp {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
    max-height: 2.85em;
    line-height: 1.4;
    word-break: break-word;
  }

  .parciales-sub {
    color: #dc2626;
    font-size: 0.7rem;
    font-weight: 700;
    line-height: 1.2;
    margin-top: 2px;
  }

  @media (max-width: 768px) {
    .list-header {
      display: none;
    }
    .list-item {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin-bottom: 1rem;
      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.05);
    }
    .list-card {
      background: transparent;
      border: none;
      box-shadow: none;
    }
    .col-folio,
    .col-details,
    .col-user,
    .col-status {
      width: 100%;
      text-align: left;
    }
    .col-status {
      justify-content: flex-start;
    }
    .col-action {
      display: none;
    }
    .page-header {
      flex-direction: column;
      align-items: stretch;
      gap: 1rem;
    }
    .page-header button {
      width: 100%;
    }
    .filters-row {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      width: 100%;
      gap: 1rem;
    }
    .search-box,
    .search-box input,
    .filter-dropdown {
      width: 100%;
    }
  }
</style>
