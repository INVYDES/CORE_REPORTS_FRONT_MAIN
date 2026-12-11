<script setup lang="ts">
  import { ref, computed, onMounted } from 'vue'
  import { useRouter } from 'vue-router'
  import { Save, Upload, Download, FileCode2, X } from 'lucide-vue-next'

  import { serviciosApi } from '../../../api/servicios'
  import { areasApi } from '../../../api/areas'
  import { contratosApi } from '../../../api/contratos'
  import client from '../../../api/client'
  import { useToast } from 'vue-toastification'
  import IaTechRecommendations from '../../../components/ia/IaTechRecommendations.vue'
  import {
    parseMsProjectXml,
    buildSampleMsProjectXml,
    downloadXmlFile,
    type MsProjectImportedTask,
  } from '../../../utils/msProjectXml'

  const router = useRouter()
  const toast = useToast()

  const realAreas = ref<any[]>([])
  const realTechs = ref<any[]>([])
  const realContratos = ref<any[]>([])
  const availableSubareas = computed(() => {
    if (realAreas.value.length) return realAreas.value
    return []
  })
  const availableTechnicians = computed(() => realTechs.value)

  onMounted(async () => {
    try {
      const cRes = await contratosApi.list({ per_page: 100 })
      const cList = cRes.data || cRes
      realContratos.value = Array.isArray(cList) ? cList : []
    } catch {}
    try {
      const res = await areasApi.list()
      const list = res.data || res
      const arr = Array.isArray(list) ? list : []
      realAreas.value = arr.map((a: any) => ({
        idSubdependencia: a.id,
        idDependencia: a.dependencia_id,
        nombre: a.nombre,
      }))
    } catch {}
    try {
      const u = await client.get('/tecnicos').then(r => r.data)
      const list = u.data || u
      realTechs.value = Array.isArray(list)
        ? list
            .filter((x: any) => Number(x.rol) === 3 || Number(x.rol) === 5)
            .map((x: any) => ({ idUsuario: x.id, nombre: x.nombre, apellidos: x.apellidos }))
        : []
    } catch {}
  })

  const isSubmitting = ref(false)
  const formData = ref({
    idSubdependencia: null as number | null,
    solicitante: '',
    cargo: '',
    asunto: '',
    sinContrato: false,
    contratoId: null as number | null,
    partidaNumero: 1 as number | null,
    prioridad: 'Media',
    prioridadApi: 'media',
    asignadoA: '' as string | number, // ahora guarda id
    categoria: 'preventivo' as string,
    fechaAsignacion: '',
    fechaVencimiento: '',
    descripcion: '',
  })

  const selectedContrato = computed(() =>
    realContratos.value.find((c: any) => Number(c.id) === Number(formData.value.contratoId)) || null
  )
  const availablePartidas = computed(() => {
    const count = Math.max(1, Number(selectedContrato.value?.cantidad_partidas || 1))
    return Array.from({ length: count }, (_, i) => i + 1)
  })
  const onContratoChange = () => {
    formData.value.partidaNumero = 1
  }
  const onSinContratoChange = () => {
    if (formData.value.sinContrato) {
      formData.value.contratoId = null
      formData.value.partidaNumero = null
    } else if (!formData.value.partidaNumero) {
      formData.value.partidaNumero = 1
    }
  }

  const xmlInputRef = ref<HTMLInputElement | null>(null)
  const showImportModal = ref(false)
  const isImporting = ref(false)
  const importedTasks = ref<MsProjectImportedTask[]>([])
  const importDefaults = ref({
    areaId: null as number | null,
    sinContrato: true,
    contratoId: null as number | null,
    partidaNumero: 1 as number | null,
    usuarioAsignadoId: '' as number | '',
  })

  const selectedImportCount = computed(
    () => importedTasks.value.filter(t => t.include && t.asunto.trim() !== '').length
  )

  const onDownloadSampleXml = () => {
    downloadXmlFile(buildSampleMsProjectXml(), 'programa_trabajo_ejemplo_msproject.xml')
    toast.success('Ejemplo .xml para MS Project descargado')
  }

  const triggerXmlUpload = () => {
    xmlInputRef.value?.click()
  }

  const onXmlFileSelected = async (event: Event) => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseMsProjectXml(text, {
        techs: realTechs.value,
        areas: realAreas.value,
        contratos: realContratos.value,
      })
      if (parsed.length === 0) {
        toast.warning('No se encontraron actividades ejecutables en el archivo XML.')
        return
      }
      importedTasks.value = parsed
      importDefaults.value = {
        areaId: formData.value.idSubdependencia,
        sinContrato: true,
        contratoId: null,
        partidaNumero: 1,
        usuarioAsignadoId: '',
      }
      showImportModal.value = true
    } catch (e: any) {
      toast.error(e?.message || 'No se pudo leer el archivo XML de MS Project.')
    } finally {
      input.value = ''
    }
  }

  const confirmImportXml = async () => {
    const toImport = importedTasks.value.filter(t => t.include && t.asunto.trim() !== '')
    if (toImport.length === 0 || isImporting.value) return

    if (!importDefaults.value.sinContrato && !importDefaults.value.contratoId) {
      toast.warning('Selecciona un Contrato por defecto o marca "Sin Contrato/OC/OT".')
      return
    }

    isImporting.value = true
    try {
      const payloadItems = toImport.map(t => {
        const finalContratoId = t.contratoId ?? (importDefaults.value.sinContrato ? null : importDefaults.value.contratoId)
        const finalPartida = finalContratoId
          ? (t.partidaNumero || importDefaults.value.partidaNumero || 1)
          : null
        const finalAreaId = t.areaId ?? importDefaults.value.areaId
        const finalTechId = t.usuarioAsignadoId !== '' ? t.usuarioAsignadoId : importDefaults.value.usuarioAsignadoId

        return {
          asunto: t.asunto,
          descripcion: t.descripcion || 'Actividad importada desde Microsoft Project',
          categoria: t.categoria,
          prioridad: t.prioridad,
          fecha_asignacion: t.fechaAsignacion,
          fecha_vencimiento: t.fechaVencimiento,
          solicitante: t.solicitante || 'Programa MS Project',
          area_id: finalAreaId,
          contrato_id: finalContratoId,
          partida_numero: finalPartida,
          usuario_asignado_id: finalTechId !== '' ? Number(finalTechId) : null,
        }
      })

      const res = await serviciosApi.importBulk(payloadItems)
      toast.success(res?.message || `${payloadItems.length} servicios programados importados.`)
      showImportModal.value = false
      router.push({ name: 'schedule-list' })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Error al importar actividades desde XML.')
    } finally {
      isImporting.value = false
    }
  }

  const submitService = async () => {
    if (isSubmitting.value) return
    if (!formData.value.sinContrato && !formData.value.contratoId) {
      toast.warning('Selecciona un Contrato/OC/OT y partida, o marca "Sin Contrato/OC/OT".')
      return
    }
    isSubmitting.value = true
    try {
      const payload: any = {
        area_id: formData.value.idSubdependencia,
        solicitante: formData.value.solicitante,
        cargo: formData.value.cargo,
        asunto: formData.value.asunto,
        contrato_id: formData.value.sinContrato ? null : formData.value.contratoId,
        partida_numero: formData.value.sinContrato ? null : (formData.value.partidaNumero || 1),
        prioridad: formData.value.prioridad,
        categoria: formData.value.categoria,
        fecha_asignacion: formData.value.fechaAsignacion,
        fecha_vencimiento: formData.value.fechaVencimiento,
        descripcion: formData.value.descripcion,
      }
      if (formData.value.asignadoA) payload.usuario_asignado_id = Number(formData.value.asignadoA)
      const res = await serviciosApi.create(payload)
      toast.success(`Servicio ${res.folio} programado`)
      router.push({ name: 'schedule-list' })
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message ||
          JSON.stringify(e?.response?.data?.errors) ||
          'Error al programar servicio'
      )
    } finally {
      isSubmitting.value = false
    }
  }
  const autoResize = (event: Event) => {
    const target = event.target as HTMLTextAreaElement
    target.style.height = 'auto' // Reset height
    target.style.height = `${target.scrollHeight}px` // Set to scroll height
  }
</script>
<!-------------------------------------------------------------------------------------------------------->
<template>
  <div class="page-container-create-service">
    <!-- Header -->
    <header class="form-header">
      <h1>Programar Nuevo Servicio</h1>
      <p class="subtitle">Complete los detalles para agendar la actividad de mantenimiento.</p>
    </header>

    <!-- Body card -->
    <div class="card form-card">
      <form @submit.prevent="submitService" class="ticket-form">
        <div class="form-grid">
          <div class="form-group">
            <label>Dependencia / Área *</label>
            <select v-model="formData.idSubdependencia" required class="fat-input select-arrow">
              <option :value="null">Selecciona un área...</option>
              <option
                v-for="area in availableSubareas"
                :key="area.idSubdependencia"
                :value="area.idSubdependencia"
              >
                {{ area.nombre }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label>Solicitante *</label>
            <input
              type="text"
              v-model="formData.solicitante"
              required
              placeholder="Nombre completo"
              class="fat-input"
            />
          </div>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label>Cargo</label>
            <input
              type="text"
              v-model="formData.cargo"
              placeholder="Ej. Gerente de Producción"
              class="fat-input"
            />
          </div>

          <div class="form-group">
            <label>Asunto *</label>
            <input
              type="text"
              v-model="formData.asunto"
              required
              placeholder="Resumen corto del servicio"
              class="fat-input"
            />
          </div>
        </div>

        <!-- Contrato / OC / OT (después de Asunto y previo a Categoría) -->
        <div class="form-group" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px;">
            <label style="margin: 0;">Contrato / OC / OT</label>
            <label style="display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; color: #334155;">
              <input type="checkbox" v-model="formData.sinContrato" @change="onSinContratoChange" />
              <span>Sin Contrato/OC/OT</span>
            </label>
          </div>
          <div v-if="!formData.sinContrato" class="form-grid" style="margin-bottom: 0;">
            <div class="form-group" style="margin-bottom: 0;">
              <label>Contrato / OC / OT *</label>
              <select v-model="formData.contratoId" @change="onContratoChange" required class="fat-input select-arrow">
                <option :value="null">Selecciona un contrato / OC / OT...</option>
                <option v-for="c in realContratos" :key="c.id" :value="c.id">
                  {{ String(c.tipo || 'contrato').toUpperCase() }}: {{ c.numero }}{{ c.area?.nombre ? ` — ${c.area.nombre}` : '' }}
                </option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label>Partida *</label>
              <select v-model="formData.partidaNumero" :disabled="!formData.contratoId" required class="fat-input select-arrow">
                <option v-for="p in availablePartidas" :key="p" :value="p">
                  Partida {{ p }}
                </option>
              </select>
            </div>
          </div>
          <p v-else style="margin: 0; font-size: 0.85rem; color: #64748b;">
            Este servicio y sus reportes no quedarán vinculados a ningún contrato.
          </p>
        </div>

        <div class="form-group">
          <label>Categoría *</label>
          <select v-model="formData.categoria" class="fat-input select-arrow" required>
            <option value="preventivo">Mantenimiento Preventivo</option>
            <option value="correctivo">Mantenimiento Correctivo</option>
            <option value="instalacion">Instalación</option>
            <option value="mejora">Mejora</option>
            <option value="diagnostico">Diagnóstico</option>
          </select>
        </div>

        <div class="form-group">
          <label>Asignar a Técnico</label>
          <select v-model="formData.asignadoA" class="fat-input select-arrow">
            <option value="">Sin asignar por ahora</option>
            <option
              v-for="tech in availableTechnicians"
              :key="tech.idUsuario"
              :value="tech.idUsuario"
            >
              {{ tech.nombre }} {{ tech.apellidos }}
            </option>
          </select>
          <IaTechRecommendations
            tipo-origen="servicio_programado"
            :categoria="formData.categoria"
            :selected-technician-id="formData.asignadoA"
            @select="id => (formData.asignadoA = id)"
          />
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label>Fecha de Asignación *</label>
            <input type="date" v-model="formData.fechaAsignacion" required class="fat-input" />
          </div>

          <div class="form-group">
            <label>Fecha de Vencimiento (Límite) *</label>
            <input type="date" v-model="formData.fechaVencimiento" required class="fat-input" />
          </div>
        </div>

        <div class="form-group">
          <label>Prioridad *</label>
          <div class="priority-selector">
            <label class="priority-chip" :class="{ 'active-baja': formData.prioridad === 'Baja' }">
              <input type="radio" v-model="formData.prioridad" value="Baja" name="prioridad" />
              <span>! Baja</span>
            </label>

            <label
              class="priority-chip"
              :class="{ 'active-media': formData.prioridad === 'Media' }"
            >
              <input type="radio" v-model="formData.prioridad" value="Media" name="prioridad" />
              <span>!! Media</span>
            </label>

            <label class="priority-chip" :class="{ 'active-alta': formData.prioridad === 'Alta' }">
              <input type="radio" v-model="formData.prioridad" value="Alta" name="prioridad" />
              <span>!!! Alta</span>
            </label>
          </div>
        </div>

        <div class="form-group">
          <label>Descripción detallada *</label>
          <textarea
            v-model="formData.descripcion"
            required
            rows="4"
            @input="autoResize"
            placeholder="Describa la actividad a realizar, equipos involucrados, refacciones necesarias..."
            class="fat-input textarea overflow-hidden"
          ></textarea>
        </div>

        <div class="divider"></div>

        <div class="form-actions">
          <div class="form-actions-group">
            <input
              ref="xmlInputRef"
              type="file"
              accept=".xml,text/xml,application/xml"
              class="hidden"
              @change="onXmlFileSelected"
            />
            <button
              type="button"
              @click="triggerXmlUpload"
              class="btn-xml-import"
            >
              <Upload :size="15" />
              <span>Importar .xml (MS Project)</span>
            </button>
            <button
              type="button"
              @click="onDownloadSampleXml"
              class="btn-xml-sample"
            >
              <Download :size="15" />
              <span>Ejemplo .xml</span>
            </button>
          </div>
          <div class="form-actions-group">
            <button type="button" @click="router.back()" class="btn-cancelar">Cancelar</button>
            <button type="submit" class="btn-enviar" :disabled="isSubmitting">
              <Save :size="15" style="margin-right: 6px" />
              {{ isSubmitting ? 'Programando...' : 'Programar Servicio' }}
            </button>
          </div>
        </div>
      </form>
    </div>

    <!-- Modal de Vista Previa Importación MS Project (.xml) -->
    <div
      v-if="showImportModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      @click.self="showImportModal = false"
    >
      <div class="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div class="flex items-center gap-2">
            <FileCode2 :size="20" class="text-indigo-600" />
            <div>
              <h3 class="text-base font-bold text-slate-900 m-0">Importar Actividades desde MS Project (.xml)</h3>
              <p class="text-xs text-slate-500 m-0">
                Se detectaron {{ importedTasks.length }} actividades. Revisa y ajusta antes de programar.
              </p>
            </div>
          </div>
          <button type="button" @click="showImportModal = false" class="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X :size="20" />
          </button>
        </div>

        <!-- Valores por defecto globales -->
        <div class="px-5 py-3 bg-indigo-50/60 border-b border-indigo-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Área por defecto (si falta en XML)</label>
            <select v-model="importDefaults.areaId" class="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
              <option :value="null">Sin área por defecto</option>
              <option v-for="a in availableSubareas" :key="a.idSubdependencia" :value="a.idSubdependencia">
                {{ a.nombre }}
              </option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Técnico por defecto (si falta en XML)</label>
            <select v-model="importDefaults.usuarioAsignadoId" class="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
              <option value="">Sin asignar</option>
              <option v-for="t in availableTechnicians" :key="t.idUsuario" :value="t.idUsuario">
                {{ t.nombre }} {{ t.apellidos }}
              </option>
            </select>
          </div>
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="font-semibold text-slate-700">Contrato / OC / OT</label>
              <label class="inline-flex items-center gap-1 text-slate-600 cursor-pointer">
                <input type="checkbox" v-model="importDefaults.sinContrato" />
                <span>Sin contrato</span>
              </label>
            </div>
            <select
              v-if="!importDefaults.sinContrato"
              v-model="importDefaults.contratoId"
              class="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option :value="null">Selecciona contrato...</option>
              <option v-for="c in realContratos" :key="c.id" :value="c.id">
                {{ c.tipo }} {{ c.numero }}
              </option>
            </select>
            <span v-else class="inline-block text-[11px] text-slate-500 pt-1">Se importarán sin contrato asignado</span>
          </div>
        </div>

        <!-- Tabla de actividades -->
        <div class="overflow-auto flex-1 p-4">
          <table class="w-full border-collapse text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-700 text-left">
                <th class="p-2 border-b">Usar</th>
                <th class="p-2 border-b">Actividad (Asunto)</th>
                <th class="p-2 border-b">Categoría</th>
                <th class="p-2 border-b">Prioridad</th>
                <th class="p-2 border-b">Inicio</th>
                <th class="p-2 border-b">Fin</th>
                <th class="p-2 border-b">Técnico</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="task in importedTasks" :key="task.uid" class="border-b border-slate-100 hover:bg-slate-50">
                <td class="p-2 text-center">
                  <input type="checkbox" v-model="task.include" />
                </td>
                <td class="p-2 min-w-[200px]">
                  <input
                    v-model="task.asunto"
                    type="text"
                    class="w-full border border-slate-200 rounded px-2 py-1 text-xs"
                  />
                  <span v-if="task.fase" class="text-[10px] text-slate-400 block mt-0.5">{{ task.fase }}</span>
                </td>
                <td class="p-2">
                  <select v-model="task.categoria" class="border border-slate-200 rounded px-1.5 py-1 text-xs">
                    <option value="preventivo">Preventivo</option>
                    <option value="correctivo">Correctivo</option>
                    <option value="instalacion">Instalación</option>
                    <option value="mejora">Mejora</option>
                    <option value="diagnostico">Diagnóstico</option>
                  </select>
                </td>
                <td class="p-2">
                  <select v-model="task.prioridad" class="border border-slate-200 rounded px-1.5 py-1 text-xs">
                    <option value="Baja">Baja</option>
                    <option value="Media">Media</option>
                    <option value="Alta">Alta</option>
                  </select>
                </td>
                <td class="p-2">
                  <input v-model="task.fechaAsignacion" type="datetime-local" class="border border-slate-200 rounded px-1.5 py-1 text-xs" />
                </td>
                <td class="p-2">
                  <input v-model="task.fechaVencimiento" type="datetime-local" class="border border-slate-200 rounded px-1.5 py-1 text-xs" />
                </td>
                <td class="p-2">
                  <select v-model="task.usuarioAsignadoId" class="border border-slate-200 rounded px-1.5 py-1 text-xs max-w-[150px]">
                    <option value="">(Por defecto)</option>
                    <option v-for="t in availableTechnicians" :key="t.idUsuario" :value="t.idUsuario">
                      {{ t.nombre }} {{ t.apellidos }}
                    </option>
                  </select>
                  <span v-if="task.recursoOriginal && task.usuarioAsignadoId === ''" class="block text-[10px] text-amber-600 mt-0.5">
                    XML: {{ task.recursoOriginal }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            @click="showImportModal = false"
            class="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmImportXml"
            :disabled="selectedImportCount === 0 || isImporting"
            class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {{ isImporting ? 'Importando...' : `Importar ${selectedImportCount} actividades` }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
  .page-container-create-service {
    max-width: 800px;
    margin: 0 auto;
    padding: 1rem;
  }

  /* --- HEADER --- */
  .form-header {
    margin-bottom: 1.5rem;

    h1 {
      font-size: 1.8rem;
      color: #0f172a;
      margin: 0.5rem 0 0.2rem 0;
    }

    .subtitle {
      color: #64748b;
      font-size: 0.95rem;
      margin: 0;
    }
  }

  /* --- CARDS & GRID --- */
  .card {
    background: white;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    padding: 1.5rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr; /* MOBILE FIRST */
    gap: 1.2rem;
    margin-bottom: 1.2rem;
  }

  @media (min-width: 768px) {
    .form-grid {
      grid-template-columns: 1fr 1fr; /* DESKTOP */
    }
  }

  /* --- INPUTS --- */
  .form-group {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-bottom: 1.2rem;

    label {
      font-size: 0.85rem;
      font-weight: 600;
      color: #475569;
    }
  }

  .fat-input {
    width: 100%;
    box-sizing: border-box;
    min-height: 48px;
    padding: 0.8rem 1rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 1rem;
    color: #334155;
    background: white;
    transition: border-color 0.2s;

    &:focus {
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
      outline: none;
    }

    &::placeholder {
      color: #94a3b8;
    }
  }

  .select-arrow {
    cursor: pointer;
    appearance: none;
    background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e");
    background-repeat: no-repeat;
    background-position: right 1rem center;
    background-size: 1em;
  }

  .textarea {
    resize: vertical;
    min-height: 100px;
  }

  /* --- PRIORITY CHIPS --- */
  .priority-selector {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .priority-chip {
    flex: 1;
    text-align: center;
    min-height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: white;
    color: #64748b;
    font-weight: 600;
    font-size: 0.95rem;
    cursor: pointer;
    transition: all 0.2s;

    input {
      display: none;
    }

    &.active-baja {
      background: #f1f5f9;
      border-color: #94a3b8;
      color: #475569;
    }
    &.active-media {
      background: #ffedd5;
      border-color: #f97316;
      color: #c2410c;
    }
    &.active-alta {
      background: #fee2e2;
      border-color: #ef4444;
      color: #b91c1c;
    }
  }

  /* --- ACTIONS --- */
  .divider {
    height: 1px;
    background: #e2e8f0;
    width: 100%;
    margin: 1.5rem 0;
  }

  .form-actions {
    display: flex;
    gap: 0.5rem;
    flex-direction: column-reverse;
  }

  .form-actions-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  @media (min-width: 768px) {
    .form-actions {
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .form-actions-group {
      flex-wrap: nowrap;
    }
  }

  .btn-xml-import,
  .btn-xml-sample,
  .btn-enviar,
  .btn-cancelar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 40px;
    padding: 0 0.9rem;
    border-radius: 8px;
    font-weight: 600;
    font-size: 0.8125rem;
    white-space: nowrap;
    cursor: pointer;
    transition: all 0.2s;
    width: 100%;
  }

  .btn-xml-import {
    background: #4f46e5;
    color: #ffffff;
    border: none;
    &:hover {
      background: #4338ca;
    }
  }

  .btn-xml-sample {
    background: #ffffff;
    color: #334155;
    border: 1px solid #cbd5e1;
    &:hover {
      background: #f8fafc;
    }
  }

  .btn-enviar {
    background: #2563eb;
    color: white;
    border: none;

    &:hover {
      background: #1d4ed8;
    }
  }

  .btn-cancelar {
    background: white;
    color: #64748b;
    border: 1px solid #cbd5e1;

    &:hover {
      background: #f8fafc;
      color: #0f172a;
    }
  }

  @media (min-width: 768px) {
    .btn-xml-import,
    .btn-xml-sample,
    .btn-enviar,
    .btn-cancelar {
      width: auto;
    }
  }
</style>
