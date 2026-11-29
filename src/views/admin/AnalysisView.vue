<template>
  <div
    class="analysis-dashboard min-h-screen bg-gray-50/50 p-4 md:p-8 space-y-6"
    ref="dashboardContent"
  >
    <div
      v-if="loadError"
      role="alert"
      class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
    >
      No se pudieron cargar los datos de análisis. Las cifras pueden estar incompletas; recarga la
      página para intentarlo de nuevo.
    </div>

    <!-- Header -->
    <header
      class="dashboard-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-xl border border-gray-100 shadow-sm"
    >
      <div>
        <h1 class="text-2xl font-bold text-gray-900 group flex items-center gap-2">
          Análisis y Rendimiento
        </h1>
        <p class="text-sm text-gray-500 mt-1">Monitorea los indicadores clave de tu operación</p>
      </div>

      <div
        class="header-actions flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto"
        data-html2canvas-ignore="true"
      >
        <select
          v-model="selectedTechnician"
          class="action-select bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5 outline-none transition-colors w-full sm:w-auto"
        >
          <option :value="null">General (Todos los técnicos)</option>
          <option v-for="tech in availableTechnicians" :key="tech.id" :value="tech.id">
            {{ tech.nombre }}
          </option>
        </select>
        <select
          v-model="timeFilter"
          class="action-select bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5 outline-none transition-colors w-full sm:w-auto"
        >
          <option value="Este Mes">Este Mes</option>
          <option value="Hoy">Hoy</option>
          <option value="Esta Semana">Esta Semana</option>
          <option value="Este Año">Este Año</option>
          <option value="Histórico">Histórico (Todo)</option>
        </select>
        <button
          @click="exportPDF"
          class="btn-export bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 focus:ring-4 focus:ring-gray-100 font-medium rounded-lg text-sm px-4 py-2.5 w-full sm:w-auto focus:outline-none transition-all shadow-sm"
        >
          Exportar PDF
        </button>
      </div>
    </header>

    <!-- Analysis Heading -->
    <div class="mt-4 sm:mt-6 mb-2">
      <h2 class="text-xl font-bold text-gray-800 border-b border-gray-200 pb-2">
        {{
          selectedTechnician === null
            ? 'Rendimiento General del Equipo'
            : 'Rendimiento Individual (Técnico)'
        }}
      </h2>
    </div>

    <!-- Tier 1: Hero Cards -->
    <section class="scorecards-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
      <div
        class="scorecard flex flex-col justify-between rounded-xl border border-gray-100 shadow-md p-6 bg-gradient-to-br from-white to-gray-50 transform hover:-translate-y-1 transition-transform duration-200"
      >
        <h3 class="card-title text-sm font-semibold text-gray-500 mb-2 uppercase tracking-wide">
          Cumplimiento SLA
        </h3>
        <p
          class="card-value text-4xl font-extrabold mb-2"
          :class="
            slaPercentage === null
              ? 'text-gray-400 font-medium'
              : slaPercentage >= 90
                ? 'text-emerald-600'
                : 'text-red-600'
          "
        >
          {{ slaPercentage ?? 0 }}%
        </p>
        <span
          class="trend-indicator text-xs font-medium px-2 py-1 rounded w-fit"
          :class="
            slaPercentage === null
              ? 'bg-gray-100 text-gray-500'
              : slaPercentage >= 90
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-red-100 text-red-700'
          "
          >En base a prioridad</span
        >
      </div>

      <div
        class="scorecard flex flex-col justify-between rounded-xl border border-gray-100 shadow-md p-6 bg-gradient-to-br from-white to-gray-50 transform hover:-translate-y-1 transition-transform duration-200"
      >
        <h3 class="card-title text-sm font-semibold text-gray-500 mb-2 uppercase tracking-wide">
          MTTR Sol. Fallas
        </h3>
        <p class="card-value text-4xl font-extrabold text-gray-900 mb-2">
          {{ mttrAvg.toFixed(1) }} <span class="text-lg font-medium text-gray-500">hrs</span>
        </p>
        <span
          class="trend-indicator text-xs font-medium px-2 py-1 rounded w-fit bg-red-100 text-red-700"
          >Equipos fallando</span
        >
      </div>

      <div
        class="scorecard flex flex-col justify-between rounded-xl border border-gray-100 shadow-md p-6 bg-gradient-to-br from-white to-gray-50 transform hover:-translate-y-1 transition-transform duration-200"
      >
        <h3 class="card-title text-sm font-semibold text-gray-500 mb-2 uppercase tracking-wide">
          Horas Hombre Totales
        </h3>
        <p class="card-value text-4xl font-extrabold text-blue-600 mb-2">
          {{ totalHoras.toFixed(1) }} <span class="text-lg font-medium text-blue-400">hrs</span>
        </p>
        <span
          class="trend-indicator text-xs font-medium px-2 py-1 rounded w-fit bg-blue-100 text-blue-700"
          >{{ selectedTechnician === null ? 'Totales aplicadas' : 'Aplicadas por técnico' }}</span
        >
      </div>

      <div
        class="scorecard flex flex-col justify-between rounded-xl border border-gray-100 shadow-md p-6 bg-gradient-to-br from-white to-gray-50 transform hover:-translate-y-1 transition-transform duration-200"
        :class="
          percentRework === null
            ? 'border-l-4 border-gray-200'
            : percentRework > 10
              ? 'border-l-4 border-l-red-500'
              : 'border-l-4 border-l-emerald-500'
        "
      >
        <h3 class="card-title text-sm font-semibold text-gray-500 mb-2 uppercase tracking-wide">
          % Retrabajos
        </h3>
        <p
          class="card-value text-4xl font-extrabold mb-2"
          :class="
            percentRework === null
              ? 'text-gray-400 font-medium'
              : percentRework > 10
                ? 'text-red-600'
                : 'text-emerald-600'
          "
        >
          {{ percentRework ?? 0 }}%
        </p>
        <span
          class="trend-indicator text-xs font-medium px-2 py-1 rounded w-fit"
          :class="
            percentRework === null
              ? 'bg-gray-100 text-gray-500'
              : percentRework > 10
                ? 'bg-red-100 text-red-700'
                : 'bg-emerald-100 text-emerald-700'
          "
          >Sobre solicitados</span
        >
      </div>
    </section>

    <!-- Distribución de Tipos de Mantenimiento (Stacked Bar) -->
    <section
      class="maintenance-distribution w-full bg-white rounded-xl border border-gray-100 shadow-sm p-6 mb-6"
    >
      <div class="flex justify-between items-end mb-4">
        <div>
          <h3 class="text-base font-semibold text-gray-900">Distribución de Mantenimiento</h3>
          <p class="text-sm text-gray-500 mt-1">Desglose por categoría de reporte</p>
        </div>
        <div class="text-2xl font-bold text-gray-900">
          {{ totalReportes }} <span class="text-sm font-medium text-gray-500">Reportes</span>
        </div>
      </div>

      <!-- Stacked Bar -->
      <div class="w-full h-8 flex rounded-lg overflow-hidden relative group">
        <div
          class="h-full bg-emerald-500 transition-all duration-500 group-hover:opacity-90 flex items-center justify-center text-xs font-bold text-white shadow-inner"
          :style="{ width: percentPreventive + '%' }"
        >
          <span v-if="percentPreventive > 4">{{ percentPreventive }}%</span>
        </div>
        <div
          class="h-full bg-red-500 transition-all duration-500 group-hover:opacity-90 flex items-center justify-center text-xs font-bold text-white shadow-inner border-l border-white/20"
          :style="{ width: percentCorrective + '%' }"
        >
          <span v-if="percentCorrective > 4">{{ percentCorrective }}%</span>
        </div>
        <div
          class="h-full bg-indigo-500 transition-all duration-500 group-hover:opacity-90 flex items-center justify-center text-xs font-bold text-white shadow-inner border-l border-white/20"
          :style="{ width: percentDiagnosisFallas + '%' }"
        >
          <span v-if="percentDiagnosisFallas > 4">{{ percentDiagnosisFallas }}%</span>
        </div>
        <div
          class="h-full bg-amber-500 transition-all duration-500 group-hover:opacity-90 flex items-center justify-center text-xs font-bold text-white shadow-inner border-l border-white/20"
          :style="{ width: percentInstalacion + '%' }"
        >
          <span v-if="percentInstalacion > 4">{{ percentInstalacion }}%</span>
        </div>
        <div
          class="h-full bg-cyan-500 transition-all duration-500 group-hover:opacity-90 flex items-center justify-center text-xs font-bold text-white shadow-inner border-l border-white/20"
          :style="{ width: percentMejora + '%' }"
        >
          <span v-if="percentMejora > 4">{{ percentMejora }}%</span>
        </div>
      </div>

      <!-- Legend -->
      <div class="flex flex-wrap justify-between items-start mt-5 text-sm gap-4">
        <div class="flex flex-col items-center gap-1">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-emerald-500"></span>
            <span class="font-medium text-gray-700">Preventivo ({{ percentPreventive }}%)</span>
          </div>
          <span class="text-gray-500 text-xs font-medium bg-gray-50 px-2 py-0.5 rounded-md"
            >{{ countPreventive }} Reportes</span
          >
        </div>

        <div class="flex flex-col items-center gap-1">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-red-500"></span>
            <span class="font-medium text-gray-700">Correctivo ({{ percentCorrective }}%)</span>
          </div>
          <span class="text-gray-500 text-xs font-medium bg-gray-50 px-2 py-0.5 rounded-md"
            >{{ countCorrective }} Reportes</span
          >
        </div>

        <div class="flex flex-col items-center gap-1">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-indigo-500"></span>
            <span class="font-medium text-gray-700"
              >Diagnóstico ({{ percentDiagnosisFallas }}%)</span
            >
          </div>
          <span class="text-gray-500 text-xs font-medium bg-gray-50 px-2 py-0.5 rounded-md"
            >{{ countDiagnostico }} Reportes</span
          >
        </div>

        <div class="flex flex-col items-center gap-1">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-amber-500"></span>
            <span class="font-medium text-gray-700">Instalación ({{ percentInstalacion }}%)</span>
          </div>
          <span class="text-gray-500 text-xs font-medium bg-gray-50 px-2 py-0.5 rounded-md"
            >{{ countInstalacion }} Reportes</span
          >
        </div>

        <div class="flex flex-col items-center gap-1">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-cyan-500"></span>
            <span class="font-medium text-gray-700">Mejora ({{ percentMejora }}%)</span>
          </div>
          <span class="text-gray-500 text-xs font-medium bg-gray-50 px-2 py-0.5 rounded-md"
            >{{ countMejora }} Reportes</span
          >
        </div>
      </div>
    </section>

    <!-- Tier 2: Secondary Secondary Scorecards (Thematic Panels) -->
    <section class="scorecards-grid grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
      <!-- Panel 1: Tiempos Operativos -->
      <div
        class="panel flex flex-col bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow"
      >
        <h3
          class="text-base font-semibold text-gray-900 border-b border-gray-100 pb-3 mb-4 flex items-center gap-2"
        >
          <Clock class="w-5 h-5 text-gray-400" />
          Tiempos Operativos (Promedios)
        </h3>
        <div class="flex flex-col sm:flex-row justify-between items-center gap-4 w-full flex-grow">
          <div class="flex flex-col items-center w-full px-2">
            <h4 class="text-xs font-medium text-gray-500 mb-1 text-center">T. Atención</h4>
            <p class="text-xl font-bold text-gray-900">
              {{ attentionTimeAvg.toFixed(1) }}
              <span class="text-xs font-normal text-gray-500">hrs</span>
            </p>
          </div>
          <div class="hidden sm:block text-gray-300">
            <ArrowRight class="w-5 h-5" />
          </div>
          <div class="flex flex-col items-center w-full px-2 sm:border-l sm:border-gray-100">
            <h4 class="text-xs font-medium text-gray-500 mb-1 text-center">T. Diagnóstico</h4>
            <p class="text-xl font-bold text-gray-900">
              {{ diagnosisTimeAvg.toFixed(1) }}
              <span class="text-xs font-normal text-gray-500">hrs</span>
            </p>
          </div>
          <div class="hidden sm:block text-gray-300">
            <ArrowRight class="w-5 h-5" />
          </div>
          <div
            class="flex flex-col items-center w-full px-2 sm:border-l sm:border-gray-100 relative group cursor-help"
          >
            <h4
              class="text-xs font-medium text-gray-500 mb-1 text-center border-b border-dashed border-gray-400"
            >
              T. Utilización
            </h4>
            <p class="text-xl font-bold text-gray-900">
              {{ techUtilizationAvg.toFixed(1) }}
              <span class="text-xs font-normal text-gray-500">hrs</span>
            </p>
            <div
              class="absolute bottom-full mb-2 hidden w-64 rounded bg-gray-800 p-2 text-xs text-white shadow-lg group-hover:block z-50 text-center font-normal"
            >
              Cálculo: Tiempo total de traslado (ida y vuelta) + llegada + inicio + fin
            </div>
          </div>
        </div>
      </div>

      <!-- Panel 2: Volumen de Operación -->
      <div
        class="panel flex flex-col bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow"
      >
        <h3
          class="text-base font-semibold text-gray-900 border-b border-gray-100 pb-3 mb-4 flex items-center gap-2"
        >
          <BarChart2 class="w-5 h-5 text-gray-400" />
          Volumen de Operación
        </h3>
        <div class="flex flex-col justify-center flex-grow">
          <div class="flex justify-between items-end mb-3">
            <p class="text-3xl font-extrabold text-gray-900">
              {{ totalTicketsReportes + totalServiciosReportes + totalLibresReportes }}
            </p>
            <span class="text-sm font-medium text-gray-500 mb-1">Total Reportes Ejecutados</span>
          </div>

          <!-- Stacked Bar -->
          <div class="w-full flex h-2 rounded-full overflow-hidden mb-4 bg-gray-100">
            <div
              class="bg-blue-500 transition-all duration-500"
              :style="{
                width:
                  (totalTicketsReportes /
                    (totalTicketsReportes + totalServiciosReportes + totalLibresReportes || 1)) *
                    100 +
                  '%',
              }"
            ></div>
            <div
              class="bg-purple-500 transition-all duration-500 border-l border-white/20"
              :style="{
                width:
                  (totalServiciosReportes /
                    (totalTicketsReportes + totalServiciosReportes + totalLibresReportes || 1)) *
                    100 +
                  '%',
              }"
            ></div>
            <div
              class="bg-gray-400 transition-all duration-500 border-l border-white/20"
              :style="{
                width:
                  (totalLibresReportes /
                    (totalTicketsReportes + totalServiciosReportes + totalLibresReportes || 1)) *
                    100 +
                  '%',
              }"
            ></div>
          </div>

          <!-- Legend -->
          <div class="flex flex-wrap justify-between text-xs font-medium text-gray-600 gap-2">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-blue-500"></span> Tickets ({{
                totalTicketsReportes
              }})
            </div>
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-purple-500"></span> Programados ({{
                totalServiciosReportes
              }})
            </div>
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-gray-400"></span> Libres ({{
                totalLibresReportes
              }})
            </div>
          </div>
        </div>
      </div>

      <!-- Panel 3: Eficacia y Calidad -->
      <div
        class="panel flex flex-col bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow lg:col-span-2"
      >
        <h3
          class="text-base font-semibold text-gray-900 border-b border-gray-100 pb-3 mb-4 flex items-center gap-2"
        >
          <Activity class="w-5 h-5 text-gray-400" />
          Eficacia y Calidad
        </h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 w-full">
          <!-- FTFR -->
          <div
            class="flex flex-col justify-center p-4 bg-gray-50/70 rounded-lg transition-colors border-l-4"
            :class="
              ftfrPercentage === null
                ? 'border-gray-200'
                : ftfrPercentage <= 30
                  ? 'border-red-500'
                  : 'border-emerald-500'
            "
          >
            <h4 class="text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              % FTFR
            </h4>
            <p
              class="text-2xl"
              :class="
                ftfrPercentage === null
                  ? 'text-gray-400 font-medium'
                  : ftfrPercentage <= 30
                    ? 'text-red-600 font-bold'
                    : 'text-emerald-600 font-bold'
              "
            >
              {{ ftfrPercentage ?? 0 }}%
            </p>
          </div>
          <!-- OT Conformidad -->
          <div
            class="flex flex-col justify-center p-4 bg-gray-50/70 rounded-lg transition-colors border-l-4"
            :class="
              percentConformity === null
                ? 'border-gray-200'
                : percentConformity >= 80
                  ? 'border-emerald-500'
                  : 'border-gray-300'
            "
          >
            <h4 class="text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              % Conformidad
            </h4>
            <p
              class="text-2xl"
              :class="
                percentConformity === null
                  ? 'text-gray-400 font-medium'
                  : percentConformity >= 80
                    ? 'text-emerald-600 font-bold'
                    : 'text-gray-900 font-bold'
              "
            >
              {{ percentConformity ?? 0 }}%
            </p>
          </div>
          <!-- OT Descartadas -->
          <div
            class="flex flex-col justify-center p-4 bg-gray-50/70 rounded-lg transition-colors border-l-4"
            :class="
              percentDiscarded === null
                ? 'border-gray-200'
                : percentDiscarded > 10
                  ? 'border-orange-500'
                  : 'border-gray-300'
            "
          >
            <h4 class="text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              % Descartadas
            </h4>
            <p
              class="text-2xl"
              :class="
                percentDiscarded === null
                  ? 'text-gray-400 font-medium'
                  : percentDiscarded > 10
                    ? 'text-orange-500 font-bold'
                    : 'text-gray-500 font-bold'
              "
            >
              {{ percentDiscarded ?? 0 }}%
            </p>
          </div>
          <!-- OT Abiertas -->
          <div
            class="flex flex-col justify-center p-4 bg-gray-50/70 rounded-lg transition-colors border-l-4"
            :class="
              percentOpen === null
                ? 'border-gray-200'
                : percentOpen > 20
                  ? 'border-yellow-400'
                  : 'border-gray-300'
            "
          >
            <h4 class="text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              % Abiertas
            </h4>
            <p
              class="text-2xl"
              :class="
                percentOpen === null
                  ? 'text-gray-400 font-medium'
                  : percentOpen > 20
                    ? 'text-yellow-600 font-bold'
                    : 'text-gray-500 font-bold'
              "
            >
              {{ percentOpen ?? 0 }}%
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Tier 2: Trend Chart (Full Width) -->
    <section class="w-full">
      <div
        class="chart-card w-full overflow-hidden bg-white rounded-xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-shadow duration-200"
      >
        <h3 class="chart-header text-base font-semibold text-gray-900 mb-6">
          Mantenimiento Proactivo vs Reactivo
        </h3>
        <div class="chart-container w-full h-full">
          <apexchart
            :key="'chart1-' + timeFilter"
            type="area"
            :height="chartHeight"
            :options="chart1Options"
            :series="chart1Series"
          >
          </apexchart>
        </div>
      </div>
    </section>

    <!-- Tier 3: Leaderboard -->
    <section class="leaderboard-section w-full">
      <div
        class="chart-card w-full overflow-hidden bg-white rounded-xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-shadow duration-200"
      >
        <h3 class="chart-header text-base font-semibold text-gray-900 mb-6">
          Rendimiento del Personal (Horas Invertidas)
        </h3>
        <div class="chart-container w-full h-full">
          <apexchart
            :key="'chart3-' + selectedTechnician"
            type="bar"
            height="350"
            :options="chart3Options"
            :series="chart3Series"
          >
          </apexchart>
        </div>
      </div>
    </section>

    <!-- Tier 4: Métricas por Categoría de Especialidad (Pastel + Barras por Frecuencia) -->
    <section class="w-full space-y-6">
      <div class="mt-2">
        <h2 class="text-xl font-bold text-gray-800 border-b border-gray-200 pb-2">
          Incidencias y Servicios por Categoría
        </h2>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Gráfica de Pastel: Total de fallas/servicios por categoría -->
        <div
          class="chart-card w-full overflow-hidden bg-white rounded-xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-shadow duration-200 flex flex-col"
        >
          <div class="mb-4">
            <h3 class="chart-header text-base font-semibold text-gray-900">
              Total de Fallas e Incidencias por Categoría
            </h3>
            <p class="text-xs text-gray-500 mt-1">
              Distribución proporcional según la categoría de especialidad ({{ timeFilter }})
            </p>
          </div>

          <div
            v-if="categoryPieData.total === 0"
            class="flex-1 flex items-center justify-center min-h-[300px] text-sm text-gray-400"
          >
            Sin incidencias o servicios registrados en este periodo.
          </div>
          <div v-else class="chart-container w-full">
            <apexchart
              :key="'cat-pie-' + timeFilter + '-' + selectedTechnician + '-' + categoryPieData.total"
              type="pie"
              height="340"
              :options="categoryPieOptions"
              :series="categoryPieData.series"
            />
          </div>
        </div>

        <!-- Gráfica de Barras: Selector de Categoría + Frecuencia (Día, Semana, Mes, Año) -->
        <div
          class="chart-card w-full overflow-hidden bg-white rounded-xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-shadow duration-200 flex flex-col"
        >
          <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
            <div>
              <h3 class="chart-header text-base font-semibold text-gray-900">
                Frecuencia por Categoría
              </h3>
              <p class="text-xs text-gray-500 mt-1">
                Evolución de incidencias y servicios por día, semana, mes o año
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2" data-html2canvas-ignore="true">
              <select
                v-model="selectedBarCategory"
                class="bg-gray-50 border border-gray-200 text-gray-700 text-xs rounded-lg p-2 outline-none focus:border-blue-500"
              >
                <option value="TODAS">Todas las categorías</option>
                <option v-for="cat in availableBarCategories" :key="cat" :value="cat">
                  {{ cat }}
                </option>
              </select>

              <select
                v-model="barFrequency"
                class="bg-gray-50 border border-gray-200 text-gray-700 text-xs rounded-lg p-2 outline-none focus:border-blue-500"
              >
                <option value="dia">Día (últimos 14 días)</option>
                <option value="semana">Semana (últimas 8 semanas)</option>
                <option value="mes">Mes (año actual)</option>
                <option value="anio">Año (histórico)</option>
              </select>
            </div>
          </div>

          <div class="chart-container w-full">
            <apexchart
              :key="'cat-bar-' + selectedBarCategory + '-' + barFrequency + '-' + selectedTechnician"
              type="bar"
              height="340"
              :options="categoryBarOptions"
              :series="categoryBarSeries"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Módulo opcional de Inteligencia Operativa IA (solo visible si ia_activa = 1) -->
    <IaAdminMetricsSection />
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
  import { Clock, ArrowRight, BarChart2, Activity } from 'lucide-vue-next'
  import { useAuthStore } from '../../stores/authStore'
  import client from '../../api/client'
  import { getAllPages } from '../../api/paginate'
  import type { Reporte } from '../../data/mockReportes'
  import type { Ticket } from '../../data/mockTickets'
  import type { Service } from '../../data/mockServicios'
  import { parseLocalDate, stripUtcSuffix, utcALocal } from '../../utils/reportMeta'
  import html2pdf from 'html2pdf.js'
  import IaAdminMetricsSection from '../../components/ia/IaAdminMetricsSection.vue'

  // Initialize auth
  const authStore = useAuthStore()
  const currentUser = computed(() => authStore.currentUser)

  // HTML2PDF Export Logic
  const dashboardContent = ref<HTMLElement | null>(null)
  const exportPDF = () => {
    if (!dashboardContent.value) return
    const opt = {
      margin: 10,
      filename: `dashboard-analisis-${new Date().toISOString().split('T')[0]}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'letter', orientation: 'landscape' as const },
    }
    html2pdf().set(opt).from(dashboardContent.value).save()
  }

  // Safe fallback for idDependencia during initial load/redirect
  const myCompanyId = computed(
    () =>
      (currentUser.value as any)?.dependencia_id ?? (currentUser.value as any)?.idDependencia ?? -1
  )

  const timeFilter = ref('Este Mes')
  const selectedTechnician = ref<number | null>(null)

  const analyticsData = ref<any>(null)
  const fetchAnalytics = async () => {
    try {
      const params: any = {}
      if (selectedTechnician.value) params.tecnico = selectedTechnician.value
      const res = await client.get('/analytics/all', { params }).then(r => r.data)
      analyticsData.value = res
    } catch {}
  }
  onMounted(fetchAnalytics)
  watch([timeFilter, selectedTechnician], fetchAnalytics)

  // Responsive chart height
  const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1200)
  const onResize = () => {
    windowWidth.value = window.innerWidth
  }
  onMounted(() => window.addEventListener('resize', onResize))
  onUnmounted(() => window.removeEventListener('resize', onResize))

  const chartHeight = computed(() => {
    if (windowWidth.value < 640) return 280
    if (windowWidth.value < 1024) return 320
    return 350
  })

  // Date helper
  const checkDateFilter = (dateStr: string | undefined): boolean => {
    if (timeFilter.value === 'Histórico') return true
    if (!dateStr) return false

    const d = parseLocalDate(dateStr)
    if (!d) return false

    const now = new Date()

    // Normalize to local midnight to prevent time-of-day edge case drift
    const dDate = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    const nDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    switch (timeFilter.value) {
      case 'Hoy':
        return dDate.getTime() === nDate.getTime()
      case 'Esta Semana': {
        const firstDayOfWeek = new Date(nDate)
        firstDayOfWeek.setDate(nDate.getDate() - nDate.getDay())
        return dDate >= firstDayOfWeek
      }
      case 'Este Mes':
        return dDate.getMonth() === nDate.getMonth() && dDate.getFullYear() === nDate.getFullYear()
      case 'Este Año':
        return dDate.getFullYear() === nDate.getFullYear()
      default:
        return true
    }
  }

  // 2. Real & Filtered Data (by company and time filter)
  const realReports = ref<Reporte[]>([])
  const realTickets = ref<Ticket[]>([])
  const realServices = ref<Service[]>([])
  const realEncuestas = ref<any[]>([])
  const hasLoadedRealData = ref(false)
  // Si la carga falla se muestra un aviso: nunca se rellenan las gráficas con datos de ejemplo.
  const loadError = ref(false)

  const tipoLabel = (code: string): Reporte['tipoReporte'] =>
    (({ ticket: 'Ticket', servicio: 'Servicio Programado', libre: 'Libre' }) as any)[code] ||
    'Libre'
  const catLabel = (code: string): Reporte['categoria'] =>
    (
      ({
        preventivo: 'Mantenimiento Preventivo',
        correctivo: 'Mantenimiento Correctivo',
        instalacion: 'Instalación',
        mejora: 'Mejora',
        diagnostico: 'Diagnóstico',
      }) as any
    )[code] || 'Mantenimiento Correctivo'
  const estatusRepLabel = (code: string): Reporte['estatusReporte'] =>
    (
      ({
        finalizado: 'Cerrado / Trabajo Finalizado',
        abierto: 'Abierto / Trabajo Parcial',
        parcial: 'Abierto / Trabajo Parcial',
        descartado: 'Descartado / Cancelado',
      }) as any
    )[code] || 'Abierto / Trabajo Parcial'
  const ticketStatusLabel = (code: string): Ticket['estatus'] =>
    (
      ({
        abierto: 'Abierto',
        en_proceso: 'En Proceso',
        resuelto: 'Resuelto',
        cerrado: 'Cerrado',
      }) as any
    )[code] || 'Abierto'
  const priorityLabel = (code: string): Ticket['prioridad'] =>
    (({ alta: 'Alta', media: 'Media', baja: 'Baja' }) as any)[code] || 'Media'
  const serviceStatusLabel = (code: string): Service['estatus'] =>
    (
      ({
        programado: 'Programado',
        en_proceso: 'En Proceso',
        realizado: 'Realizado',
        vencido: 'Vencido',
      }) as any
    )[code] || 'Programado'

  const loadRealOperationalData = async () => {
    try {
      const [rRes, tRes, sRes, eRes] = await Promise.all([
        getAllPages('/reportes'),
        getAllPages('/tickets'),
        getAllPages('/servicios'),
        getAllPages('/encuestas'),
      ])
      const rList = rRes.data || rRes || []
      const tList = tRes.data || tRes || []
      const sList = sRes.data || sRes || []
      const eList = eRes.data || eRes || []

      const finalizedTicketIds = new Set<number>()
      const finalizedServiceIds = new Set<number>()

      if (Array.isArray(rList)) {
        rList.forEach((r: any) => {
          const st = String(r.estatus || '').toLowerCase()
          if (st === 'finalizado' || st.includes('finalizado') || st.includes('cerrado')) {
            if (r.ticket_id) finalizedTicketIds.add(Number(r.ticket_id))
            if (r.servicio_id) finalizedServiceIds.add(Number(r.servicio_id))
          }
        })

        const archivedNames = new Map<number, string>()
        rList.forEach((r: any) => {
          const pushUser = (u: any) => {
            if (!u || !u.id) return
            const name = `${u.nombre || ''} ${u.apellidos || ''}`.trim()
            if (name) {
              archivedNames.set(Number(u.id), u.deleted_at ? `${name} (Archivado)` : name)
            }
          }
          pushUser(r.creador)
          pushUser(r.responsable)
          if (Array.isArray(r.ejecutores)) {
            r.ejecutores.forEach((e: any) => pushUser(e?.usuario))
          }
        })
        knownTechNames.value = archivedNames

        realReports.value = rList.map((r: any) => {
          const execIds = Array.isArray(r.ejecutores)
            ? r.ejecutores.map((e: any) => Number(e.usuario_id ?? e)).filter(Boolean)
            : []
          if (execIds.length === 0 && r.responsable_id) execIds.push(Number(r.responsable_id))
          if (execIds.length === 0 && r.creado_por) execIds.push(Number(r.creado_por))
          const rawOrigen = r.ticket_id ?? r.servicio_id ?? null
          return {
            idReporte: Number(r.id),
            folio: r.folio,
            idDependencia: r.dependencia_id,
            idSubdependencia: r.area_id ?? undefined,
            creadoPor: r.creado_por ? Number(r.creado_por) : undefined,
            tipoReporte: tipoLabel(r.tipo),
            origenDatosId: rawOrigen !== null && rawOrigen !== undefined ? Number(rawOrigen) : null,
            categoria: catLabel(r.categoria),
            fechaElaboracion: r.fecha_inicio ? stripUtcSuffix(r.fecha_inicio) : utcALocal(r.created_at),
            fechaHoraInicio: stripUtcSuffix(r.fecha_inicio || ''),
            fechaHoraFin: stripUtcSuffix(r.fecha_fin || ''),
            horaSalidaBase: r.hora_salida ? stripUtcSuffix(r.hora_salida) : undefined,
            horaLlegadaSitio: r.hora_llegada ? stripUtcSuffix(r.hora_llegada) : undefined,
            horaRegresoABase: r.hora_regreso ? stripUtcSuffix(r.hora_regreso) : undefined,
            desarrolloActividades: r.desarrollo || '',
            esRetrabajo: !!r.es_retrabajo,
            responsableId: r.responsable_id ? Number(r.responsable_id) : undefined,
            ejecutoresIds: execIds,
            categoriaEspecialidad:
              r.categoria_especialidad ||
              r.creador?.categoria_especialidad ||
              r.ejecutores?.[0]?.usuario?.categoria_especialidad ||
              '',
            materiales: [],
            evidenciaFotografica: [],
            estatusReporte: estatusRepLabel(r.estatus),
          } as any
        })
      }

      if (Array.isArray(tList)) {
        realTickets.value = tList.map((t: any) => {
          const tid = Number(t.id)
          const rawStatus = finalizedTicketIds.has(tid) ? 'resuelto' : t.estatus
          return {
            id: tid,
            idDependencia: t.dependencia_id,
            usuarioAsignadoId: t.usuario_asignado_id ? Number(t.usuario_asignado_id) : null,
            categoriaEspecialidad:
              t.categoria_especialidad || t.asignado?.categoria_especialidad || '',
            folio: t.folio,
            asunto: t.asunto,
            descripcion: t.descripcion || '',
            solicitante: t.solicitante || '',
            cargo: t.cargo || '',
            prioridad: priorityLabel(t.prioridad),
            estatus: ticketStatusLabel(rawStatus),
            fechaSolicitud: t.fecha_solicitud ? stripUtcSuffix(t.fecha_solicitud) : utcALocal(t.created_at),
            fechaAtencion: stripUtcSuffix(t.fecha_atencion || ''),
            atendio: '',
          } as any
        })
      }

      if (Array.isArray(sList)) {
        realServices.value = sList.map((s: any) => {
          const sid = Number(s.id)
          const rawStatus = finalizedServiceIds.has(sid) ? 'realizado' : s.estatus
          return {
            id: sid,
            idDependencia: s.dependencia_id,
            usuarioAsignadoId: s.usuario_asignado_id ? Number(s.usuario_asignado_id) : null,
            categoriaEspecialidad:
              s.categoria_especialidad || s.asignado?.categoria_especialidad || '',
            folio: s.folio,
            asunto: s.asunto,
            descripcion: s.descripcion || '',
            categoria: s.categoria || '',
            estatus: serviceStatusLabel(rawStatus),
            prioridad: priorityLabel(s.prioridad),
            fechaAsignacion: s.fecha_asignacion
              ? stripUtcSuffix(s.fecha_asignacion)
              : utcALocal(s.created_at),
            fechaVencimiento: stripUtcSuffix(s.fecha_vencimiento || ''),
            asignadoA: '',
            solicitante: s.solicitante || '',
            cargo: s.cargo || '',
          } as any
        })
      }

      if (Array.isArray(eList)) {
        realEncuestas.value = eList.map((e: any) => ({
          idReporte: e.reporte_id ?? e.idReporte,
          calificacion: Number(e.calificacion ?? e.promedio ?? 10),
        }))
      }

      hasLoadedRealData.value = true
      loadError.value = false
    } catch {
      loadError.value = true
    }
  }
  onMounted(loadRealOperationalData)

  const baseReports = computed(() =>
    hasLoadedRealData.value ? realReports.value : []
  )
  const baseTickets = computed(() =>
    hasLoadedRealData.value ? realTickets.value : []
  )
  const baseServices = computed(() =>
    hasLoadedRealData.value ? realServices.value : []
  )
  const baseEncuestas = computed(() =>
    hasLoadedRealData.value ? realEncuestas.value : []
  )

  const myOriginalReports = computed(() =>
    baseReports.value.filter(
      (r: Reporte) =>
        (r.idDependencia === undefined ||
          myCompanyId.value === -1 ||
          r.idDependencia === myCompanyId.value) &&
        checkDateFilter(r.fechaElaboracion)
    )
  )
  const myOriginalTickets = computed(() =>
    baseTickets.value.filter(
      (t: Ticket) =>
        (t.idDependencia === undefined ||
          myCompanyId.value === -1 ||
          t.idDependencia === myCompanyId.value) &&
        (checkDateFilter(t.fechaSolicitud) ||
          myOriginalReports.value.some(
            r => r.tipoReporte === 'Ticket' && Number(r.origenDatosId) === Number(t.id)
          ))
    )
  )
  const myOriginalServices = computed(() =>
    baseServices.value.filter(
      (s: Service) =>
        (s.idDependencia === undefined ||
          myCompanyId.value === -1 ||
          s.idDependencia === myCompanyId.value) &&
        (checkDateFilter(s.fechaAsignacion || s.fechaVencimiento) ||
          myOriginalReports.value.some(
            r =>
              r.tipoReporte === 'Servicio Programado' && Number(r.origenDatosId) === Number(s.id)
          ))
    )
  )

  const realTechs = ref<any[]>([])
  const knownTechNames = ref<Map<number, string>>(new Map())
  const techCategoryById = ref<Map<number, string>>(new Map())
  const companyCategories = ref<string[]>([])

  onMounted(async () => {
    try {
      const [tecRes, empRes] = await Promise.allSettled([
        client.get('/tecnicos').then(r => r.data),
        client.get('/empresa').then(r => r.data),
      ])
      if (tecRes.status === 'fulfilled') {
        const list = tecRes.value?.data || tecRes.value
        if (Array.isArray(list)) {
          const catMap = new Map<number, string>()
          list.forEach((u: any) => {
            const cat = String(u.categoria_especialidad || u.categoriaEspecialidad || '').trim()
            if (u.id && cat) catMap.set(Number(u.id), cat)
          })
          techCategoryById.value = catMap
          realTechs.value = list
            .filter((u: any) => Number(u.rol) === 3 || Number(u.rol) === 5)
            .map((u: any) => ({ id: u.id, nombre: `${u.nombre} ${u.apellidos}` }))
        }
      }
      if (empRes.status === 'fulfilled') {
        const emp = empRes.value?.data || empRes.value
        const cats = emp?.categoriasServicio ?? emp?.categorias_servicio
        if (Array.isArray(cats)) {
          companyCategories.value = cats.filter((c: unknown) => typeof c === 'string')
        }
      }
    } catch {}
  })

  const availableTechnicians = computed(() => {
    if (realTechs.value.length) return realTechs.value
    const techIds = new Set<number>()
    myOriginalReports.value.forEach(r => {
      r.ejecutoresIds.forEach(id => techIds.add(id))
    })
    return [...techIds].map(id => ({ id, nombre: `Usuario ${id}` }))
  })

  // 3. KPI Filtered Scopes (General vs Individual)
  const myReports = computed(() => {
    if (selectedTechnician.value === null) return myOriginalReports.value
    return myOriginalReports.value.filter(r =>
      r.ejecutoresIds.includes(selectedTechnician.value as number)
    )
  })

  const myTickets = computed(() => {
    if (selectedTechnician.value === null) return myOriginalTickets.value
    return myOriginalTickets.value.filter(t => {
      return myOriginalReports.value.some(
        r =>
          r.tipoReporte === 'Ticket' &&
          Number(r.origenDatosId) === Number(t.id) &&
          r.ejecutoresIds.includes(selectedTechnician.value as number)
      )
    })
  })

  const myServices = computed(() => {
    if (selectedTechnician.value === null) return myOriginalServices.value
    return myOriginalServices.value.filter(s => {
      return myOriginalReports.value.some(
        r =>
          r.tipoReporte === 'Servicio Programado' &&
          Number(r.origenDatosId) === Number(s.id) &&
          r.ejecutoresIds.includes(selectedTechnician.value as number)
      )
    })
  })

  const totalReportes = computed(() => {
    if (!hasLoadedRealData.value && timeFilter.value === 'Histórico') {
      const c = analyticsData.value?.conteo
      if (c && c.cantidad_reportes_generados !== undefined)
        return Number(c.cantidad_reportes_generados) || 0
    }
    return myReports.value.length
  })

  // 4. KPI Calculations (Volumes)
  const totalTicketsReportes = computed(() => {
    if (!hasLoadedRealData.value && timeFilter.value === 'Histórico') {
      const v = analyticsData.value?.volumen
      if (Array.isArray(v) && v.length) {
        return v.find((x: any) => x.tipo === 'ticket')?.total || 0
      }
    }
    return myReports.value.filter(r => r.tipoReporte === 'Ticket').length
  })
  const totalServiciosReportes = computed(() => {
    if (!hasLoadedRealData.value && timeFilter.value === 'Histórico') {
      const v = analyticsData.value?.volumen
      if (Array.isArray(v) && v.length) {
        return v.find((x: any) => x.tipo === 'servicio')?.total || 0
      }
    }
    return myReports.value.filter(r => r.tipoReporte === 'Servicio Programado').length
  })
  const totalLibresReportes = computed(() => {
    if (!hasLoadedRealData.value && timeFilter.value === 'Histórico') {
      const v = analyticsData.value?.volumen
      if (Array.isArray(v) && v.length) {
        return v.find((x: any) => x.tipo === 'libre')?.total || 0
      }
    }
    return myReports.value.filter(r => r.tipoReporte === 'Libre').length
  })

  // totalHoras: Sum diff between fechaHoraInicio and fechaHoraFin across reports
  const totalHoras = computed(() => {
    if (
      !hasLoadedRealData.value &&
      timeFilter.value === 'Histórico' &&
      analyticsData.value?.horas_hombre?.horas
    )
      return parseFloat(analyticsData.value.horas_hombre.horas) || 0
    let hl = 0
    myReports.value.forEach((report: Reporte) => {
      if (
        report.estatusReporte !== 'Descartado / Cancelado' &&
        report.fechaHoraInicio &&
        report.fechaHoraFin
      ) {
        const start = parseLocalDate(report.fechaHoraInicio)?.getTime() ?? NaN
        const end = parseLocalDate(report.fechaHoraFin)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          const duration = (end - start) / (1000 * 60 * 60)
          hl += duration * (report.ejecutoresIds?.length || 1)
        }
      }
    })
    return hl
  })

  // Times
  const mttrAvg = computed(() => {
    if (
      !hasLoadedRealData.value &&
      timeFilter.value === 'Histórico' &&
      analyticsData.value?.mttr?.mttr_horas
    )
      return parseFloat(analyticsData.value.mttr.mttr_horas) || 0
    let totalHrs = 0
    let count = 0
    myReports.value.forEach(r => {
      if (r.categoria === 'Mantenimiento Correctivo' && r.fechaHoraInicio && r.fechaHoraFin) {
        const start = parseLocalDate(r.fechaHoraInicio)?.getTime() ?? NaN
        const end = parseLocalDate(r.fechaHoraFin)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          totalHrs += (end - start) / (1000 * 60 * 60)
          count++
        }
      }
    })
    return count > 0 ? totalHrs / count : 0
  })

  const attentionTimeAvg = computed(() => {
    let totalHrs = 0
    let count = 0
    myReports.value.forEach(r => {
      if (
        (r.tipoReporte === 'Ticket' || r.tipoReporte === 'Servicio Programado') &&
        r.fechaHoraInicio &&
        r.fechaHoraFin
      ) {
        const start = parseLocalDate(r.fechaHoraInicio)?.getTime() ?? NaN
        const end = parseLocalDate(r.fechaHoraFin)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          totalHrs += (end - start) / (1000 * 60 * 60)
          count++
        }
      }
    })
    return count > 0 ? totalHrs / count : 0
  })

  // Distribution Counts
  const countPreventive = computed(
    () => myReports.value.filter(r => r.categoria === 'Mantenimiento Preventivo').length
  )
  const countCorrective = computed(
    () => myReports.value.filter(r => r.categoria === 'Mantenimiento Correctivo').length
  )
  const countDiagnostico = computed(
    () => myReports.value.filter(r => r.categoria === 'Diagnóstico').length
  )
  const countInstalacion = computed(
    () => myReports.value.filter(r => r.categoria === 'Instalación').length
  )
  const countMejora = computed(() => myReports.value.filter(r => r.categoria === 'Mejora').length)

  // Percentages
  const percentPreventive = computed(() => {
    if (myReports.value.length === 0) return 0
    return Math.round((countPreventive.value / myReports.value.length) * 100)
  })
  const percentCorrective = computed(() => {
    if (myReports.value.length === 0) return 0
    return Math.round((countCorrective.value / myReports.value.length) * 100)
  })
  const percentInstalacion = computed(() => {
    if (myReports.value.length === 0) return 0
    return Math.round((countInstalacion.value / myReports.value.length) * 100)
  })
  const percentMejora = computed(() => {
    if (myReports.value.length === 0) return 0
    return Math.round((countMejora.value / myReports.value.length) * 100)
  })
  const percentOpen = computed(() => {
    if (myReports.value.length === 0) return null
    const count = myReports.value.filter(
      r => r.estatusReporte === 'Abierto / Trabajo Parcial'
    ).length
    return Math.round((count / myReports.value.length) * 100)
  })

  const slaComplianceData = computed(() => {
    let insideSLA = 0
    let totalResolved = 0

    const SLA_WINDOWS = {
      Alta: 24,
      Media: 48,
      Baja: 72,
    }

    myTickets.value.forEach(ticket => {
      const reports = myReports.value.filter(
        r => r.tipoReporte === 'Ticket' && Number(r.origenDatosId) === Number(ticket.id)
      )
      const hasFinalizedReport = reports.some(
        r => r.estatusReporte === 'Cerrado / Trabajo Finalizado'
      )

      if (ticket.estatus === 'Resuelto' || ticket.estatus === 'Cerrado' || hasFinalizedReport) {
        totalResolved++

        // For resolution time, we use the last report's finish time or ticket.fechaAtencion
        let resolutionTimestamp = 0

        if (reports.length > 0) {
          const sortedReports = [...reports].sort(
            (a, b) =>
              (parseLocalDate(b.fechaHoraFin || b.fechaElaboracion)?.getTime() ?? 0) -
              (parseLocalDate(a.fechaHoraFin || a.fechaElaboracion)?.getTime() ?? 0)
          )
          const lastReport = sortedReports[0]
          if (lastReport) {
            resolutionTimestamp =
              parseLocalDate(lastReport.fechaHoraFin || lastReport.fechaElaboracion)?.getTime() ?? 0
          }
        } else if (ticket.fechaAtencion) {
          resolutionTimestamp = parseLocalDate(ticket.fechaAtencion)?.getTime() ?? 0
        }

        const requestTimestamp = parseLocalDate(ticket.fechaSolicitud)?.getTime() ?? 0

        if (resolutionTimestamp && requestTimestamp) {
          const diffHours = (resolutionTimestamp - requestTimestamp) / (1000 * 60 * 60)
          const maxWindow = SLA_WINDOWS[ticket.prioridad] || 48

          if (diffHours <= maxWindow) {
            insideSLA++
          }
        } else {
          insideSLA++
        }
      }
    })

    return {
      percentage: totalResolved > 0 ? Math.round((insideSLA / totalResolved) * 100) : null,
      totalResolved,
      insideSLA,
    }
  })

  const slaPercentage = computed(() => {
    if (
      !hasLoadedRealData.value &&
      timeFilter.value === 'Histórico' &&
      analyticsData.value?.sla &&
      Array.isArray(analyticsData.value.sla) &&
      analyticsData.value.sla.length
    ) {
      const avg =
        analyticsData.value.sla.reduce(
          (acc: any, cur: any) => acc + parseFloat(cur.cumplimiento || 0),
          0
        ) / analyticsData.value.sla.length
      return Math.round(avg * 100)
    }
    return slaComplianceData.value.percentage
  })

  const ftfrPercentage = computed(() => {
    let firstTimeFixes = 0
    let totalResolved = 0

    myTickets.value.forEach(ticket => {
      const reports = myReports.value.filter(
        r => r.tipoReporte === 'Ticket' && Number(r.origenDatosId) === Number(ticket.id)
      )
      const hasFinalizedReport = reports.some(
        r => r.estatusReporte === 'Cerrado / Trabajo Finalizado'
      )

      if (ticket.estatus === 'Resuelto' || ticket.estatus === 'Cerrado' || hasFinalizedReport) {
        totalResolved++
        if (reports.length === 1) {
          firstTimeFixes++
        }
      }
    })

    return totalResolved > 0 ? Math.round((firstTimeFixes / totalResolved) * 100) : null
  })

  // Phase 7 KPI Calculations

  // 1. Tiempo Promedio de Utilización de Técnico (horaSalidaBase until horaRegresoABase)
  const techUtilizationAvg = computed(() => {
    let totalHrs = 0
    let count = 0
    myReports.value.forEach(r => {
      if (r.horaSalidaBase && r.horaRegresoABase) {
        const start = parseLocalDate(r.horaSalidaBase)?.getTime() ?? NaN
        const end = parseLocalDate(r.horaRegresoABase)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          totalHrs += (end - start) / (1000 * 60 * 60)
          count++
        }
      }
    })
    return count > 0 ? totalHrs / count : 0
  })

  // 2. Tiempo Promedio de Diagnóstico de Falla
  const diagnosisTimeAvg = computed(() => {
    let totalHrs = 0
    let count = 0
    myReports.value.forEach(r => {
      if (r.categoria === 'Diagnóstico' && r.fechaHoraInicio && r.fechaHoraFin) {
        const start = parseLocalDate(r.fechaHoraInicio)?.getTime() ?? NaN
        const end = parseLocalDate(r.fechaHoraFin)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          totalHrs += (end - start) / (1000 * 60 * 60)
          count++
        }
      }
    })
    return count > 0 ? totalHrs / count : 0
  })

  // 3. % de Diagnóstico de Fallas (Solo a no programados = Tickets + Libres)
  const percentDiagnosisFallas = computed(() => {
    const nonProgrammedReports = myReports.value.filter(
      r => r.tipoReporte !== 'Servicio Programado'
    )
    if (nonProgrammedReports.length === 0) return 0
    const diagnosisCount = nonProgrammedReports.filter(r => r.categoria === 'Diagnóstico').length
    return Math.round((diagnosisCount / nonProgrammedReports.length) * 100)
  })

  // 4. % de Retrabajos (Only on Tickets / Servicios Programados)
  const percentRework = computed(() => {
    const requestedWork = myReports.value.filter(
      r => r.tipoReporte === 'Ticket' || r.tipoReporte === 'Servicio Programado'
    )
    if (requestedWork.length === 0) return null
    const originCounts = new Map<string, number>()
    requestedWork.forEach(r => {
      if (r.origenDatosId) {
        const key = `${r.tipoReporte}-${r.origenDatosId}`
        originCounts.set(key, (originCounts.get(key) || 0) + 1)
      }
    })
    const reworkCount = requestedWork.filter(r => {
      if (r.esRetrabajo) return true
      if (!r.origenDatosId) return false
      const key = `${r.tipoReporte}-${r.origenDatosId}`
      return (originCounts.get(key) || 0) >= 2
    }).length
    return Math.round((reworkCount / requestedWork.length) * 100)
  })

  // 5. % de OT Descartadas
  const percentDiscarded = computed(() => {
    if (myReports.value.length === 0) return null
    const discardedCount = myReports.value.filter(
      r => r.estatusReporte === 'Descartado / Cancelado'
    ).length
    return Math.round((discardedCount / myReports.value.length) * 100)
  })

  // 6. % de OT Cerradas de Conformidad (encuesta calificacion >= 8 / closed reports WITH survey)
  const percentConformity = computed(() => {
    const closedReportsWithSurvey = baseEncuestas.value.filter(e =>
      myReports.value.some(
        r => r.idReporte === e.idReporte && r.estatusReporte === 'Cerrado / Trabajo Finalizado'
      )
    )
    if (closedReportsWithSurvey.length === 0) return null

    const satisfied = closedReportsWithSurvey.filter(e => e.calificacion >= 8).length
    return Math.round((satisfied / closedReportsWithSurvey.length) * 100)
  })

  // Technician Hours Map
  const technicianHoursMap = computed(() => {
    const map = new Map<number, number>()

    myReports.value.forEach((report: Reporte) => {
      if (
        report.estatusReporte !== 'Descartado / Cancelado' &&
        report.fechaHoraInicio &&
        report.fechaHoraFin
      ) {
        const start = parseLocalDate(report.fechaHoraInicio)?.getTime() ?? NaN
        const end = parseLocalDate(report.fechaHoraFin)?.getTime() ?? NaN
        if (!isNaN(start) && !isNaN(end) && end > start) {
          const diffHours = (end - start) / (1000 * 60 * 60)

          report.ejecutoresIds.forEach((id: number) => {
            if (selectedTechnician.value === null || id === selectedTechnician.value) {
              map.set(id, (map.get(id) || 0) + diffHours)
            }
          })
        }
      }
    })
    return map
  })

  // Mapped Arrays for Chart 3 (Sorted by Performance)
  const sortedTechnicianData = computed(() => {
    const data: { name: string; hours: number }[] = []
    technicianHoursMap.value.forEach((val: number, id: number) => {
      const real = realTechs.value.find((u: any) => u.id === id)
      const name = real ? real.nombre : knownTechNames.value.get(id) || `Técnico archivado #${id}`
      data.push({ name, hours: Number(val.toFixed(1)) })
    })
    return data.sort((a, b) => b.hours - a.hours) // Sort descending
  })

  const technicianNames = computed(() => sortedTechnicianData.value.map(d => d.name))
  const technicianHoursArray = computed(() => sortedTechnicianData.value.map(d => d.hours))

  // Chart 1: Proactive vs Reactive (dynamic timeline based on timeFilter)
  const chart1TimelineData = computed(() => {
    const labels: string[] = []
    const proactiveData: number[] = []
    const reactiveData: number[] = []
    const now = new Date()

    switch (timeFilter.value) {
      case 'Hoy': {
        for (let h = 0; h <= 23; h++) {
          labels.push(`${h.toString().padStart(2, '0')}:00`)
          const proCount = myServices.value.filter(s => {
            if (!s.fechaAsignacion) return false
            const d = parseLocalDate(s.fechaAsignacion)
            return (
              !!d &&
              d.getFullYear() === now.getFullYear() &&
              d.getMonth() === now.getMonth() &&
              d.getDate() === now.getDate() &&
              d.getHours() === h
            )
          }).length
          const reactCount = myTickets.value.filter(t => {
            if (!t.fechaSolicitud) return false
            const d = parseLocalDate(t.fechaSolicitud)
            return (
              !!d &&
              d.getFullYear() === now.getFullYear() &&
              d.getMonth() === now.getMonth() &&
              d.getDate() === now.getDate() &&
              d.getHours() === h
            )
          }).length
          proactiveData.push(proCount)
          reactiveData.push(reactCount)
        }
        break
      }
      case 'Esta Semana': {
        const startOfWeek = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - now.getDay()
        )
        const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
        for (let i = 0; i <= 6; i++) {
          const d = new Date(startOfWeek)
          d.setDate(startOfWeek.getDate() + i)
          const dateString = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`
          labels.push(`${dayNames[d.getDay()]!} ${d.getDate()}`)
          const proCount = myServices.value.filter(
            s => s.fechaAsignacion && s.fechaAsignacion.startsWith(dateString)
          ).length
          const reactCount = myTickets.value.filter(
            t => t.fechaSolicitud && t.fechaSolicitud.startsWith(dateString)
          ).length
          proactiveData.push(proCount)
          reactiveData.push(reactCount)
        }
        break
      }
      case 'Este Mes': {
        const year = now.getFullYear()
        const month = now.getMonth()
        const daysInMonth = new Date(year, month + 1, 0).getDate()
        for (let day = 1; day <= daysInMonth; day++) {
          const dateString = `${year}-${(month + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`
          labels.push(day.toString())
          const proCount = myServices.value.filter(
            s => s.fechaAsignacion && s.fechaAsignacion.startsWith(dateString)
          ).length
          const reactCount = myTickets.value.filter(
            t => t.fechaSolicitud && t.fechaSolicitud.startsWith(dateString)
          ).length
          proactiveData.push(proCount)
          reactiveData.push(reactCount)
        }
        break
      }
      case 'Este Año': {
        const year = now.getFullYear()
        const monthNames = [
          'Ene',
          'Feb',
          'Mar',
          'Abr',
          'May',
          'Jun',
          'Jul',
          'Ago',
          'Sep',
          'Oct',
          'Nov',
          'Dic',
        ]
        for (let m = 0; m < 12; m++) {
          const monthStr = `${year}-${(m + 1).toString().padStart(2, '0')}`
          labels.push(monthNames[m]!)
          const proCount = myServices.value.filter(
            s => s.fechaAsignacion && s.fechaAsignacion.startsWith(monthStr)
          ).length
          const reactCount = myTickets.value.filter(
            t => t.fechaSolicitud && t.fechaSolicitud.startsWith(monthStr)
          ).length
          proactiveData.push(proCount)
          reactiveData.push(reactCount)
        }
        break
      }
      case 'Histórico': {
        const allDates = [
          ...myServices.value.map(s => s.fechaAsignacion).filter(Boolean),
          ...myTickets.value.map(t => t.fechaSolicitud).filter(Boolean),
        ] as string[]
        if (allDates.length === 0) {
          labels.push(now.getFullYear().toString())
          proactiveData.push(0)
          reactiveData.push(0)
        } else {
          const years = allDates.map(d => new Date(d).getFullYear())
          const minYear = Math.min(...years)
          const maxYear = Math.max(...years, now.getFullYear())
          for (let y = minYear; y <= maxYear; y++) {
            const yearStr = y.toString()
            labels.push(yearStr)
            const proCount = myServices.value.filter(
              s => s.fechaAsignacion && s.fechaAsignacion.startsWith(yearStr)
            ).length
            const reactCount = myTickets.value.filter(
              t => t.fechaSolicitud && t.fechaSolicitud.startsWith(yearStr)
            ).length
            proactiveData.push(proCount)
            reactiveData.push(reactCount)
          }
        }
        break
      }
    }

    return { labels, proactiveData, reactiveData }
  })

  // 4. ApexCharts Configurations
  const chart1Series = computed(() => [
    { name: 'Programados/Proactivos', data: chart1TimelineData.value.proactiveData },
    { name: 'Tickets/Reactivos', data: chart1TimelineData.value.reactiveData },
  ])

  const chart1Options = computed(() => ({
    chart: { type: 'area', toolbar: { show: false }, zoom: { enabled: false } },
    colors: ['#10B981', '#F43F5E'],
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: 2 },
    xaxis: {
      categories: chart1TimelineData.value.labels,
      type: 'category' as const,
      tickAmount: windowWidth.value < 640 ? 8 : undefined,
      labels: {
        rotate: -45,
        rotateAlways: false,
        hideOverlappingLabels: true,
        style: {
          fontSize: windowWidth.value < 640 ? '9px' : '11px',
          fontFamily: 'Inter, sans-serif',
        },
      },
    },
    yaxis: {
      title: { text: 'Volumen' },
      min: 0,
      forceNiceScale: true,
    },
    fill: {
      type: 'gradient',
      gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05, stops: [0, 100] },
    },
    legend: { position: 'top' },
    grid: { borderColor: '#f3f4f6', strokeDashArray: 4 },
  }))

  // chart2 (SLA radialBar) removed — replaced by CSS linear gauge in template

  const chart3Series = computed(() => [
    { name: 'Horas Invertidas', data: technicianHoursArray.value },
  ])
  const chart3Options = computed(() => ({
    chart: { type: 'bar', toolbar: { show: false } },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 4,
        columnWidth: '50%',
        distributed: true,
      },
    },
    colors: ['#3B82F6', '#60A5FA', '#93C5FD', '#BFDBFE', '#DBEAFE'], // Gradient Blues
    dataLabels: { enabled: true },
    xaxis: {
      categories: technicianNames.value,
      title: { text: 'Horas Trabajadas' },
    },
    legend: { show: false },
    grid: { borderColor: '#f3f4f6' },
  }))

  // =========================================================================
  // Tier 4: Métricas por Categoría de Especialidad (Pastel + Barras)
  // =========================================================================
  const selectedBarCategory = ref<string>('TODAS')
  const barFrequency = ref<'dia' | 'semana' | 'mes' | 'anio'>('mes')

  interface ActivityCategoryPoint {
    categoria: string
    fecha: string
    techIds: number[]
  }

  const resolveCategoryLabel = (direct?: string | null, uid?: number | null): string => {
    const clean = String(direct || '').trim()
    if (clean) return clean
    if (uid && techCategoryById.value.has(Number(uid))) {
      return techCategoryById.value.get(Number(uid)) || 'Sin categoría'
    }
    return 'Sin categoría'
  }

  // Todas las incidencias/servicios históricos de la empresa (sin doble conteo de reportes ligados)
  const allCompanyCategoryActivities = computed<ActivityCategoryPoint[]>(() => {
    const depId = myCompanyId.value
    const items: ActivityCategoryPoint[] = []

    realTickets.value
      .filter((t: any) => t.idDependencia === depId)
      .forEach((t: any) => {
        const uid = t.usuarioAsignadoId ? Number(t.usuarioAsignadoId) : null
        const rep = realReports.value.find(
          (r: any) => r.tipoReporte === 'Ticket' && Number(r.origenDatosId) === Number(t.id)
        ) as any
        const techIds = Array.from(
          new Set([...(uid ? [uid] : []), ...((rep?.ejecutoresIds as number[]) || [])])
        )
        const cat = resolveCategoryLabel(
          t.categoriaEspecialidad || rep?.categoriaEspecialidad,
          uid ?? techIds[0] ?? null
        )
        items.push({ categoria: cat, fecha: t.fechaSolicitud || '', techIds })
      })

    realServices.value
      .filter((s: any) => s.idDependencia === depId)
      .forEach((s: any) => {
        const uid = s.usuarioAsignadoId ? Number(s.usuarioAsignadoId) : null
        const rep = realReports.value.find(
          (r: any) =>
            r.tipoReporte === 'Servicio Programado' && Number(r.origenDatosId) === Number(s.id)
        ) as any
        const techIds = Array.from(
          new Set([...(uid ? [uid] : []), ...((rep?.ejecutoresIds as number[]) || [])])
        )
        const cat = resolveCategoryLabel(
          s.categoriaEspecialidad || rep?.categoriaEspecialidad,
          uid ?? techIds[0] ?? null
        )
        items.push({
          categoria: cat,
          fecha: s.fechaAsignacion || s.fechaVencimiento || '',
          techIds,
        })
      })

    realReports.value
      .filter((r: any) => r.idDependencia === depId && r.tipoReporte === 'Libre')
      .forEach((r: any) => {
        const techIds: number[] = Array.isArray(r.ejecutoresIds) ? r.ejecutoresIds : []
        const cat = resolveCategoryLabel(
          r.categoriaEspecialidad,
          techIds[0] ?? r.creadoPor ?? null
        )
        items.push({ categoria: cat, fecha: r.fechaElaboracion || '', techIds })
      })

    if (selectedTechnician.value !== null) {
      const target = Number(selectedTechnician.value)
      return items.filter(i => i.techIds.includes(target))
    }

    return items
  })

  // Gráfica de Pastel: respeta el filtro temporal global (timeFilter) y técnico seleccionado
  const categoryPieData = computed(() => {
    const counts = new Map<string, number>()
    allCompanyCategoryActivities.value
      .filter(item => checkDateFilter(item.fecha))
      .forEach(item => {
        counts.set(item.categoria, (counts.get(item.categoria) || 0) + 1)
      })

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
    const labels = sorted.map(([cat]) => cat)
    const series = sorted.map(([, val]) => val)
    const total = series.reduce((acc, n) => acc + n, 0)
    return { labels, series, total }
  })

  const categoryPiePalette = [
    '#2563EB',
    '#10B981',
    '#F59E0B',
    '#EF4444',
    '#8B5CF6',
    '#06B6D4',
    '#EC4899',
    '#84CC16',
    '#F97316',
    '#6366F1',
    '#14B8A6',
    '#64748B',
  ]

  const categoryPieOptions = computed(() => ({
    chart: { type: 'pie', toolbar: { show: false } },
    labels: categoryPieData.value.labels,
    colors: categoryPiePalette,
    legend: { position: 'bottom', fontSize: '12px' },
    dataLabels: {
      enabled: true,
      formatter: (val: number) => `${Math.round(val)}%`,
    },
    tooltip: {
      y: {
        formatter: (val: number) => `${val} ${val === 1 ? 'incidencia' : 'incidencias'}`,
      },
    },
  }))

  // Categorías disponibles para el selector de la gráfica de barras
  const availableBarCategories = computed(() => {
    const set = new Set<string>(companyCategories.value)
    allCompanyCategoryActivities.value.forEach(i => {
      if (i.categoria) set.add(i.categoria)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))
  })

  // Gráfica de Barras: frecuencia por Día / Semana / Mes / Año para la categoría elegida
  const categoryBarData = computed(() => {
    const filtered = allCompanyCategoryActivities.value.filter(
      item =>
        selectedBarCategory.value === 'TODAS' || item.categoria === selectedBarCategory.value
    )
    const now = new Date()
    const monthsShort = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ]

    const labels: string[] = []
    const values: number[] = []

    if (barFrequency.value === 'dia') {
      // Últimos 14 días
      for (let offset = 13; offset >= 0; offset--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)
        labels.push(`${d.getDate()} ${monthsShort[d.getMonth()]}`)
        const count = filtered.filter(item => {
          const dt = parseLocalDate(item.fecha)
          return (
            !!dt &&
            dt.getFullYear() === d.getFullYear() &&
            dt.getMonth() === d.getMonth() &&
            dt.getDate() === d.getDate()
          )
        }).length
        values.push(count)
      }
    } else if (barFrequency.value === 'semana') {
      // Últimas 8 semanas (agrupadas por semana calendario Lun-Dom)
      const dayOfWeek = (now.getDay() + 6) % 7 // 0 = Lunes
      const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek)
      for (let w = 7; w >= 0; w--) {
        const start = new Date(
          thisMonday.getFullYear(),
          thisMonday.getMonth(),
          thisMonday.getDate() - w * 7
        )
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59)
        labels.push(`Sem ${start.getDate()} ${monthsShort[start.getMonth()]}`)
        const count = filtered.filter(item => {
          const dt = parseLocalDate(item.fecha)
          return !!dt && dt >= start && dt <= end
        }).length
        values.push(count)
      }
    } else if (barFrequency.value === 'mes') {
      // 12 meses del año actual
      const year = now.getFullYear()
      for (let m = 0; m < 12; m++) {
        labels.push(monthsShort[m] || '')
        const count = filtered.filter(item => {
          const dt = parseLocalDate(item.fecha)
          return !!dt && dt.getFullYear() === year && dt.getMonth() === m
        }).length
        values.push(count)
      }
    } else {
      // Por año (desde el año más antiguo registrado hasta el actual, mínimo últimos 5 años)
      const years = filtered
        .map(item => parseLocalDate(item.fecha)?.getFullYear())
        .filter((y): y is number => typeof y === 'number' && !isNaN(y))
      const currentYear = now.getFullYear()
      const minYear = years.length ? Math.min(...years, currentYear - 4) : currentYear - 4
      const maxYear = Math.max(...years, currentYear)
      for (let y = minYear; y <= maxYear; y++) {
        labels.push(String(y))
        const count = filtered.filter(item => parseLocalDate(item.fecha)?.getFullYear() === y)
          .length
        values.push(count)
      }
    }

    return { labels, values }
  })

  const categoryBarSeries = computed(() => [
    {
      name:
        selectedBarCategory.value === 'TODAS'
          ? 'Todas las categorías'
          : selectedBarCategory.value,
      data: categoryBarData.value.values,
    },
  ])

  const categoryBarOptions = computed(() => ({
    chart: { type: 'bar', toolbar: { show: false } },
    plotOptions: {
      bar: {
        borderRadius: 6,
        columnWidth: '55%',
      },
    },
    colors: ['#2563EB'],
    dataLabels: { enabled: true },
    xaxis: {
      categories: categoryBarData.value.labels,
      labels: {
        rotate: -35,
        hideOverlappingLabels: true,
        style: { fontSize: '11px' },
      },
    },
    yaxis: {
      title: { text: 'Incidencias / Servicios' },
      min: 0,
      forceNiceScale: true,
      labels: {
        formatter: (val: number) => String(Math.round(val)),
      },
    },
    grid: { borderColor: '#f3f4f6', strokeDashArray: 4 },
  }))
</script>
