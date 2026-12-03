<script setup lang="ts">
  import { ref, computed, onMounted, watch } from 'vue'
  import {
    Sparkles,
    AlertTriangle,
    CheckCircle2,
    RefreshCw,
    Wrench,
    Repeat,
    Users,
    Cpu,
  } from 'lucide-vue-next'
  import { getToken } from '../../api/session'
  import { appBase } from '../../utils/basePath'

  const props = defineProps<{ selectedTechnician?: number | null }>()
  const iaActiva = ref(false)
  const loading = ref(false)
  const processingQueue = ref(false)
  const justifyingId = ref<number | null>(null)
  const queueMessage = ref('')
  const data = ref<any>(null)

  const currentMonthStr = () => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    return `${y}-${m}`
  }

  const selectedMes = ref(currentMonthStr())

  const getIaEndpoint = () =>
    import.meta.env.DEV ? 'http://localhost:8000/ia_module/api.php' : `${appBase}ia_module/api.php`

  const fetchMetrics = async () => {
    const token = getToken()
    if (!token) {
      iaActiva.value = false
      return
    }

    loading.value = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 5000)

    try {
      const qs = new URLSearchParams({
        action: 'metricas_ia',
        mes: selectedMes.value,
      })
      const resp = await fetch(`${getIaEndpoint()}?${qs.toString()}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      })

      if (!resp.ok) {
        iaActiva.value = false
        return
      }

      const json = await resp.json()
      if (!json?.ok || !json?.ia_activa) {
        iaActiva.value = false
        data.value = null
        return
      }

      iaActiva.value = true
      data.value = json
    } catch {
      // Fallback silencioso para no afectar la vista principal de Métricas
      iaActiva.value = false
    } finally {
      window.clearTimeout(timer)
      loading.value = false
    }
  }

  const toggleJustificarParche = async (parche: any) => {
    const token = getToken()
    if (!token || justifyingId.value !== null) return
    justifyingId.value = parche.analisis_id || parche.ticket_id

    try {
      const resp = await fetch(`${getIaEndpoint()}?action=justificar_parche`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          analisis_id: parche.analisis_id,
          ticket_id: parche.ticket_id,
          tipo_origen: parche.tipo_origen,
          parche_justificado: !parche.parche_justificado,
        }),
      })
      if (resp.ok) {
        await fetchMetrics()
      }
    } catch {
      // silencioso
    } finally {
      justifyingId.value = null
    }
  }

  const procesarColaAhora = async () => {
    const token = getToken()
    if (!token || processingQueue.value) return
    processingQueue.value = true
    queueMessage.value = ''

    try {
      const resp = await fetch(`${getIaEndpoint()}?action=procesar_cola`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      })
      if (resp.ok) {
        const json = await resp.json()
        const r = json?.resultado
        if (r) {
          queueMessage.value = `Cola procesada: ${r.procesados ?? 0} analizados, ${r.errores ?? 0} pendientes/error.`
        }
        await fetchMetrics()
      }
    } catch {
      queueMessage.value = 'No se pudo procesar la cola en este momento.'
    } finally {
      processingQueue.value = false
    }
  }

  const fmtMin = (min: number | null | undefined) => {
    if (min === null || min === undefined) return '—'
    if (min < 60) return `${min} min`
    const hrs = (min / 60).toFixed(1)
    return `${hrs} hrs`
  }

  const visibleSaturacion = computed(() => {
    const list = data.value?.auditoria?.saturacion_tecnicos ?? []
    if (!props.selectedTechnician) return list
    return list.filter((t: any) => Number(t.tecnico_id) === Number(props.selectedTechnician))
  })
  const visibleKpisTecnicos = computed(() => {
    const list = data.value?.kpis_tecnicos ?? []
    if (!props.selectedTechnician) return list
    return list.filter((k: any) => Number(k.tecnico_id) === Number(props.selectedTechnician))
  })

  onMounted(fetchMetrics)
  watch(selectedMes, fetchMetrics)
</script>

<template>
  <section
    v-if="iaActiva && data"
    class="ia-metrics-section bg-white rounded-xl border border-violet-200 shadow-sm p-6 mt-6 space-y-6"
  >
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-violet-100 pb-4">
      <div>
        <div class="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-700 bg-violet-50 px-2.5 py-1 rounded-full mb-1.5">
          <Sparkles :size="14" />
          Inteligencia Operativa IA
          <span v-if="data.config?.piloto_fin" class="text-violet-500 font-medium normal-case">
            · Piloto hasta {{ data.config.piloto_fin }}
          </span>
        </div>
        <h2 class="text-xl font-bold text-gray-900">
          Auditoría Inteligente, Saturación y KPIs de Técnicos
        </h2>
        <p class="text-sm text-gray-500 mt-0.5">
          Análisis automático de fallas, parches temporales, reincidencias ({{ data.config?.dias_ventana_reincidencia ?? 25 }} días) y desempeño técnico.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5" data-html2canvas-ignore="true">
        <input
          v-model="selectedMes"
          type="month"
          class="bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg px-3 py-2 outline-none focus:border-violet-500"
        />
        <button
          v-if="(data.cola_pendiente ?? 0) > 0"
          type="button"
          :disabled="processingQueue"
          @click="procesarColaAhora"
          class="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
        >
          <Cpu :size="14" />
          {{ processingQueue ? 'Analizando...' : `Procesar cola (${data.cola_pendiente})` }}
        </button>
        <button
          type="button"
          :disabled="loading"
          @click="fetchMetrics"
          class="inline-flex items-center gap-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw :size="14" :class="{ 'animate-spin': loading }" />
          Actualizar
        </button>
      </div>
    </div>

    <div
      v-if="queueMessage"
      class="text-xs font-medium text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-3.5 py-2"
    >
      {{ queueMessage }}
    </div>

    <!-- Resumen ejecutivo -->
    <div class="rounded-xl bg-gradient-to-r from-violet-50 via-indigo-50/70 to-white border border-violet-200/80 p-4">
      <div class="text-xs font-bold uppercase tracking-wider text-violet-700 mb-1">
        Resumen ejecutivo del mes
      </div>
      <p class="text-sm text-gray-800 leading-relaxed">
        {{ data.resumen_admin }}
      </p>
    </div>

    <!-- 1. Fallas y equipos del mes -->
    <div>
      <h3 class="text-base font-bold text-gray-800 mb-3">
        1. Fallas y equipos del mes ({{ data.fallas_mes?.total_actividades ?? 0 }} actividades)
      </h3>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
          <div class="text-xs font-bold uppercase text-gray-500 mb-2">Top Equipos</div>
          <ul v-if="data.fallas_mes?.top_equipos?.length" class="space-y-1.5 text-sm">
            <li
              v-for="item in data.fallas_mes.top_equipos"
              :key="item.nombre"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-gray-700 truncate">{{ item.nombre }}</span>
              <span class="font-bold text-gray-900 bg-white border border-gray-200 px-2 py-0.5 rounded-md text-xs">
                {{ item.total }}
              </span>
            </li>
          </ul>
          <p v-else class="text-xs text-gray-400">Sin equipos registrados en el mes.</p>
        </div>

        <div class="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
          <div class="text-xs font-bold uppercase text-gray-500 mb-2">Top Áreas</div>
          <ul v-if="data.fallas_mes?.top_areas?.length" class="space-y-1.5 text-sm">
            <li
              v-for="item in data.fallas_mes.top_areas"
              :key="item.nombre"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-gray-700 truncate">{{ item.nombre }}</span>
              <span class="font-bold text-gray-900 bg-white border border-gray-200 px-2 py-0.5 rounded-md text-xs">
                {{ item.total }}
              </span>
            </li>
          </ul>
          <p v-else class="text-xs text-gray-400">Sin áreas registradas en el mes.</p>
        </div>

        <div class="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
          <div class="text-xs font-bold uppercase text-gray-500 mb-2">Top Categorías IA</div>
          <ul v-if="data.fallas_mes?.top_categorias?.length" class="space-y-1.5 text-sm">
            <li
              v-for="item in data.fallas_mes.top_categorias"
              :key="item.nombre"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-gray-700 truncate">{{ item.nombre }}</span>
              <span class="font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-md text-xs">
                {{ item.total }}
              </span>
            </li>
          </ul>
          <p v-else class="text-xs text-gray-400">Sin categorías registradas en el mes.</p>
        </div>

        <div class="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
          <div class="text-xs font-bold uppercase text-gray-500 mb-2">Top Síntomas Clave</div>
          <ul v-if="data.fallas_mes?.top_sintomas?.length" class="space-y-1.5 text-sm">
            <li
              v-for="item in data.fallas_mes.top_sintomas"
              :key="item.nombre"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-gray-700 truncate" :title="item.nombre">{{ item.nombre }}</span>
              <span class="font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md text-xs">
                {{ item.total }}
              </span>
            </li>
          </ul>
          <p v-else class="text-xs text-gray-400">Aún sin síntomas procesados por Gemini.</p>
        </div>
      </div>
    </div>

    <!-- 2. Auditoría de cierres y saturación -->
    <div class="space-y-4">
      <h3 class="text-base font-bold text-gray-800">
        2. Auditoría de cierres y saturación en tiempo real
      </h3>

      <!-- Saturación en tiempo real -->
      <div class="rounded-xl border border-gray-200 p-4">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Users :size="16" class="text-violet-600" />
            Carga actual por técnico (límite saturación: {{ data.config?.max_tickets_saturado ?? 5 }} activos)
          </div>
        </div>
        <div
          v-if="visibleSaturacion.length"
          class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <div
            v-for="t in visibleSaturacion"
            :key="t.tecnico_id"
            class="flex items-center justify-between gap-2 p-3 rounded-lg border"
            :class="
              t.estado_carga === 'Saturado'
                ? 'border-red-200 bg-red-50/60'
                : t.estado_carga === 'Libre'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-gray-200 bg-gray-50/50'
            "
          >
            <div class="min-w-0">
              <div class="text-sm font-bold text-gray-900 truncate">{{ t.nombre }}</div>
              <div class="text-xs text-gray-500">
                {{ t.especialidad }} · {{ t.tickets_abiertos }} tkt / {{ t.servicios_abiertos }} srv
              </div>
            </div>
            <span
              class="text-xs font-bold px-2.5 py-1 rounded-full shrink-0"
              :class="
                t.estado_carga === 'Saturado'
                  ? 'bg-red-100 text-red-700'
                  : t.estado_carga === 'Libre'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-sky-100 text-sky-700'
              "
            >
              {{ t.estado_carga }} ({{ t.activos_totales }})
            </span>
          </div>
        </div>
        <p v-else class="text-xs text-gray-400">No hay técnicos activos registrados.</p>
      </div>

      <!-- Parches temporales y Reincidencias -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <!-- Parches -->
        <div class="rounded-xl border border-amber-200 bg-amber-50/30 p-4">
          <div class="flex items-center gap-2 text-sm font-bold text-amber-900 mb-3">
            <Wrench :size="16" class="text-amber-600" />
            Parches temporales detectados ({{ data.auditoria?.parches?.length ?? 0 }})
          </div>
          <div v-if="data.auditoria?.parches?.length" class="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            <div
              v-for="p in data.auditoria.parches"
              :key="`${p.tipo_origen}-${p.ticket_id}`"
              class="bg-white border border-amber-200/80 rounded-lg p-3 flex flex-col gap-1.5"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-gray-900">{{ p.folio }} · {{ p.tecnico }}</span>
                <span class="text-xs text-gray-400">{{ p.fecha }}</span>
              </div>
              <div class="text-xs text-gray-700 font-medium">{{ p.asunto }}</div>
              <div class="text-xs text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded">
                {{ p.motivo_parche_texto }}
              </div>
              <div class="flex items-center justify-between mt-1">
                <span class="text-[11px] font-semibold text-gray-500">{{ p.categoria_ia }}</span>
                <button
                  type="button"
                  :disabled="justifyingId === (p.analisis_id || p.ticket_id)"
                  @click="toggleJustificarParche(p)"
                  class="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md border transition-colors cursor-pointer"
                  :class="
                    p.parche_justificado
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-white border-amber-300 text-amber-800 hover:bg-amber-50'
                  "
                >
                  <CheckCircle2 v-if="p.parche_justificado" :size="13" />
                  <AlertTriangle v-else :size="13" />
                  {{ p.parche_justificado ? 'Parche justificado' : 'Marcar como justificado' }}
                </button>
              </div>
            </div>
          </div>
          <p v-else class="text-xs text-gray-500">
            Sin parches temporales detectados en este mes.
          </p>
        </div>

        <!-- Reincidencias -->
        <div class="rounded-xl border border-rose-200 bg-rose-50/30 p-4">
          <div class="flex items-center gap-2 text-sm font-bold text-rose-900 mb-3">
            <Repeat :size="16" class="text-rose-600" />
            Reincidencias en ventana de {{ data.config?.dias_ventana_reincidencia ?? 25 }} días ({{ data.auditoria?.reincidencias?.length ?? 0 }})
          </div>
          <div v-if="data.auditoria?.reincidencias?.length" class="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            <div
              v-for="r in data.auditoria.reincidencias"
              :key="`${r.tipo_origen}-${r.ticket_id}`"
              class="bg-white border border-rose-200/80 rounded-lg p-3 flex flex-col gap-1"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-gray-900">{{ r.folio }} · {{ r.tecnico }}</span>
                <span class="text-xs text-gray-400">{{ r.fecha }}</span>
              </div>
              <div class="text-xs text-gray-700">{{ r.asunto }}</div>
              <div class="text-xs text-rose-700 font-medium">
                Reincidencia del cierre previo #{{ r.ticket_reincidencia_id }} · {{ r.categoria_ia }}
              </div>
            </div>
          </div>
          <p v-else class="text-xs text-gray-500">
            Sin reincidencias detectadas en este mes.
          </p>
        </div>
      </div>
    </div>

    <!-- 3. KPIs de evaluación de técnicos -->
    <div>
      <h3 class="text-base font-bold text-gray-800 mb-3">
        3. KPIs de evaluación de técnicos (MTTR, FTFR y Cierre Definitivo)
      </h3>
      <div class="overflow-x-auto rounded-xl border border-gray-200">
        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-200">
            <tr>
              <th class="px-4 py-3">Técnico</th>
              <th class="px-4 py-3 text-center">Volumen</th>
              <th class="px-4 py-3">MTTR por especialidad</th>
              <th class="px-4 py-3 text-center">Cierre sin reincidencia</th>
              <th class="px-4 py-3 text-center">Cierre definitivo</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="k in visibleKpisTecnicos" :key="k.tecnico_id" class="hover:bg-gray-50/70">
              <td class="px-4 py-3 font-semibold text-gray-900">
                {{ k.nombre }}
                <span
                  v-if="k.archivado"
                  class="ml-1 text-[10px] font-semibold uppercase bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded"
                >
                  Archivado
                </span>
              </td>
              <td class="px-4 py-3 text-center font-bold text-gray-800">
                {{ k.volumen_cerrado }}
              </td>
              <td class="px-4 py-3">
                <div class="text-xs font-semibold text-gray-700 mb-1">
                  Global: {{ fmtMin(k.mttr_min) }}
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="esp in k.especialidades"
                    :key="esp.especialidad"
                    class="text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-md"
                  >
                    {{ esp.especialidad }}: {{ fmtMin(esp.mttr_min) }} ({{ esp.volumen }})
                  </span>
                </div>
              </td>
              <td class="px-4 py-3 text-center">
                <span
                  class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold"
                  :class="
                    k.ftfr_pct === null || k.ftfr_pct === undefined
                      ? 'bg-gray-100 text-gray-500'
                      : k.ftfr_pct >= 85
                        ? 'bg-emerald-100 text-emerald-700'
                        : k.ftfr_pct >= 70
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-red-100 text-red-700'
                  "
                >
                  {{ k.ftfr_pct !== null && k.ftfr_pct !== undefined ? `${k.ftfr_pct}%` : 'N/D' }}
                </span>
              </td>
              <td class="px-4 py-3 text-center">
                <span
                  class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold"
                  :class="
                    k.tasa_cierre_definitivo_pct === null || k.tasa_cierre_definitivo_pct === undefined
                      ? 'bg-gray-100 text-gray-500'
                      : k.tasa_cierre_definitivo_pct >= 90
                        ? 'bg-emerald-100 text-emerald-700'
                        : k.tasa_cierre_definitivo_pct >= 75
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-red-100 text-red-700'
                  "
                >
                  {{
                    k.tasa_cierre_definitivo_pct !== null && k.tasa_cierre_definitivo_pct !== undefined
                      ? `${k.tasa_cierre_definitivo_pct}%`
                      : 'N/D'
                  }}
                </span>
                <div
                  v-if="k.parches_injustificados > 0 || k.parches_justificados > 0"
                  class="text-[11px] text-gray-500 mt-0.5"
                >
                  {{ k.parches_injustificados }} sin just. / {{ k.parches_justificados }} just.
                </div>
              </td>
            </tr>
            <tr v-if="!visibleKpisTecnicos.length">
              <td colspan="5" class="px-4 py-6 text-center text-xs text-gray-400">
                Sin cierres registrados en este periodo para calcular KPIs.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

