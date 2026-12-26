<script setup lang="ts">
import { HeartHandshake, Lock, Map as MapIcon, CloudSun, Database, Code2, FileWarning } from '@lucide/vue'
import GithubLogo from '@/components/GithubLogo.vue'
import { useQuery } from '@tanstack/vue-query'
import GoatLogo from '@/components/GoatLogo.vue'
import { getVersion } from '@/api/client'
import { tr } from '@/i18n'

// Build + DB-schema version, fetched from the backend so bug reports can quote
// the exact app version, Flyway schema version and database.
const { data: version } = useQuery({ queryKey: ['version'], queryFn: getVersion, staleTime: Infinity })

// Open-source building blocks we lean on — credited here, and their licenses
// ship with their packages.
const libs: { name: string; what: string }[] = [
  { name: 'Vue 3 + Vite', what: tr('about.frontendFrameworkBuild') },
  { name: 'Spring Boot', what: tr('about.backendJava') },
  { name: 'MapLibre GL', what: tr('about.vectorRasterMapRendering') },
  { name: 'ECharts', what: tr('about.chartsDashboards') },
  { name: 'H2 + Flyway', what: tr('about.embeddedDatabaseMigrations') },
  { name: 'TanStack Query', what: tr('about.dataFetchingCache') },
  { name: 'Lucide', what: tr('about.iconSet') },
  { name: 'Garmin FIT SDK', what: tr('about.fitFileParsing') },
  { name: 'jpx', what: tr('about.gpxFileParsing') },
  { name: 'Tailwind CSS', what: tr('about.styling') },
]

// Map tiles, geocoding and weather — attribution required by their terms.
const data: { name: string; what: string; href: string }[] = [
  { name: 'OpenStreetMap', what: tr('about.mapDataOpenstreetmap'), href: 'https://www.openstreetmap.org/copyright' },
  { name: 'CARTO / Esri', what: tr('about.basemapTileStyles'), href: 'https://carto.com/attributions' },
  { name: 'OpenFreeMap', what: tr('about.freeVectorBasemap'), href: 'https://openfreemap.org/' },
  { name: 'Open-Meteo', what: tr('about.historicalWeather'), href: 'https://open-meteo.com/' },
  { name: 'Nominatim', what: tr('about.reverseGeocodingPlaceNames'), href: 'https://nominatim.org/' },
]
</script>

<template>
  <div class="h-full overflow-y-auto">
    <div class="max-w-3xl mx-auto p-6 space-y-8">

      <!-- Hero -->
      <header class="flex items-center gap-4">
        <div class="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <GoatLogo :size="34" />
        </div>
        <div>
          <h1 class="text-2xl font-bold leading-tight">TourGaze</h1>
          <p class="text-sm text-muted-fg">{{ $t('about.localFirstRideViewerImport') }}</p>
          <span class="inline-block mt-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/40 border border-border text-muted-fg">v{{ version?.app ?? '1.0.0' }}</span>
          <!-- Diagnostics for bug reports: Flyway schema version + database. -->
          <span v-if="version" class="block mt-1 text-[10px] font-mono text-muted-fg">
            {{ $t('about.dbSchema') }} v{{ version.schemaVersion }}<template v-if="version.schemaDescription"> ({{ version.schemaDescription }})</template> · {{ version.database }}
          </span>
        </div>
      </header>

      <!-- What it is -->
      <section class="space-y-2">
        <p class="text-sm leading-relaxed">
          {{ $t('about.tourgazeTurnsFitAndGpx') }}
        </p>
      </section>

      <!-- Cards: FOSS + Privacy -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <section class="p-4 rounded-lg border border-border bg-muted/10 space-y-2">
          <div class="flex items-center gap-2 text-primary"><HeartHandshake :size="18" /><h2 class="text-sm font-semibold text-foreground">{{ $t('about.freeOpenSource') }}</h2></div>
          <p class="text-[13px] text-muted-fg leading-relaxed">
            {{ $t('about.tourgazeFreeOpenSourceSoftware') }}
          </p>
          <a href="https://github.com/tourgaze/tourgaze" target="_blank" rel="noopener"
            class="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
            <GithubLogo :size="14" /> {{ $t('about.viewOnGithub') }}
          </a>
        </section>

        <section class="p-4 rounded-lg border border-border bg-muted/10 space-y-2">
          <div class="flex items-center gap-2 text-primary"><Lock :size="18" /><h2 class="text-sm font-semibold text-foreground">{{ $t('about.localFirstPrivate') }}</h2></div>
          <p class="text-[13px] text-muted-fg leading-relaxed">
            {{ $t('about.everythingRunsOnMachineRides') }}
          </p>
        </section>

        <section class="p-4 rounded-lg border border-border bg-muted/10 space-y-2">
          <div class="flex items-center gap-2 text-primary"><FileWarning :size="18" /><h2 class="text-sm font-semibold text-foreground">{{ $t('about.troubleImportingFileQuestion') }}</h2></div>
          <p class="text-[13px] text-muted-fg leading-relaxed">
            {{ $t('about.ifFitGpxFileWont') }}
          </p>
          <a href="https://github.com/tourgaze/tourgaze-testdata" target="_blank" rel="noopener"
            class="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline">
            <GithubLogo :size="14" /> tourgaze/tourgaze-testdata
          </a>
        </section>
      </div>

      <!-- Built with -->
      <section class="space-y-3">
        <div class="flex items-center gap-2 text-muted-fg"><Code2 :size="15" /><h2 class="text-xs font-semibold uppercase tracking-wide">{{ $t('about.builtWithOpenSource') }}</h2></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
          <div v-for="l in libs" :key="l.name" class="flex items-baseline justify-between gap-3 text-[13px] border-b border-border/50 pb-1">
            <span class="font-medium">{{ l.name }}</span>
            <span class="text-muted-fg text-right text-[11px]">{{ l.what }}</span>
          </div>
        </div>
        <!-- Garmin FIT attribution / trademark notice (FIT SDK + sport names). -->
        <p class="text-[11px] text-muted-fg leading-relaxed pt-1">
          <i18n-t keypath="about.garminNotice" scope="global"><template #sdk><a href="https://developer.garmin.com/fit/" target="_blank" rel="noopener" class="text-primary hover:underline">Garmin FIT SDK</a></template></i18n-t>
        </p>
      </section>

      <!-- Map & data attribution -->
      <section class="space-y-3">
        <div class="flex items-center gap-2 text-muted-fg"><MapIcon :size="15" /><h2 class="text-xs font-semibold uppercase tracking-wide">{{ $t('about.mapsGeocodingWeather') }}</h2></div>
        <ul class="space-y-1.5">
          <li v-for="d in data" :key="d.name" class="flex items-baseline justify-between gap-3 text-[13px]">
            <a :href="d.href" target="_blank" rel="noopener" class="font-medium text-primary hover:underline">{{ d.name }}</a>
            <span class="text-muted-fg text-right text-[11px]">{{ d.what }}</span>
          </li>
        </ul>
        <p class="text-[11px] text-muted-fg flex items-center gap-1.5 pt-1">
          <CloudSun :size="13" /> {{ $t('about.weatherHistoricalReanalysis') }}
        </p>
      </section>

      <!-- Support OpenStreetMap -->
      <section class="rounded-lg border border-border bg-muted/10 p-3 space-y-2">
        <div class="flex items-center gap-2 text-foreground">
          <HeartHandshake :size="15" class="text-rose-500" />
          <h2 class="text-xs font-semibold uppercase tracking-wide">{{ $t('about.supportOpenstreetmap') }}</h2>
        </div>
        <p class="text-[12px] text-muted-fg leading-relaxed">
          {{ $t('about.tourgazeRunsOnOpenstreetmaps') }}
        </p>
        <a href="https://donate.openstreetmap.org/" target="_blank" rel="noopener"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded bg-primary text-primary-fg hover:bg-primary/90">
          <HeartHandshake :size="14" /> {{ $t('about.donateToOpenstreetmap') }}
        </a>
      </section>

      <!-- Footer -->
      <footer class="pt-4 border-t border-border text-[11px] text-muted-fg flex items-center gap-2">
        <Database :size="13" />
        <span>{{ $t('about.tourgazeRidesMachineBuiltBy') }}</span>
      </footer>
    </div>
  </div>
</template>
