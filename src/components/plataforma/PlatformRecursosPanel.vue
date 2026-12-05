<script setup lang="ts">
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useToast } from 'vue-toastification'
  import { Video, BookOpen, Newspaper, CalendarDays, Plus, Trash2, ExternalLink, Download } from 'lucide-vue-next'
  import { recursosApi, type RecursoItem, type TipoRecurso } from '../../api/recursos'

  const toast = useToast()

  const activeTab = ref<TipoRecurso>('tutorial')
  const items = ref<RecursoItem[]>([])
  const loading = ref(false)
  const saving = ref(false)
  const fileInput = ref<HTMLInputElement | null>(null)
  const selectedFile = ref<File | null>(null)

  const form = reactive({
    titulo: '',
    descripcion: '',
    contenido: '',
    url: '',
    fecha_evento: '',
    lugar_evento: '',
  })

  const tabs: { key: TipoRecurso; label: string }[] = [
    { key: 'tutorial', label: 'Tutoriales (YouTube)' },
    { key: 'manual', label: 'Manuales' },
    { key: 'blog', label: 'Blog' },
    { key: 'evento', label: 'Eventos' },
  ]

  const filteredItems = computed(() => items.value.filter(i => i.tipo === activeTab.value))

  const loadRecursos = async () => {
    loading.value = true
    try {
      const res = await recursosApi.adminList()
      items.value = Array.isArray(res) ? res : []
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudieron cargar los recursos')
    } finally {
      loading.value = false
    }
  }

  onMounted(loadRecursos)

  const resetForm = () => {
    form.titulo = ''
    form.descripcion = ''
    form.contenido = ''
    form.url = ''
    form.fecha_evento = ''
    form.lugar_evento = ''
    selectedFile.value = null
    if (fileInput.value) fileInput.value.value = ''
  }

  const onFileChange = (e: Event) => {
    const input = e.target as HTMLInputElement
    selectedFile.value = input.files?.[0] || null
  }

  const crearRecurso = async () => {
    if (!form.titulo.trim()) {
      toast.warning('Ingresa un título')
      return
    }
    if (activeTab.value === 'tutorial' && !form.url.trim()) {
      toast.warning('Ingresa el link del tutorial en YouTube')
      return
    }
    if (activeTab.value === 'manual' && !selectedFile.value && !form.url.trim()) {
      toast.warning('Selecciona el archivo del manual (PDF o Word) o indica un enlace')
      return
    }

    saving.value = true
    try {
      const fd = new FormData()
      fd.append('tipo', activeTab.value)
      fd.append('titulo', form.titulo.trim())
      if (form.descripcion.trim()) fd.append('descripcion', form.descripcion.trim())
      if (form.contenido.trim()) fd.append('contenido', form.contenido.trim())
      if (form.url.trim()) fd.append('url', form.url.trim())
      if (form.fecha_evento) fd.append('fecha_evento', form.fecha_evento.replace('T', ' '))
      if (form.lugar_evento.trim()) fd.append('lugar_evento', form.lugar_evento.trim())
      if (selectedFile.value) fd.append('archivo', selectedFile.value)
      fd.append('publicado', '1')

      await recursosApi.create(fd)
      toast.success('Recurso publicado en el landing page')
      resetForm()
      await loadRecursos()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar el recurso')
    } finally {
      saving.value = false
    }
  }

  const eliminarRecurso = async (item: RecursoItem) => {
    if (!window.confirm(`¿Eliminar "${item.titulo}"? Se quitará del landing page.`)) return
    try {
      await recursosApi.remove(item.id)
      toast.success('Recurso eliminado')
      await loadRecursos()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo eliminar el recurso')
    }
  }
</script>

<template>
  <section class="panel recursos-admin">
    <div class="head-row">
      <div>
        <h2>Recursos del Landing Page</h2>
        <p class="sub">
          Administra los tutoriales de YouTube, manuales descargables, artículos del blog y eventos visibles en el menú Recursos.
        </p>
      </div>
    </div>

    <div class="tabs-bar">
      <button
        v-for="tb in tabs"
        :key="tb.key"
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === tb.key }"
        @click="activeTab = tb.key"
      >
        <Video v-if="tb.key === 'tutorial'" :size="15" />
        <BookOpen v-else-if="tb.key === 'manual'" :size="15" />
        <Newspaper v-else-if="tb.key === 'blog'" :size="15" />
        <CalendarDays v-else :size="15" />
        <span>{{ tb.label }}</span>
      </button>
    </div>

    <!-- Formulario según pestaña -->
    <form class="create-box" @submit.prevent="crearRecurso">
      <div class="grid-2">
        <label class="fld">
          <span>Título *</span>
          <input v-model="form.titulo" type="text" required placeholder="Título visible en el landing page" />
        </label>

        <label v-if="activeTab === 'tutorial'" class="fld">
          <span>Link de YouTube *</span>
          <input v-model="form.url" type="url" required placeholder="https://www.youtube.com/watch?v=..." />
        </label>

        <label v-else-if="activeTab === 'manual'" class="fld">
          <span>Subir Manual (PDF o Word) *</span>
          <input ref="fileInput" type="file" accept=".pdf,.doc,.docx" @change="onFileChange" />
        </label>

        <label v-else-if="activeTab === 'evento'" class="fld">
          <span>Fecha y hora del evento</span>
          <input v-model="form.fecha_evento" type="datetime-local" />
        </label>
      </div>

      <div v-if="activeTab === 'evento'" class="grid-2">
        <label class="fld">
          <span>Lugar o modalidad</span>
          <input v-model="form.lugar_evento" type="text" placeholder="Ej. Webinar en vivo / Zoom" />
        </label>
        <label class="fld">
          <span>Enlace de registro (opcional)</span>
          <input v-model="form.url" type="url" placeholder="https://..." />
        </label>
      </div>

      <label class="fld">
        <span>{{ activeTab === 'blog' ? 'Resumen corto' : 'Descripción' }}</span>
        <input v-model="form.descripcion" type="text" placeholder="Descripción breve..." />
      </label>

      <label v-if="activeTab === 'blog'" class="fld">
        <span>Contenido del artículo</span>
        <textarea v-model="form.contenido" rows="4" placeholder="Escribe el artículo completo para el blog..."></textarea>
      </label>

      <div class="form-actions">
        <button type="submit" class="btn-add" :disabled="saving">
          <Plus :size="16" />
          {{ saving ? 'Publicando...' : 'Publicar en Recursos' }}
        </button>
      </div>
    </form>

    <!-- Lista de recursos actuales -->
    <div v-if="loading" class="empty-msg">Cargando recursos...</div>
    <div v-else-if="filteredItems.length === 0" class="empty-msg">
      No hay elementos publicados en esta categoría.
    </div>
    <div v-else class="items-list">
      <div v-for="it in filteredItems" :key="it.id" class="item-row">
        <div class="item-info">
          <strong>{{ it.titulo }}</strong>
          <small v-if="it.descripcion">{{ it.descripcion }}</small>
          <small v-if="it.archivo_nombre" class="meta">Archivo: {{ it.archivo_nombre }}</small>
          <small v-if="it.url" class="meta">{{ it.url }}</small>
          <small v-if="it.fecha_evento" class="meta">
            Fecha: {{ new Date(it.fecha_evento).toLocaleString('es-MX') }} {{ it.lugar_evento ? `· ${it.lugar_evento}` : '' }}
          </small>
        </div>
        <div class="item-actions">
          <a
            v-if="it.archivo_url || it.url"
            :href="(it.archivo_url || it.url)!"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-link"
          >
            <Download v-if="it.tipo === 'manual'" :size="14" />
            <ExternalLink v-else :size="14" />
            <span>{{ it.tipo === 'manual' ? 'Descargar' : 'Abrir' }}</span>
          </a>
          <button
            type="button"
            class="btn-del"
            :title="it.tipo === 'manual' ? 'Eliminar manual desactualizado' : 'Eliminar'"
            @click="eliminarRecurso(it)"
          >
            <Trash2 :size="14" />
            <span>{{ it.tipo === 'manual' ? 'Eliminar desactualizado' : 'Eliminar' }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.recursos-admin { margin-top: 1.5rem; }
.head-row h2 { margin: 0; font-size: 1.15rem; color: #0f172a; }
.sub { margin: 4px 0 14px; font-size: 0.85rem; color: #64748b; }
.tabs-bar { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
.tab-btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 0.85rem; color: #334155; cursor: pointer; }
.tab-btn.active { background: #1e3a8a; border-color: #1e3a8a; color: #fff; }
.create-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (max-width: 720px) { .grid-2 { grid-template-columns: 1fr; } }
.fld { display: flex; flex-direction: column; gap: 4px; font-size: 0.82rem; font-weight: 600; color: #334155; }
.fld input, .fld textarea { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 0.88rem; background: #fff; }
.form-actions { display: flex; justify-content: flex-end; }
.btn-add { display: inline-flex; align-items: center; gap: 6px; background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 8px 14px; font-weight: 600; font-size: 0.85rem; cursor: pointer; }
.empty-msg { padding: 14px; text-align: center; color: #64748b; font-size: 0.88rem; }
.items-list { display: flex; flex-direction: column; gap: 8px; }
.item-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
.item-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.item-info small { color: #64748b; font-size: 0.8rem; }
.item-info .meta { color: #2563eb; word-break: break-all; }
.item-actions { display: flex; gap: 8px; align-items: center; }
.btn-link { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.8rem; font-weight: 600; color: #1e40af; text-decoration: none; }
.btn-del { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border: 1px solid #fecaca; background: #fef2f2; border-radius: 6px; font-size: 0.8rem; font-weight: 600; color: #b91c1c; cursor: pointer; }
</style>

