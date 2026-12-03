<script setup lang="ts">
  import { ref, computed, onMounted } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useToast } from 'vue-toastification'
  import { ArrowLeft, FileSpreadsheet, Wrench, Ticket, FileText } from 'lucide-vue-next'
  import { contratosApi } from '../../../api/contratos'
  import { formatLocalDateTime } from '../../../utils/reportMeta'

  const route = useRoute()
  const router = useRouter()
  const toast = useToast()

  const contractId = Number(route.params.id)
  const contrato = ref<any>(null)
  const loading = ref(true)
  const selectedPartida = ref<string>('all')

  const loadDetail = async () => {
    loading.value = true
    try {
      const res = await contratosApi.get(contractId)
      contrato.value = res.data || res
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Error al cargar detalle del contrato')
      contrato.value = null
    } finally {
      loading.value = false
    }
  }

  onMounted(loadDetail)

  const tipoLabel = (t: string) =>
    (({ contrato: 'Contrato', oc: 'Orden de Compra (OC)', ot: 'Orden de Trabajo (OT)' }) as Record<string, string>)[
      String(t || '').toLowerCase()
    ] || 'Contrato'

  const visiblePartidas = computed(() => {
    const list = Array.isArray(contrato.value?.partidas) ? contrato.value.partidas : []
    if (selectedPartida.value === 'all') return list
    const target = Number(selectedPartida.value)
    return list.filter((p: any) => Number(p.partida_numero) === target)
  })

  const personName = (u: any) => (u ? `${u.nombre || ''} ${u.apellidos || ''}`.trim() : 'Sin asignar')
</script>

<template>
  <div class="contract-detail-page">
    <button class="btn-back" @click="router.push({ name: 'contracts' })">
      <ArrowLeft :size="17" />
      <span>Regresar a Contrato / OC / OT</span>
    </button>

    <div v-if="loading" class="card-box">Cargando trazabilidad del contrato...</div>
    <div v-else-if="!contrato" class="card-box">No se encontró el contrato / OC / OT.</div>

    <template v-else>
      <section class="card-box header-card">
        <div class="head-top">
          <div>
            <span class="badge-tipo">{{ tipoLabel(contrato.tipo) }}</span>
            <h1>{{ contrato.numero }}</h1>
            <p class="client-line">
              <strong>Cliente (Dependencia / Área):</strong> {{ contrato.area?.nombre || 'Sin cliente asignado' }}
            </p>
          </div>
          <div class="stats-row">
            <div class="stat-chip">
              <span>Partidas</span>
              <strong>{{ contrato.cantidad_partidas }}</strong>
            </div>
            <div class="stat-chip">
              <span>Servicios</span>
              <strong>{{ contrato.servicios?.length || 0 }}</strong>
            </div>
            <div class="stat-chip">
              <span>Tickets</span>
              <strong>{{ contrato.tickets?.length || 0 }}</strong>
            </div>
          </div>
        </div>
        <p v-if="contrato.descripcion" class="desc-text">{{ contrato.descripcion }}</p>
      </section>

      <!-- Filtro exclusivo dentro de Contrato/OC/OT -->
      <section class="card-box filter-card">
        <label><strong>Filtrar por Partida:</strong></label>
        <select v-model="selectedPartida" class="partida-select">
          <option value="all">Todas las partidas ({{ contrato.cantidad_partidas }})</option>
          <option v-for="p in contrato.partidas || []" :key="String(p.partida_numero)" :value="String(p.partida_numero)">
            {{ p.partida_numero ? `Partida ${p.partida_numero}` : 'Sin partida especificada' }}
            ({{ p.total_servicios }} serv. / {{ p.total_tickets }} tkt. / {{ p.total_reportes }} rep.)
          </option>
        </select>
      </section>

      <section v-for="p in visiblePartidas" :key="String(p.partida_numero)" class="card-box partida-card">
        <header class="partida-head">
          <h2>
            <FileSpreadsheet :size="18" />
            <span>{{ p.partida_numero ? `Partida ${p.partida_numero}` : 'Registros sin número de partida' }}</span>
          </h2>
          <span class="partida-summary">
            {{ p.total_servicios }} Servicios • {{ p.total_tickets }} Tickets • {{ p.total_reportes }} Reportes
          </span>
        </header>

        <div v-if="p.servicios.length === 0 && p.tickets.length === 0" class="empty-partida">
          Sin servicios programados ni tickets vinculados a esta partida.
        </div>

        <!-- Servicios Programados y sus Reportes encadenados -->
        <div v-if="p.servicios.length > 0" class="group-block">
          <h3><Wrench :size="15" /> Servicios Programados</h3>
          <div v-for="srv in p.servicios" :key="srv.id" class="trace-item">
            <div class="item-row" @click="router.push({ name: 'service-detail', params: { id: srv.id } })">
              <strong>{{ srv.folio }}</strong>
              <span>{{ srv.asunto }}</span>
              <span class="meta-muted">Técnico: {{ personName(srv.asignado) }}</span>
              <span class="status-tag">{{ String(srv.estatus || '').toUpperCase() }}</span>
            </div>
            <ol v-if="srv.reportes?.length" class="rep-chain">
              <li
                v-for="(rep, idx) in srv.reportes"
                :key="rep.id"
                @click="router.push({ name: 'report-detail', params: { id: rep.id } })"
              >
                <FileText :size="14" />
                <strong>Reporte #{{ Number(idx) + 1 }} — {{ rep.folio }}</strong>
                <span>{{ formatLocalDateTime(rep.fecha_inicio) }}</span>
                <span>{{ personName(rep.creador) }}</span>
                <span class="rep-status" :class="rep.estatus === 'finalizado' ? 'ok' : 'warn'">
                  {{ rep.estatus === 'finalizado' ? 'FINALIZADO — CIERRE' : 'TRABAJO PARCIAL' }}
                </span>
              </li>
            </ol>
            <div v-else class="no-reps">Sin reportes generados aún</div>
          </div>
        </div>

        <!-- Tickets y sus Reportes encadenados -->
        <div v-if="p.tickets.length > 0" class="group-block">
          <h3><Ticket :size="15" /> Tickets</h3>
          <div v-for="tkt in p.tickets" :key="tkt.id" class="trace-item">
            <div class="item-row" @click="router.push({ name: 'ticket-detail', params: { id: tkt.id } })">
              <strong>{{ tkt.folio }}</strong>
              <span>{{ tkt.asunto }}</span>
              <span class="meta-muted">Técnico: {{ personName(tkt.asignado) }}</span>
              <span class="status-tag">{{ String(tkt.estatus || '').toUpperCase() }}</span>
            </div>
            <ol v-if="tkt.reportes?.length" class="rep-chain">
              <li
                v-for="(rep, idx) in tkt.reportes"
                :key="rep.id"
                @click="router.push({ name: 'report-detail', params: { id: rep.id } })"
              >
                <FileText :size="14" />
                <strong>Reporte #{{ Number(idx) + 1 }} — {{ rep.folio }}</strong>
                <span>{{ formatLocalDateTime(rep.fecha_inicio) }}</span>
                <span>{{ personName(rep.creador) }}</span>
                <span class="rep-status" :class="rep.estatus === 'finalizado' ? 'ok' : 'warn'">
                  {{ rep.estatus === 'finalizado' ? 'FINALIZADO — CIERRE' : 'TRABAJO PARCIAL' }}
                </span>
              </li>
            </ol>
            <div v-else class="no-reps">Sin reportes generados aún</div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.contract-detail-page { max-width: 1100px; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: 14px; }
.btn-back { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 12px; cursor: pointer; font-weight: 600; color: #334155; }
.card-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 18px; }
.head-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.badge-tipo { background: #eff6ff; color: #1d4ed8; font-weight: 700; font-size: 0.78rem; padding: 3px 10px; border-radius: 999px; }
.header-card h1 { margin: 6px 0 4px; font-size: 1.5rem; color: #0f172a; }
.client-line { margin: 0; color: #475569; font-size: 0.92rem; }
.desc-text { margin: 12px 0 0; color: #334155; font-size: 0.92rem; background: #f8fafc; padding: 10px 12px; border-radius: 8px; }
.stats-row { display: flex; gap: 10px; }
.stat-chip { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 14px; text-align: center; }
.stat-chip span { display: block; font-size: 0.75rem; color: #64748b; }
.stat-chip strong { font-size: 1.15rem; color: #0f172a; }
.filter-card { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.partida-select { border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 12px; font-size: 0.9rem; min-width: 260px; }
.partida-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; margin-bottom: 12px; }
.partida-head h2 { margin: 0; font-size: 1.05rem; display: flex; align-items: center; gap: 8px; color: #0f172a; }
.partida-summary { font-size: 0.82rem; color: #64748b; font-weight: 600; }
.empty-partida { color: #64748b; font-size: 0.88rem; }
.group-block { margin-top: 12px; }
.group-block h3 { margin: 0 0 8px; font-size: 0.92rem; color: #334155; display: flex; align-items: center; gap: 6px; }
.trace-item { border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 10px; overflow: hidden; }
.item-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 14px; background: #f8fafc; cursor: pointer; font-size: 0.9rem; }
.item-row:hover { background: #eff6ff; }
.meta-muted { color: #64748b; font-size: 0.82rem; }
.status-tag { margin-left: auto; font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #e2e8f0; color: #1e293b; }
.rep-chain { list-style: none; margin: 0; padding: 8px 14px 10px 26px; display: flex; flex-direction: column; gap: 6px; background: #fff; }
.rep-chain li { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 6px 10px; border: 1px dashed #cbd5e1; border-radius: 6px; cursor: pointer; font-size: 0.84rem; }
.rep-chain li:hover { background: #f8fafc; border-color: #2563eb; }
.rep-status { margin-left: auto; font-weight: 700; font-size: 0.74rem; }
.rep-status.ok { color: #15803d; }
.rep-status.warn { color: #b45309; }
.no-reps { padding: 8px 14px; font-size: 0.82rem; color: #94a3b8; }
</style>

