<script setup lang="ts">
  import { ref, watch, onMounted } from 'vue'
  import { Sparkles, Check, AlertTriangle, UserCheck } from 'lucide-vue-next'
  import { getToken } from '../../api/session'
  import { appBase } from '../../utils/basePath'

  interface RecomendacionTecnico {
    ranking: number
    tecnico_id: number
    nombre: string
    rol: number
    especialidad: string
    score: number
    activos_actuales: number
    max_tickets_saturado: number
    estado_carga: 'Libre' | 'Normal' | 'Saturado' | string
    motivo: string
  }

  const props = defineProps<{
    tipoOrigen: 'ticket' | 'servicio_programado'
    referenciaId?: number | null
    categoria?: string
    selectedTechnicianId?: number | string | null
  }>()

  const emit = defineEmits<{
    (e: 'select', tecnicoId: number): void
  }>()

  const iaActiva = ref(false)
  const recomendaciones = ref<RecomendacionTecnico[]>([])
  const especialidadRequerida = ref<string | null>(null)
  const sintomaClave = ref<string | null>(null)
  const resumenTicket = ref<string | null>(null)

  const getIaEndpoint = () =>
    import.meta.env.DEV ? 'http://localhost:8000/ia_module/api.php' : `${appBase}ia_module/api.php`

  const fetchRecomendaciones = async () => {
    const token = getToken()
    if (!token) {
      iaActiva.value = false
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 2000)

    try {
      const qs = new URLSearchParams({
        action: 'recomendar_tecnico',
        tipo_origen: props.tipoOrigen,
      })
      if (props.referenciaId && Number(props.referenciaId) > 0) {
        qs.set('referencia_id', String(props.referenciaId))
      }
      if (props.categoria && props.categoria.trim()) {
        qs.set('categoria', props.categoria.trim())
      }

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

      const data = await resp.json()
      if (!data?.ok || !data?.ia_activa || !Array.isArray(data.recomendaciones)) {
        iaActiva.value = false
        recomendaciones.value = []
        return
      }

      iaActiva.value = true
      recomendaciones.value = data.recomendaciones
      especialidadRequerida.value = data.especialidad_requerida || data.categoria_detectada || null
      sintomaClave.value = data.sintoma_clave || null
      resumenTicket.value = data.resumen_ticket || null
    } catch {
      // Fallback silencioso: nunca interrumpe el flujo normal de asignación
      iaActiva.value = false
      recomendaciones.value = []
    } finally {
      window.clearTimeout(timer)
    }
  }

  const isSelected = (techId: number) =>
    props.selectedTechnicianId !== null &&
    props.selectedTechnicianId !== undefined &&
    props.selectedTechnicianId !== '' &&
    Number(props.selectedTechnicianId) === Number(techId)

  const cargaClass = (estado: string) => {
    const norm = String(estado || '').toLowerCase()
    if (norm === 'saturado') return 'carga-saturado'
    if (norm === 'libre') return 'carga-libre'
    return 'carga-normal'
  }

  onMounted(fetchRecomendaciones)
  watch(
    () => [props.tipoOrigen, props.referenciaId, props.categoria],
    () => {
      fetchRecomendaciones()
    }
  )
</script>

<template>
  <div v-if="iaActiva && recomendaciones.length > 0" class="ia-rec-box">
    <div class="ia-rec-header">
      <div class="ia-rec-title">
        <Sparkles :size="14" class="ia-icon" />
        <span>Sugerencia IA (Top 3)</span>
      </div>
      <span v-if="especialidadRequerida" class="ia-esp-pill">
        {{ especialidadRequerida }}
      </span>
    </div>

    <p v-if="sintomaClave || resumenTicket" class="ia-hint">
      <strong v-if="sintomaClave">{{ sintomaClave }}.</strong>
      {{ resumenTicket || '' }}
    </p>

    <div class="ia-rec-list">
      <button
        v-for="rec in recomendaciones"
        :key="rec.tecnico_id"
        type="button"
        class="ia-rec-item"
        :class="{ selected: isSelected(rec.tecnico_id) }"
        @click="emit('select', rec.tecnico_id)"
      >
        <div class="ia-rec-top">
          <div class="ia-rec-left">
            <span class="ia-rank" :class="'rank-' + rec.ranking">{{ rec.ranking }}°</span>
            <span class="ia-name">{{ rec.nombre }}</span>
          </div>
          <div class="ia-rec-badges">
            <span class="ia-score" title="Puntaje de afinidad IA (0-100)">{{ rec.score }}/100</span>
            <span class="ia-carga" :class="cargaClass(rec.estado_carga)">
              <AlertTriangle v-if="rec.estado_carga === 'Saturado'" :size="11" />
              {{ rec.estado_carga }} ({{ rec.activos_actuales }})
            </span>
          </div>
        </div>
        <div class="ia-rec-bottom">
          <span class="ia-motivo">{{ rec.motivo }}</span>
          <span class="ia-pick">
            <Check v-if="isSelected(rec.tecnico_id)" :size="13" />
            <UserCheck v-else :size="13" />
            {{ isSelected(rec.tecnico_id) ? 'Seleccionado' : 'Elegir' }}
          </span>
        </div>
      </button>
    </div>
  </div>
</template>

<style scoped>
  .ia-rec-box {
    margin-top: 0.75rem;
    padding: 0.75rem;
    border-radius: 10px;
    border: 1px solid #ddd6fe;
    background: linear-gradient(180deg, #f5f3ff 0%, #ffffff 100%);
  }

  .ia-rec-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.45rem;
    flex-wrap: wrap;
  }

  .ia-rec-title {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.78rem;
    font-weight: 700;
    color: #5b21b6;
    letter-spacing: 0.02em;
  }

  .ia-icon {
    color: #7c3aed;
    flex-shrink: 0;
  }

  .ia-esp-pill {
    font-size: 0.7rem;
    font-weight: 600;
    color: #4c1d95;
    background: #ede9fe;
    padding: 2px 8px;
    border-radius: 999px;
  }

  .ia-hint {
    margin: 0 0 0.55rem;
    font-size: 0.76rem;
    line-height: 1.35;
    color: #475569;
  }

  .ia-rec-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .ia-rec-item {
    width: 100%;
    text-align: left;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 0.55rem 0.65rem;
    cursor: pointer;
    transition: all 0.15s ease;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .ia-rec-item:hover {
    border-color: #a78bfa;
    box-shadow: 0 2px 8px rgba(124, 58, 237, 0.1);
  }

  .ia-rec-item.selected {
    border-color: #7c3aed;
    background: #faf5ff;
    box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.14);
  }

  .ia-rec-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .ia-rec-left {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }

  .ia-rank {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 22px;
    height: 20px;
    padding: 0 5px;
    border-radius: 6px;
    font-size: 0.72rem;
    font-weight: 800;
    background: #e2e8f0;
    color: #334155;
  }

  .ia-rank.rank-1 {
    background: #7c3aed;
    color: #ffffff;
  }

  .ia-rank.rank-2 {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .ia-name {
    font-size: 0.84rem;
    font-weight: 700;
    color: #0f172a;
  }

  .ia-rec-badges {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .ia-score {
    font-size: 0.72rem;
    font-weight: 700;
    color: #4c1d95;
    background: #ede9fe;
    padding: 2px 6px;
    border-radius: 6px;
  }

  .ia-carga {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 0.7rem;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
  }

  .carga-libre {
    background: #dcfce7;
    color: #15803d;
  }

  .carga-normal {
    background: #e0f2fe;
    color: #0369a1;
  }

  .carga-saturado {
    background: #fee2e2;
    color: #b91c1c;
  }

  .ia-rec-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .ia-motivo {
    font-size: 0.73rem;
    color: #64748b;
    line-height: 1.3;
  }

  .ia-pick {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 0.72rem;
    font-weight: 600;
    color: #6d28d9;
    white-space: nowrap;
    flex-shrink: 0;
  }
</style>

