<script setup lang="ts">
import { fmtClock, fmtNum } from '@/lib/format'
import { computed, ref } from 'vue'
import type { RideStats } from '@/composables/useRideStats'
import type { HrZone } from '@/composables/useHrZones'
import TimeInZone from '@/components/TimeInZone.vue'
import { Gauge, Mountain, HeartPulse, Zap, Timer, TrendingUp, ChevronDown, ChevronRight, RotateCw } from '@lucide/vue'

const props = defineProps<{
  stats: RideStats
  zones?: HrZone[]
  tiz?: number[]
  totalSec?: number
}>()

const decoupleTone = computed(() => {
  const d = props.stats.decouplingPct
  if (d == null) return ''
  return d <= 5 ? 'text-emerald-500' : d <= 8 ? 'text-amber-500' : 'text-red-500'
})

// Collapsible sections — collapse what you don't need so the panel fits without
// scrolling. Gradient distribution lives in a pinned footer (not collapsible).
const collapsed = ref<Set<string>>(new Set())
function toggle(k: string) {
  const n = new Set(collapsed.value)
  if (n.has(k)) n.delete(k); else n.add(k)
  collapsed.value = n
}
const isOpen = (k: string) => !collapsed.value.has(k)
</script>

<template>
  <div v-if="stats.hasData" class="flex flex-col h-full min-h-0">
    <!-- Scrollable sections (collapse any you don't need to avoid scrolling) -->
    <div class="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-1.5 custom-scrollbar">
      <!-- Summary -->
      <section>
        <button type="button" class="stat-h" @click="toggle('summary')">
          <component :is="isOpen('summary') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <Gauge :size="12" /> {{ $t('stats.summary') }}
        </button>
        <div v-show="isOpen('summary')" class="stat-grid">
          <div class="stat-card"><span class="stat-val">{{ fmtNum(stats.distanceKm) }}</span><span class="stat-unit">km</span><span class="stat-lbl">{{ $t('common.distance') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ fmtClock(stats.movingTimeS) }}</span><span class="stat-lbl">{{ $t('common.movingTime') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ fmtNum(stats.avgSpeedKmh) }}</span><span class="stat-unit">km/h</span><span class="stat-lbl">{{ $t('common.avgSpeed') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ fmtNum(stats.maxSpeedKmh) }}</span><span class="stat-unit">km/h</span><span class="stat-lbl">{{ $t('common.maxSpeed') }}</span></div>
        </div>
      </section>

      <!-- Climbing -->
      <section>
        <button type="button" class="stat-h" @click="toggle('climbing')">
          <component :is="isOpen('climbing') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <Mountain :size="12" /> {{ $t('stats.climbing') }}
        </button>
        <div v-show="isOpen('climbing')" class="stat-grid">
          <div class="stat-card"><span class="stat-val">{{ stats.ascentM }}</span><span class="stat-unit">m</span><span class="stat-lbl">{{ $t('stats.ascent') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.descentM }}</span><span class="stat-unit">m</span><span class="stat-lbl">{{ $t('stats.descent') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ fmtNum(stats.maxGradePct) }}</span><span class="stat-unit">%</span><span class="stat-lbl">{{ $t('stats.maxGrade') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.vamMh ?? '—' }}</span><span class="stat-unit">m/h</span><span class="stat-lbl">VAM</span></div>
        </div>
      </section>

      <!-- Heart rate -->
      <section v-if="stats.avgHr != null">
        <button type="button" class="stat-h" @click="toggle('hr')">
          <component :is="isOpen('hr') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <HeartPulse :size="12" /> {{ $t('common.heartRate') }}
        </button>
        <div v-show="isOpen('hr')" class="stat-grid">
          <div class="stat-card"><span class="stat-val">{{ stats.avgHr }}</span><span class="stat-unit">bpm</span><span class="stat-lbl">{{ $t('common.avgHr') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.maxHr ?? '—' }}</span><span class="stat-unit">bpm</span><span class="stat-lbl">{{ $t('common.maxHr') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.trimp ?? '—' }}</span><span class="stat-lbl">{{ $t('stats.trainingLoad') }} <span class="opacity-60">(TRIMP)</span></span></div>
          <div class="stat-card">
            <span class="stat-val" :class="decoupleTone">{{ stats.decouplingPct != null ? fmtNum(stats.decouplingPct) + '%' : '—' }}</span>
            <span class="stat-lbl">{{ $t('stats.aerobicDecoupling') }}</span>
          </div>
        </div>
        <div v-show="isOpen('hr')" v-if="zones && zones.length && (totalSec ?? 0) > 0" class="mt-1.5 rounded overflow-hidden">
          <TimeInZone :zones="zones" :seconds="tiz ?? []" :total-sec="totalSec ?? 0" />
        </div>
      </section>

      <!-- Power (measured by a power meter) -->
      <section v-if="stats.measuredAvgPowerW != null">
        <button type="button" class="stat-h" @click="toggle('powerMeter')">
          <component :is="isOpen('powerMeter') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <Zap :size="12" /> {{ $t('common.power') }} <span class="stat-est">{{ $t('stats.powerMeter') }}</span>
        </button>
        <div v-show="isOpen('powerMeter')" class="stat-grid">
          <div class="stat-card"><span class="stat-val">{{ stats.measuredAvgPowerW }}</span><span class="stat-unit">W</span><span class="stat-lbl">{{ $t('stats.avgPower') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.measuredMaxPowerW ?? '—' }}</span><span class="stat-unit">W</span><span class="stat-lbl">{{ $t('stats.maxPower') }}</span></div>
        </div>
      </section>

      <!-- Cadence (measured by a cadence sensor) -->
      <section v-if="stats.avgCadence != null">
        <button type="button" class="stat-h" @click="toggle('cadence')">
          <component :is="isOpen('cadence') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <RotateCw :size="12" /> {{ $t('common.cadence') }}
        </button>
        <div v-show="isOpen('cadence')" class="stat-grid">
          <div class="stat-card"><span class="stat-val">{{ stats.avgCadence }}</span><span class="stat-unit">rpm</span><span class="stat-lbl">{{ $t('stats.avgCadence') }}</span></div>
          <div class="stat-card"><span class="stat-val">{{ stats.maxCadence ?? '—' }}</span><span class="stat-unit">rpm</span><span class="stat-lbl">{{ $t('stats.maxCadence') }}</span></div>
        </div>
      </section>

      <!-- Power (cycling, estimated) -->
      <section v-if="stats.isCycling && stats.estAvgPowerW != null">
        <button type="button" class="stat-h" @click="toggle('power')">
          <component :is="isOpen('power') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <Zap :size="12" /> {{ $t('common.power') }} <span class="stat-est">{{ $t('stats.powerEstimated') }}</span>
        </button>
        <div v-show="isOpen('power')">
          <div class="stat-grid">
            <div class="stat-card"><span class="stat-val">{{ stats.estAvgPowerW }}</span><span class="stat-unit">W</span><span class="stat-lbl">{{ $t('stats.avgPower') }}</span></div>
            <div class="stat-card"><span class="stat-val">{{ stats.estNpW ?? '—' }}</span><span class="stat-unit">W</span><span class="stat-lbl">{{ $t('stats.normalizedNp') }}</span></div>
            <div v-if="stats.estClimbPowerW != null" class="stat-card" :title="$t('stats.averageEstimatedPowerOn')">
              <span class="stat-val">{{ stats.estClimbPowerW }}</span><span class="stat-unit">W</span><span class="stat-lbl">{{ $t('stats.climbingAbove3') }}</span>
            </div>
            <div class="stat-card"><span class="stat-val">{{ fmtNum(stats.variabilityIndex) }}</span><span class="stat-lbl">{{ $t('stats.variabilityIndex') }}</span></div>
            <div class="stat-card"><span class="stat-val">{{ stats.workKj ?? '—' }}</span><span class="stat-unit">kJ</span><span class="stat-lbl">{{ $t('common.work') }} · ~{{ stats.calories ?? '—' }} kcal</span></div>
          </div>
          <p class="stat-foot">{{ $t('stats.martinEtAl1998Model') }}</p>
        </div>
      </section>

      <!-- Best efforts -->
      <section v-if="stats.bestEfforts.length">
        <button type="button" class="stat-h" @click="toggle('best')">
          <component :is="isOpen('best') ? ChevronDown : ChevronRight" :size="11" class="opacity-60" />
          <Timer :size="12" /> {{ $t('stats.bestEfforts') }} <span class="stat-est">{{ $t('stats.peakAvgSpeed') }}</span>
        </button>
        <div v-show="isOpen('best')" class="flex flex-wrap gap-1.5">
          <div v-for="b in stats.bestEfforts" :key="b.label"
            class="flex-1 min-w-[64px] rounded-md border border-border bg-muted/10 px-2 py-1 text-center">
            <div class="text-sm font-semibold text-foreground">{{ b.speedKmh != null ? fmtNum(b.speedKmh, 1) : '—' }}<span class="text-[10px] text-muted-fg font-normal"> km/h</span></div>
            <div class="text-[10px] text-muted-fg">{{ b.label }}</div>
          </div>
        </div>
      </section>
    </div>

    <!-- Pinned footer: gradient distribution stays visible while the rest scrolls -->
    <div v-if="stats.gradeBuckets.some(g => g.meters > 0)" class="shrink-0 border-t border-border p-1.5 bg-background">
      <h3 class="stat-h"><TrendingUp :size="12" /> {{ $t('stats.gradientDistribution') }}</h3>
      <div class="flex h-2.5 w-full rounded-full overflow-hidden border border-border">
        <div v-for="g in stats.gradeBuckets" :key="g.label" :style="{ width: g.pct + '%', background: g.color }"
          :title="`${g.label}: ${fmtNum(g.meters / 1000, 1)} km (${g.pct.toFixed(0)}%)`" />
      </div>
      <div class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        <span v-for="g in stats.gradeBuckets" :key="g.label" class="inline-flex items-center gap-1 text-[10px] text-muted-fg">
          <span class="w-2 h-2 rounded-sm" :style="{ background: g.color }" />{{ g.label }} · {{ g.pct.toFixed(0) }}%
        </span>
      </div>
    </div>
  </div>

  <div v-else class="flex-1 min-h-0 flex items-center justify-center text-[11px] text-muted-fg">
    {{ $t('stats.noTrackDataForStats') }}
  </div>
</template>

<style scoped>
.stat-h {
  display: flex; align-items: center; gap: 4px; width: 100%;
  font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
  color: hsl(var(--muted-fg)); margin-bottom: 2px;
  background: none; border: none; padding: 1px 0; text-align: left; cursor: pointer;
}
button.stat-h:hover { color: hsl(var(--foreground)); }
.stat-est { text-transform: none; letter-spacing: 0; font-weight: 500; opacity: 0.6; }
/* Compact, dense grid — smaller cards pack more per row so wide panes don't
   leave the top-right empty. */
.stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(68px, 1fr)); gap: 4px; }
/* Dashboard tile: kind as a top-right caption (full-width row), then value and
   unit together on one line below. Row-wrap + top alignment keeps it to two
   compact lines so the grid packs densely on a wide monitor. */
.stat-card {
  display: flex; flex-flow: row wrap; align-items: baseline; align-content: center;
  min-height: 34px; row-gap: 0;
  border: 1px solid hsl(var(--border)); border-radius: 6px;
  background-color: hsl(var(--muted) / 0.1); padding: 2px 6px;
}
.stat-lbl {
  order: -1; flex-basis: 100%; text-align: right;
  font-size: 9px; line-height: 1.05; color: hsl(var(--muted-fg));
}
.stat-val { font-size: 13px; font-weight: 700; line-height: 1.1; color: hsl(var(--foreground)); }
.stat-unit { font-size: 9px; color: hsl(var(--muted-fg)); margin-left: 3px; }
.stat-foot { font-size: 9px; line-height: 1.25; color: hsl(var(--muted-fg)); opacity: 0.8; margin-top: 4px; padding: 0 2px; }
</style>
