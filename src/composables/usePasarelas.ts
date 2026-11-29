import { computed, onMounted, ref } from 'vue'
import client from '../api/client'

export interface Pasarela {
  codigo: string
  nombre: string
  descripcion: string
}

/**
 * Formas de pago habilitadas en Plataforma → Pagos (Mercado Pago, PayPal…).
 * Se preselecciona la primera; si solo hay una, el selector no se muestra.
 */
export function usePasarelas() {
  const pasarelas = ref<Pasarela[]>([])
  const seleccionada = ref<string | null>(null)
  const cargando = ref(true)

  const cargar = async () => {
    cargando.value = true
    try {
      const { data } = await client.get('/licencias/pasarelas')
      pasarelas.value = Array.isArray(data?.data) ? data.data : []
    } catch {
      pasarelas.value = []
    } finally {
      cargando.value = false
      if (!pasarelas.value.some(p => p.codigo === seleccionada.value)) {
        seleccionada.value = pasarelas.value[0]?.codigo ?? null
      }
    }
  }

  const actual = computed(() => pasarelas.value.find(p => p.codigo === seleccionada.value) || null)

  onMounted(cargar)

  return { pasarelas, seleccionada, actual, cargando, cargar }
}
