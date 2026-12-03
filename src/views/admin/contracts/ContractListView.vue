<script setup lang="ts">
  import { ref, reactive, computed, onMounted } from 'vue'
  import { useRouter } from 'vue-router'
  import { useToast } from 'vue-toastification'
  import { Plus, Search, Eye, Pencil, Trash2, FileSpreadsheet, X } from 'lucide-vue-next'
  import { contratosApi, type ContratoPayload } from '../../../api/contratos'
  import { getAllPages } from '../../../api/paginate'
  import { useAuthStore } from '../../../stores/authStore'
  import { storeToRefs } from 'pinia'

  const router = useRouter()
  const toast = useToast()
  const authStore = useAuthStore()
  const { currentUser } = storeToRefs(authStore)

  const isAdmin = computed(() => [1, 2].includes(Number(currentUser.value?.rol)))

  const contratos = ref<any[]>([])
  const areas = ref<any[]>([])
  const loading = ref(true)
  const search = ref('')
  const filterTipo = ref('')

  const showModal = ref(false)
  const saving = ref(false)
  const editingId = ref<number | null>(null)
  const form = reactive<ContratoPayload>({
    tipo: 'contrato',
    numero: '',
    descripcion: '',
    area_id: null,
    cantidad_partidas: 1,
    estatus: 'activo',
  })

  const tipoBadge = (t: string) => {
    const map: Record<string, string> = { contrato: 'Contrato', oc: 'OC', ot: 'OT' }
    return map[String(t || '').toLowerCase()] || 'Contrato'
  }

  const estatusLabel = (e: string) => {
    const map: Record<string, string> = { activo: 'Activo', cerrado: 'Cerrado', cancelado: 'Cancelado' }
    return map[String(e || '').toLowerCase()] || 'Activo'
  }

  const loadAreas = async () => {
    try {
      const aRes = await getAllPages('/areas')
      areas.value = Array.isArray(aRes?.data) ? aRes.data : []
    } catch {
      areas.value = []
    }
  }

  const loadData = async () => {
    loading.value = true
    try {
      const [cResult, aResult] = await Promise.allSettled([
        contratosApi.list({ per_page: 100 }),
        getAllPages('/areas'),
      ])
      if (cResult.status === 'fulfilled') {
        const cRes = cResult.value
        contratos.value = Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : []
      } else {
        toast.error(cResult.reason?.response?.data?.message || 'Error al cargar contratos/OC/OT')
      }
      if (aResult.status === 'fulfilled') {
        areas.value = Array.isArray(aResult.value?.data) ? aResult.value.data : []
      }
    } finally {
      loading.value = false
    }
  }

  onMounted(loadData)

  const filteredContratos = computed(() => {
    const q = search.value.trim().toLowerCase()
    return contratos.value.filter(c => {
      if (filterTipo.value && c.tipo !== filterTipo.value) return false
      if (!q) return true
      return (
        String(c.numero || '').toLowerCase().includes(q) ||
        String(c.descripcion || '').toLowerCase().includes(q) ||
        String(c.area?.nombre || '').toLowerCase().includes(q)
      )
    })
  })

  const openCreate = () => {
    if (areas.value.length === 0) void loadAreas()
    editingId.value = null
    form.tipo = 'contrato'
    form.numero = ''
    form.descripcion = ''
    form.area_id = null
    form.cantidad_partidas = 1
    form.estatus = 'activo'
    showModal.value = true
  }

  const openEdit = (c: any) => {
    if (areas.value.length === 0) void loadAreas()
    editingId.value = Number(c.id)
    form.tipo = c.tipo || 'contrato'
    form.numero = c.numero || ''
    form.descripcion = c.descripcion || ''
    form.area_id = c.area_id ? Number(c.area_id) : null
    form.cantidad_partidas = Number(c.cantidad_partidas || 1)
    form.estatus = c.estatus || 'activo'
    showModal.value = true
  }

  const saveContrato = async () => {
    if (!form.numero.trim()) {
      toast.warning('Ingresa el número de Contrato, OC u OT')
      return
    }
    saving.value = true
    try {
      const payload: ContratoPayload = {
        tipo: form.tipo,
        numero: form.numero.trim(),
        descripcion: form.descripcion?.trim() || null,
        area_id: form.area_id || null,
        cantidad_partidas: Math.max(1, Number(form.cantidad_partidas || 1)),
        estatus: form.estatus || 'activo',
      }
      if (editingId.value) {
        await contratosApi.update(editingId.value, payload)
        toast.success('Registro actualizado')
      } else {
        await contratosApi.create(payload)
        toast.success('Contrato / OC / OT creado')
      }
      showModal.value = false
      await loadData()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar')
    } finally {
      saving.value = false
    }
  }

  const deleteContrato = async (c: any) => {
    if (!window.confirm(`¿Eliminar ${tipoBadge(c.tipo)} ${c.numero}? Los servicios y tickets vinculados quedarán Sin Contrato/OC/OT.`)) {
      return
    }
    try {
      await contratosApi.remove(c.id)
      toast.success('Eliminado')
      await loadData()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo eliminar')
    }
  }
</script>

<template>
  <div class="contracts-page">
    <header class="page-head">
      <div>
        <h1><FileSpreadsheet :size="24" /> Contrato / OC / OT</h1>
        <p class="subtitle">
          Administra contratos, órdenes de compra y órdenes de trabajo con sus partidas y trazabilidad completa.
        </p>
      </div>
      <button v-if="isAdmin" class="btn-primary" @click="openCreate">
        <Plus :size="18" />
        <span>Nuevo Contrato / OC / OT</span>
      </button>
    </header>

    <div class="filters-bar">
      <div class="search-box">
        <Search :size="16" />
        <input v-model="search" type="text" placeholder="Buscar por número, descripción o cliente/dependencia..." />
      </div>
      <select v-model="filterTipo" class="filter-select">
        <option value="">Todos los tipos</option>
        <option value="contrato">Contrato</option>
        <option value="oc">Orden de Compra (OC)</option>
        <option value="ot">Orden de Trabajo (OT)</option>
      </select>
    </div>

    <div v-if="loading" class="empty-box">Cargando contratos / OC / OT...</div>
    <div v-else-if="filteredContratos.length === 0" class="empty-box">
      No hay contratos, OC ni OT registrados con estos filtros.
    </div>

    <div v-else class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Número</th>
            <th>Cliente (Dependencia / Área)</th>
            <th>Descripción general</th>
            <th>Partidas</th>
            <th>Servicios / Tickets</th>
            <th>Estatus</th>
            <th style="text-align: right;">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in filteredContratos" :key="c.id">
            <td><span class="badge-tipo">{{ tipoBadge(c.tipo) }}</span></td>
            <td><strong>{{ c.numero }}</strong></td>
            <td>{{ c.area?.nombre || 'Sin cliente asignado' }}</td>
            <td class="desc-cell">{{ c.descripcion || '—' }}</td>
            <td><strong>{{ c.cantidad_partidas }}</strong></td>
            <td>
              <span class="count-pill">{{ c.servicios_count ?? 0 }} serv.</span>
              <span class="count-pill">{{ c.tickets_count ?? 0 }} tkt.</span>
            </td>
            <td>
              <span class="status-pill" :class="c.estatus === 'activo' ? 'ok' : 'muted'">
                {{ estatusLabel(c.estatus) }}
              </span>
            </td>
            <td class="actions-cell">
              <button class="btn-outline" @click="router.push({ name: 'contract-detail', params: { id: c.id } })">
                <Eye :size="15" /> Detalle y Trazabilidad
              </button>
              <button v-if="isAdmin" class="btn-icon" title="Editar" @click="openEdit(c)">
                <Pencil :size="15" />
              </button>
              <button v-if="isAdmin" class="btn-icon danger" title="Eliminar" @click="deleteContrato(c)">
                <Trash2 :size="15" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal Crear / Editar -->
    <div v-if="showModal" class="modal-overlay">
      <div class="modal-card">
        <header class="modal-head">
          <h2>{{ editingId ? 'Editar Contrato / OC / OT' : 'Nuevo Contrato / OC / OT' }}</h2>
          <button class="btn-close" @click="showModal = false"><X :size="20" /></button>
        </header>
        <form class="modal-body" @submit.prevent="saveContrato">
          <div class="grid-2">
            <div class="field">
              <label>Tipo *</label>
              <select v-model="form.tipo" required>
                <option value="contrato">Contrato</option>
                <option value="oc">Orden de Compra (OC)</option>
                <option value="ot">Orden de Trabajo (OT)</option>
              </select>
            </div>
            <div class="field">
              <label>Número de Contrato / OC / OT *</label>
              <input v-model="form.numero" type="text" required placeholder="Ej. OC-2026-001" />
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label>Cliente que lo asignó (Área / Subdependencia / Cliente)</label>
              <select v-model="form.area_id">
                <option :value="null">Selecciona cliente / dependencia...</option>
                <option v-for="a in areas" :key="a.id" :value="a.id">{{ a.nombre }}</option>
              </select>
            </div>
            <div class="field">
              <label>Cantidad de partidas *</label>
              <input v-model.number="form.cantidad_partidas" type="number" min="1" max="500" required />
            </div>
          </div>

          <div v-if="editingId" class="field">
            <label>Estatus</label>
            <select v-model="form.estatus">
              <option value="activo">Activo</option>
              <option value="cerrado">Cerrado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </div>

          <div class="field">
            <label>Descripción general</label>
            <textarea v-model="form.descripcion" rows="3" placeholder="Alcance general del contrato, orden de compra o trabajo..."></textarea>
          </div>

          <footer class="modal-foot">
            <button type="button" class="btn-outline" @click="showModal = false">Cancelar</button>
            <button type="submit" class="btn-primary" :disabled="saving">
              {{ saving ? 'Guardando...' : 'Guardar' }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.contracts-page { max-width: 1200px; margin: 0 auto; padding: 1rem; }
.page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
.page-head h1 { display: flex; align-items: center; gap: 10px; margin: 0; font-size: 1.65rem; color: #0f172a; }
.subtitle { margin: 4px 0 0; color: #64748b; font-size: 0.92rem; }
.btn-primary { background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 10px 16px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
.btn-outline { background: #fff; color: #1e40af; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; font-size: 0.82rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
.btn-icon { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px; cursor: pointer; color: #475569; }
.btn-icon.danger { color: #dc2626; }
.filters-bar { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 1rem; }
.search-box { flex: 1; min-width: 240px; display: flex; align-items: center; gap: 8px; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; color: #64748b; }
.search-box input { border: none; outline: none; width: 100%; font-size: 0.92rem; }
.filter-select { background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; font-size: 0.9rem; }
.empty-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 2rem; text-align: center; color: #64748b; }
.table-wrap { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.data-table th, .data-table td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
.data-table th { background: #f8fafc; font-size: 0.78rem; text-transform: uppercase; color: #475569; }
.desc-cell { max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #475569; }
.badge-tipo { background: #eff6ff; color: #1d4ed8; font-weight: 700; font-size: 0.75rem; padding: 3px 8px; border-radius: 999px; }
.count-pill { display: inline-block; background: #f1f5f9; color: #334155; font-size: 0.76rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; margin-right: 4px; }
.status-pill { font-size: 0.75rem; font-weight: 700; padding: 3px 8px; border-radius: 999px; }
.status-pill.ok { background: #dcfce7; color: #15803d; }
.status-pill.muted { background: #e2e8f0; color: #475569; }
.actions-cell { display: flex; justify-content: flex-end; gap: 6px; white-space: nowrap; }
.modal-overlay { position: fixed; inset: 0; background: rgba(15,23,42,0.55); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 80; }
.modal-card { background: #fff; border-radius: 12px; width: 100%; max-width: 600px; overflow: hidden; box-shadow: 0 20px 30px rgba(0,0,0,0.2); }
.modal-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; border-bottom: 1px solid #e2e8f0; }
.modal-head h2 { margin: 0; font-size: 1.1rem; }
.btn-close { background: none; border: none; cursor: pointer; color: #64748b; }
.modal-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .grid-2 { grid-template-columns: 1fr; } }
.field { display: flex; flex-direction: column; gap: 4px; }
.field label { font-size: 0.84rem; font-weight: 600; color: #334155; }
.field input, .field select, .field textarea { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 0.92rem; }
.modal-foot { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }
</style>

