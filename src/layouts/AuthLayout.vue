<template>
  <div class="page-container-auth-layout">
    <router-view />
  </div>
</template>

<style scoped>
  .page-container-auth-layout {
    width: 100%;
    min-height: 100vh;
    /* Las pantallas de acceso solo tienen diseño claro. Si la landing dejó la
       página en modo oscuro (color-scheme: dark), el navegador pintaba el texto
       de los campos en blanco sobre fondo blanco y no se veía lo que se escribe. */
    color-scheme: light;
    /* Los inputs heredan el color (preflight de Tailwind): con la página en
       oscuro heredaban blanco. Se fija el texto oscuro del diseño claro. */
    color: #111827;
  }
</style>
