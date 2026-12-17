<script setup lang="ts">
  import { ref, onMounted } from 'vue'
  import { useRouter } from 'vue-router'
  import { Camera, X, ArrowLeft, Pencil } from 'lucide-vue-next'
  import EvidenceImageEditorModal from '../../../components/shared/EvidenceImageEditorModal.vue'
  const props = defineProps<{ isModal?: boolean }>()
  const emit = defineEmits<{ (e: 'close'): void; (e: 'created'): void }>()
  import { ticketsApi } from '../../../api/tickets'
  import { esHeic, imagenADataUrl } from '../../../utils/imageUpload'
  import { areasApi } from '../../../api/areas'
  import { useToast } from 'vue-toastification'
  import { useAuthStore } from '../../../stores/authStore'

  const router = useRouter()
  const toast = useToast()
  const auth = useAuthStore()

  const ROLE_CARGO_MAP: Record<number, string> = {
    0: 'Cliente',
    1: 'Administrador Técnico',
    2: 'Supervisor',
    3: 'Técnico',
    4: 'Super Administrador',
    5: 'Auxiliar Técnico',
    6: 'Ingeniero de Soporte',
  }

  const availableAreas = ref<Array<{ id: number; nombre: string }>>([])
  onMounted(async () => {
    try {
      const res = await areasApi.list()
      const list = res.data || res
      availableAreas.value = (Array.isArray(list) ? list : [])
        .filter((a: any) => a.activa !== false)
        .map((a: any) => ({
          id: a.id ?? a.idSubdependencia,
          nombre: a.nombre,
        }))
    } catch {
      availableAreas.value = []
    }
  })

  const isSubmitting = ref(false)
  // Conversión HEIC en curso: se bloquea el envío para no crear el ticket sin la foto.
  const procesandoFoto = ref(false)
  const esAreaManual = ref(false)
  const formData = ref({
    area_id: null as number | null,
    area_texto: '',
    solicitante: auth.currentUser?.nombre
      ? `${auth.currentUser.nombre} ${auth.currentUser.apellidos || ''}`.trim()
      : '',
    cargo:
      (auth.currentUser as any)?.cargo ||
      (auth.currentUser as any)?.puesto ||
      ROLE_CARGO_MAP[Number(auth.currentUser?.rol ?? -1)] ||
      '',
    asunto: '',
    prioridad: 'Media',
    descripcion: '',
  })

  const toggleAreaModo = () => {
    esAreaManual.value = !esAreaManual.value
    if (!esAreaManual.value) {
      formData.value.area_texto = ''
    } else {
      formData.value.area_id = null
    }
  }

  const photoPreview = ref<string | null>(null)
  const photoFile = ref<File | null>(null)
  const fileInput = ref<HTMLInputElement | null>(null)
  const showPhotoEditor = ref(false)

  const handlePhotoSelect = async (event: Event) => {
    const target = event.target as HTMLInputElement
    if (target.files && target.files[0]) {
      let file = target.files[0]
      // Solo Safari muestra HEIC: se convierte a JPEG al elegirla para que la
      // vista previa y el editor funcionen en cualquier navegador.
      if (esHeic(file)) {
        procesandoFoto.value = true
        try {
          const dataUrl = await imagenADataUrl(file)
          const blob = await (await fetch(dataUrl)).blob()
          file = new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), {
            type: blob.type || 'image/jpeg',
          })
        } catch {
          toast.error('No se pudo procesar la foto. Usa una imagen JPG, PNG o WEBP.')
          target.value = ''
          return
        } finally {
          procesandoFoto.value = false
        }
      }
      if (photoPreview.value && photoPreview.value.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreview.value)
      }
      photoFile.value = file
      photoPreview.value = URL.createObjectURL(file)
    }
  }

  const clearPhoto = () => {
    if (photoPreview.value && photoPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreview.value)
    }
    photoPreview.value = null
    photoFile.value = null
    if (fileInput.value) fileInput.value.value = ''
  }

  const openPhotoEditor = () => {
    if (!photoPreview.value) return
    showPhotoEditor.value = true
  }

  const onPhotoEdited = ({ file, blobUrl }: { file: File; blobUrl: string }) => {
    if (photoPreview.value && photoPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreview.value)
    }
    photoFile.value = file
    photoPreview.value = blobUrl
    toast.success('Imagen editada lista para enviar')
  }

  const handleBack = () => {
    if (props.isModal) emit('close')
    else if (window.history.length > 1) router.back()
    else router.push({ name: 'tickets' })
  }

  const submitTicket = async () => {
    if (isSubmitting.value) return
    if (procesandoFoto.value) {
      toast.warning('Espera a que termine de procesarse la foto')
      return
    }
    const lugarManual = formData.value.area_texto.trim()
    if (esAreaManual.value && !lugarManual) {
      toast.warning('Escribe el nombre del área o ubicación externa')
      return
    }
    if (!esAreaManual.value && !formData.value.area_id) {
      toast.warning('Selecciona un área o subdependencia')
      return
    }

    isSubmitting.value = true
    try {
      const asuntoRaw = formData.value.asunto.trim()
      const asuntoFinal =
        esAreaManual.value && lugarManual && !asuntoRaw.startsWith('[')
          ? `[${lugarManual}] ${asuntoRaw}`
          : asuntoRaw
      const descRaw = formData.value.descripcion.trim()
      const descripcionFinal =
        esAreaManual.value && lugarManual
          ? `Lugar / Sucursal: ${lugarManual}\n\n${descRaw}`
          : descRaw

      const evidencias: string[] = []
      if (photoFile.value) {
        try {
          // Convierte HEIC/GIF/etc. a JPEG: el backend solo guarda JPEG, PNG y WEBP.
          evidencias.push(await imagenADataUrl(photoFile.value))
        } catch {
          toast.error('No se pudo procesar la foto. Usa una imagen JPG, PNG o WEBP.')
          return
        }
      }

      const payload: any = {
        area_id: esAreaManual.value ? null : formData.value.area_id,
        asunto: asuntoFinal,
        descripcion: descripcionFinal,
        solicitante: formData.value.solicitante,
        cargo: formData.value.cargo,
        prioridad: formData.value.prioridad,
        evidencias: evidencias.length > 0 ? evidencias : undefined,
      }
      const res = await ticketsApi.create(payload)
      toast.success(`Ticket ${res.folio} creado`)
      if (props.isModal) {
        emit('created')
        emit('close')
      } else router.push({ name: 'tickets' })
    } catch (e: any) {
      const msg =
        e?.response?.data?.message ||
        JSON.stringify(e?.response?.data?.errors) ||
        'Error al crear ticket'
      toast.error(msg)
    } finally {
      isSubmitting.value = false
    }
  }
</script>
<!-------------------------------------------------------------------------------------------------->
<template>
  <div class="page-container-ticket-create">
    <!-- Header-->
    <header
      class="form-header"
      style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem"
    >
      <div>
        <h1>Nuevo Ticket de Soporte</h1>
        <p class="subtitle">Complete los detalles para registrar la incidencia.</p>
      </div>
      <button
        v-if="isModal"
        @click="emit('close')"
        class="btn-close"
        title="Cerrar"
        style="
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
          font-size: 20px;
          cursor: pointer;
          flex-shrink: 0;
        "
      >
        ×
      </button>
    </header>

    <div class="card form-card">
      <!-- Form start-->
      <form @submit.prevent="submitTicket" class="ticket-form">
        <!-- Grid-->
        <div class="form-grid">
          <!-- Área / Subdependencia -->
          <div class="form-group">
            <div class="area-label-row">
              <label style="margin: 0">Área / Subdependencia *</label>
              <button
                type="button"
                class="btn-toggle-area"
                @click="toggleAreaModo"
              >
                {{ esAreaManual ? '← Seleccionar de lista' : '+ Otra / Ubicación externa' }}
              </button>
            </div>
            <input
              v-if="esAreaManual"
              v-model="formData.area_texto"
              type="text"
              required
              placeholder="Ej. Tienda de conveniencia / Sucursal Aeropuerto"
              class="fat-input"
            />
            <select v-else v-model="formData.area_id" required class="fat-input">
              <option :value="null" disabled>Selecciona un área...</option>
              <option v-for="area in availableAreas" :key="area.id" :value="area.id">
                {{ area.nombre }}
              </option>
            </select>
            <span class="area-format-hint">
              {{
                esAreaManual
                  ? 'Ubicación o sucursal externa (manual)'
                  : 'Área o dependencia registrada en sistema'
              }}
            </span>
          </div>

          <!-- Applicant-->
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

        <!-- Grid -->
        <div class="form-grid">
          <!--Position/Job-->
          <div class="form-group">
            <label>Cargo / Puesto</label>
            <input
              type="text"
              v-model="formData.cargo"
              placeholder="Puesto del solicitante"
              class="fat-input"
            />
          </div>

          <!--Afair-->
          <div class="form-group">
            <label>Asunto *</label>
            <input
              type="text"
              v-model="formData.asunto"
              required
              placeholder="Resumen corto del problema"
              class="fat-input"
            />
          </div>
        </div>

        <!--Priority-->
        <div class="form-group">
          <!-- Label-->
          <label> Prioridad * </label>
          <!--Selector-->
          <div class="priority-selector">
            <!--Low Priority-->
            <label class="priority-chip" :class="{ 'active-baja': formData.prioridad === 'Baja' }">
              <input type="radio" v-model="formData.prioridad" value="Baja" name="prioridad" />
              <span>! Baja</span>
            </label>

            <!-- Medium Priority -->
            <label
              class="priority-chip"
              :class="{ 'active-media': formData.prioridad === 'Media' }"
            >
              <input type="radio" v-model="formData.prioridad" value="Media" name="prioridad" />
              <span>!! Media</span>
            </label>

            <!-- High Priority -->
            <label class="priority-chip" :class="{ 'active-alta': formData.prioridad === 'Alta' }">
              <input type="radio" v-model="formData.prioridad" value="Alta" name="prioridad" />
              <span>!!! Alta</span>
            </label>
          </div>
        </div>

        <!-- Detailed description -->
        <div class="form-group">
          <label>Descripción detallada *</label>
          <textarea
            v-model="formData.descripcion"
            required
            rows="4"
            placeholder="Describa el problema, equipos afectados, o cualquier ruido/comportamiento inusual..."
            class="fat-input textarea"
          ></textarea>
        </div>

        <!-- Photograph evidence-->
        <div class="form-group">
          <label>Evidencia Fotográfica (Opcional)</label>

          <!-- File/photography file-->
          <input
            type="file"
            accept="image/*,.heic,.heif"
            capture="environment"
            ref="fileInput"
            @change="handlePhotoSelect"
            class="hidden-file-input"
            id="photo-upload"
          />

          <!--Upload Area-->
          <div v-if="!photoPreview" class="upload-area">
            <label for="photo-upload" class="btn-upload">
              <Camera :size="24" class="icon" />
              <span>Tomar Foto o Subir Archivo</span>
            </label>
          </div>

          <!-- Preview Area-->
          <div v-else class="preview-area">
            <div class="image-wrapper">
              <img :src="photoPreview" alt="Vista previa de la evidencia" />
              <button
                type="button"
                class="btn-edit-photo"
                title="Editar foto"
                @click="openPhotoEditor"
              >
                <Pencil :size="14" />
                <span>Editar</span>
              </button>
              <!--Remove image button-->
              <button
                type="button"
                class="btn-remove-photo"
                title="Quitar foto"
                @click="clearPhoto"
              >
                <X :size="16" />
              </button>
            </div>
          </div>
        </div>

        <div class="divider"></div>

        <!-- Actions -->
        <div class="form-actions">
          <button type="button" class="btn-cancelar" @click="handleBack">
            <ArrowLeft :size="18" style="margin-right: 8px" />
            Regresar
          </button>
          <button type="submit" class="btn-enviar" :disabled="isSubmitting || procesandoFoto">
            {{ isSubmitting ? 'Creando...' : procesandoFoto ? 'Procesando foto...' : 'Crear Ticket' }}
          </button>
        </div>
      </form>
    </div>

    <EvidenceImageEditorModal
      v-model="showPhotoEditor"
      :image-src="photoPreview || ''"
      :file-name="photoFile?.name || 'evidencia-ticket.jpg'"
      @save="onPhotoEdited"
    />
  </div>
</template>
<!-------------------------------------------------------------------------------------------------->
<style scoped lang="scss">
  .page-container-ticket-create {
    max-width: 800px;
    margin: 0 auto;
    padding: 1rem;
  }

  // Header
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

  .card {
    background: white;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    padding: 1.5rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 1.2rem;
    margin-bottom: 1.2rem;
  }

  @media (min-width: 768px) {
    .form-grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  //Input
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

  .area-label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .btn-toggle-area {
    background: none;
    border: none;
    padding: 0;
    font-size: 0.78rem;
    font-weight: 500;
    color: #2563eb;
    text-decoration: underline;
    cursor: pointer;

    &:hover {
      color: #1e40af;
    }
  }

  .area-format-hint {
    font-size: 0.76rem;
    color: #94a3b8;
    font-style: italic;
    border-left: 2px solid #cbd5e1;
    padding-left: 0.5rem;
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

  .textarea {
    resize: vertical;
    min-height: 100px;
  }

  // Priority Buttons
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

  // Photo upload
  .hidden-file-input {
    display: none;
  }

  .upload-area {
    width: 100%;
  }

  .btn-upload {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    min-height: 120px;
    background: #f8fafc;
    border: 2px dashed #cbd5e1;
    border-radius: 8px;
    color: #64748b;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;

    .icon {
      color: #94a3b8;
    }

    &:hover {
      background: #f1f5f9;
      border-color: #94a3b8;
    }
  }

  .preview-area {
    display: flex;
    justify-content: flex-start;
  }

  .image-wrapper {
    position: relative;
    width: 100%;
    max-width: 300px;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #e2e8f0;

    img {
      display: block;
      width: 100%;
      height: auto;
    }
  }

  // Actions??

  .btn-remove-photo {
    position: absolute;
    top: 8px;
    right: 8px;
    background: rgba(0, 0, 0, 0.6);
    color: white;
    border: none;
    border-radius: 50%;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.2s;

    &:hover {
      background: rgba(239, 68, 68, 0.9);
    }
  }

  .btn-edit-photo {
    position: absolute;
    top: 8px;
    left: 8px;
    height: 30px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.85);
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.25);
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 10px;
    transition: background 0.2s;

    &:hover {
      background: #2563eb;
    }
  }

  .divider {
    height: 1px;
    background: #e2e8f0;
    width: 100%;
    margin: 1.5rem 0;
  }

  .form-actions {
    display: flex;
    gap: 1rem;
    flex-direction: column-reverse;
  }

  @media (min-width: 768px) {
    .form-actions {
      flex-direction: row;
      justify-content: flex-end;
    }
  }

  .btn-enviar {
    background: #2563eb;
    color: white;
    border: none;
    min-height: 48px;
    padding: 0 2rem;
    border-radius: 8px;
    font-weight: 600;
    font-size: 1rem;
    cursor: pointer;
    transition: background 0.2s;
    width: 100%;

    &:hover {
      background: #1d4ed8;
    }
    &:disabled {
      background: #93c5fd;
      cursor: not-allowed;
    }
  }

  .btn-cancelar {
    background: white;
    color: #64748b;
    border: 1px solid #cbd5e1;
    min-height: 48px;
    padding: 0 1.5rem;
    border-radius: 8px;
    font-weight: 600;
    font-size: 1rem;
    cursor: pointer;
    transition: all 0.2s;
    width: 100%;
    display: inline-flex;
    align-items: center;
    justify-content: center;

    &:hover {
      background: #f8fafc;
      color: #0f172a;
    }
  }

  @media (min-width: 768px) {
    .btn-enviar {
      width: auto;
    }
    .btn-cancelar {
      width: auto;
    }
  }
</style>
