<script setup lang="ts">
  import type { Pasarela } from '../../composables/usePasarelas'

  defineProps<{ pasarelas: Pasarela[] }>()
  const seleccionada = defineModel<string | null>({ required: true })
</script>

<template>
  <!-- Solo se muestra si hay más de una forma de pago habilitada. -->
  <fieldset v-if="pasarelas.length > 1" class="selector-pasarela" data-test="selector-pasarela">
    <legend>Forma de pago</legend>
    <label
      v-for="p in pasarelas"
      :key="p.codigo"
      class="opcion"
      :class="{ activa: seleccionada === p.codigo }"
    >
      <input v-model="seleccionada" type="radio" name="pasarela" :value="p.codigo" />
      <span class="texto">
        <strong>{{ p.nombre }}</strong>
        <small>{{ p.descripcion }}</small>
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
  .selector-pasarela {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    border: none;
  }

  legend {
    margin-bottom: 0.4rem;
    padding: 0;
    font-size: 0.85rem;
    font-weight: 600;
    color: #374151;
  }

  .opcion {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.65rem 0.8rem;
    border: 1px solid #d1d5db;
    border-radius: 10px;
    background: #fff;
    color: #111827;
    cursor: pointer;
    transition:
      border-color 0.15s,
      box-shadow 0.15s;
  }

  .opcion.activa {
    border-color: #1e3a8a;
    box-shadow: 0 0 0 3px rgba(30, 58, 138, 0.12);
  }

  .opcion input {
    width: auto;
    margin: 0;
    accent-color: #1e3a8a;
  }

  .texto {
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }

  .texto strong {
    font-size: 0.9rem;
  }

  .texto small {
    font-size: 0.75rem;
    color: #64748b;
  }
</style>
