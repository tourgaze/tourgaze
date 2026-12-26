<script setup lang="ts">
import { fmtDateTime, fmtNum } from '@/lib/format'
import { ref, watch, computed } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import {
  Bike, Tag as TagIcon, Save, CloudSun, X as XIcon, ImagePlus, Trash2,
  MapPin, Timer, Ruler, Mountain, Activity as ActivityIcon, Gauge, FileText, Hash, Copy, Scale,
  Globe, UserRound, Zap, RotateCw, ChevronRight, ChevronDown, Tags,
} from '@lucide/vue'
import {
  getActivities, getWeatherConditions, getGear, getSports, updateActivity, deleteActivity,
  getActivityMedia, uploadActivityMedia, deleteActivityMedia, activityMediaUrl, isVideoFile, makePhotoPersonal,
  type ActivitySummary,
} from '@/api/client'
import { weatherColor, weatherIcon, weatherLabel } from '@/composables/weatherIcon'
import TagCombobox from '@/components/TagCombobox.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import StartLocationMap from '@/components/StartLocationMap.vue'
import LocationAutocomplete from '@/components/LocationAutocomplete.vue'
import RideAttributesPanel from '@/components/RideAttributesPanel.vue'
import { gearTypeName, sportName } from '@/lib/builtinNames'
import { formatLocale, tr } from '@/i18n'

const props = defineProps<{ activityId: string }>()
const emit = defineEmits<{ done: []; cancel: []; deleted: [] }>()

const qc = useQueryClient()
const { data: activities } = useQuery({ queryKey: ['activities'], queryFn: getActivities })
const { data: conditions } = useQuery({
  queryKey: ['weather-conditions'],
  queryFn: getWeatherConditions,
  staleTime: 60 * 60 * 1000,
})
const { data: gear } = useQuery({ queryKey: ['gear'], queryFn: () => getGear() })
const { data: sports } = useQuery({ queryKey: ['sports'], queryFn: () => getSports(true) })

// Delete the whole tour (DB row + track/photos on disk). Tucked bottom-left of
// the edit footer, away from Save; asks before doing anything irreversible.
const deleteMut = useMutation({
  mutationFn: () => deleteActivity(props.activityId),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['activities'] })
    push.success({ title: tr('editTour.tourDeleted') })
    emit('deleted')
  },
  onError: () => push.error(tr('editTour.couldNotDeleteTour')),
})
const tourName = computed(() =>
  (activities.value ?? []).find(a => a.id === props.activityId)?.name || tr('editTour.thisTour'))
const showDeleteConfirm = ref(false)

// ── Photos: drop onto an existing ride → store/<ride>_media/, geo-matched ────
// Reactive value key (NOT a function) so it matches value-based invalidations
// from other panels (move-to-personal, find-photos).
const { data: media } = useQuery({
  queryKey: computed(() => ['media', props.activityId]),
  queryFn: () => getActivityMedia(props.activityId),
  enabled: computed(() => !!props.activityId),
})
const mediaDragOver = ref(false)
const mediaUploading = ref(false)
const movingPhoto = ref<string | null>(null)
function refreshMedia() { return qc.invalidateQueries({ queryKey: ['media', props.activityId] }) }
async function addMedia(files: FileList | File[] | null) {
  const arr = Array.from(files ?? []).filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'))
  if (!arr.length) return
  mediaUploading.value = true
  try {
    await uploadActivityMedia(props.activityId, arr)
    await refreshMedia()
  } catch { push.error(tr('common.photoUploadFailed')) }
  finally { mediaUploading.value = false }
}
async function removeMedia(name: string) {
  try {
    await deleteActivityMedia(props.activityId, name)
    await refreshMedia()
  } catch { push.error(tr('common.couldNotRemovePhoto')) }
}
async function movePhotoToPersonal(name: string) {
  if (movingPhoto.value) return
  movingPhoto.value = name
  try {
    await makePhotoPersonal(props.activityId, name)
    await refreshMedia()
    push.success({ title: tr('common.movedToPersonal') })
  } catch { push.error(tr('common.couldNotMovePhoto')) }
  finally { movingPhoto.value = null }
}
const originLabel = (o: string) => (o === 'public' ? tr('common.publicDomain') : tr('common.personal'))
const mediaUrl = (name: string) => activityMediaUrl(props.activityId, name)

const activity = computed<ActivitySummary | null>(() =>
  activities.value?.find(a => a.id === props.activityId) ?? null,
)

// ── Form state ──────────────────────────────────────────────────────────────
const name = ref('')
const description = ref('')
const activityType = ref<string>('cycling')
const gearId = ref<string>('')
const selectedTags = ref<Set<string>>(new Set())
const tempC = ref<number | null>(null)
const humidityPct = ref<number | null>(null)
const windKph = ref<number | null>(null)
const weatherCondition = ref<string>('')
const weightKg = ref<number | null>(null)
const startLocation = ref<string>('')
const startCountry = ref<string>('')
const endLocation = ref<string>('')
const endCountry = ref<string>('')

// Seed the form once per ride. NOT on every `activity` identity change: the
// embedded attributes panel (and tag drag-drop, window-focus refetches, …)
// invalidate ['activities'] while the user is typing here, and re-seeding then
// would silently wipe their unsaved edits. Watching `activity` (not just the
// id) is still needed — the query may resolve after mount.
let seededFor: string | null = null
watch([activity, () => props.activityId], () => {
  const a = activity.value
  if (!a || seededFor === props.activityId) return
  seededFor = props.activityId
  name.value = a.name ?? ''
  description.value = a.description ?? ''
  activityType.value = a.activityType ?? 'cycling'
  gearId.value = a.gearId ?? ''
  selectedTags.value = new Set(a.tagIds ?? [])
  tempC.value = a.weatherTempC ?? null
  humidityPct.value = a.weatherHumidityPct ?? null
  windKph.value = a.weatherWindKph ?? null
  weatherCondition.value = a.weatherCondition ?? ''
  weightKg.value = a.weightKg ?? null
  startLocation.value = a.startLocation ?? ''
  startCountry.value = a.startCountry ?? ''
  endLocation.value = a.endLocation ?? ''
  endCountry.value = a.endCountry ?? ''
}, { immediate: true })

const saveMut = useMutation({
  mutationFn: () => updateActivity(props.activityId, {
    name: name.value.trim(),
    description: description.value,
    activityType: activityType.value || undefined,
    // '' clears gear (backend treats blank as explicit clear); an id assigns it.
    gearId: gearId.value,
    weatherTempC: tempC.value,
    weatherHumidityPct: humidityPct.value,
    weatherWindKph: windKph.value,
    weatherCondition: weatherCondition.value || null,
    weightKg: weightKg.value,
    startLocation: startLocation.value.trim() || null,
    startCountry: startCountry.value.trim().toUpperCase() || null,
    endLocation: endLocation.value.trim() || null,
    endCountry: endCountry.value.trim().toUpperCase() || null,
    tagIds: Array.from(selectedTags.value),
    // `as any` because the generated schema picks `string | undefined` for
    // nullable backend fields, but explicit `null` carries the same
    // skip-this-field semantics on the Spring side (`dto.field() != null`).
  } as any),
  onSuccess: async () => {
    // refetchType 'all' so the tours list refreshes even if its query is
    // momentarily inactive (e.g. the edit panel replaced the viewer pane).
    await qc.invalidateQueries({ queryKey: ['activities'], refetchType: 'all' })
    push.success({ title: tr('common.saved'), message: name.value })
    emit('done')
  },
  onError: () => push.error({ title: tr('common.couldNotSave') }),
})

// ── Read-only display helpers ──────────────────────────────────────────────
function fmtDuration(s: number | null | undefined): string {
  if (s == null) return '—'
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const sec = s % 60
  if (h > 0) return tr('common.durationHM', { h, m })
  if (m > 0) return tr('common.durationMS', { m, s: sec })
  return tr('common.durationS', { s: sec })
}
function fmtNumber(n: number | null | undefined, digits = 1, suffix = ''): string {
  if (n == null) return '—'
  return fmtNum(n, digits) + suffix
}
function fmtCoord(lat: number | null | undefined, lon: number | null | undefined): string {
  if (lat == null || lon == null) return '—'
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
}

// Source file lives at ~/.tourgaze/store/{sourceFilename}. We show the relative
// path because the absolute storage root is install-dependent; the user can
// resolve it from the app's data dir if they ever need to copy the original.
const sourcePath = computed(() => {
  const fn = activity.value?.sourceFilename
  return fn ? `~/.tourgaze/store/${fn}` : null
})

// Source-file provenance is reference info → collapsed by default.
const srcOpen = ref(false)

async function copyToClipboard(text: string | null | undefined) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    push.success({ title: tr('editTour.copied') })
  } catch {
    push.error(tr('editTour.clipboardBlocked'))
  }
}
</script>

<template>
  <div class="h-full flex flex-col bg-background overflow-hidden">
    <div class="flex items-center gap-2 px-4 py-2 border-b border-border">
      <Bike :size="16" class="text-primary" />
      <h2 class="text-sm font-semibold">{{ $t('editTour.editTour') }}</h2>
      <span v-if="activity?.startTime" class="ml-auto text-[10px] text-muted-fg">
        {{ new Date(activity.startTime).toLocaleDateString(formatLocale, { day: '2-digit', month: 'short', year: 'numeric' }) }}
      </span>
    </div>

    <div class="flex-1 overflow-y-auto px-6 py-3 space-y-3 w-full">
      <!-- ── Ride stats (read-only, parsed from the FIT) ────────────────────── -->
      <div v-if="activity" class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] p-3 rounded bg-muted/20 border border-border">
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Bike :size="10" />{{ $t('common.sport') }}</div>
          <select v-model="activityType" class="mt-0.5 w-full bg-transparent border border-border rounded px-1 py-0.5 text-[11px] font-medium focus:outline-none focus:border-primary">
            <option v-for="s in sports ?? []" :key="s.key" :value="s.key">{{ sportName(s) }}</option>
            <option v-if="activityType && !(sports ?? []).some(s => s.key === activityType)" :value="activityType">{{ activityType }}</option>
          </select>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Ruler :size="10" />{{ $t('common.distance') }}</div>
          <div class="font-medium">{{ fmtNumber(activity.distanceKm, 1, ' km') }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Timer :size="10" />{{ $t('common.duration') }}</div>
          <div class="font-medium">{{ fmtDuration(activity.durationS) }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Timer :size="10" />{{ $t('common.moving') }}</div>
          <div class="font-medium">{{ fmtDuration(activity.movingTimeS) }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Mountain :size="10" />{{ $t('common.elevationTotal') }}</div>
          <div class="font-medium">{{ fmtNumber(activity.elevationGainM, 0, ' m') }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Gauge :size="10" />{{ $t('common.avgSpeed') }}</div>
          <div class="font-medium">{{ fmtNumber(activity.avgSpeedKmh, 1, ' km/h') }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><Gauge :size="10" />{{ $t('common.maxSpeed') }}</div>
          <div class="font-medium">{{ fmtNumber(activity.maxSpeedKmh, 1, ' km/h') }}</div>
        </div>
        <div>
          <div class="text-muted-fg flex items-center gap-1"><ActivityIcon :size="10" />{{ $t('editTour.hrAvgMax') }}</div>
          <div class="font-medium">{{ activity.avgHr ?? '—' }} / {{ activity.maxHr ?? '—' }}</div>
        </div>
        <div v-if="activity.avgCadence != null || activity.maxCadence != null">
          <div class="text-muted-fg flex items-center gap-1"><RotateCw :size="10" />{{ $t('editTour.cadenceAvgMax') }}</div>
          <div class="font-medium">{{ activity.avgCadence ?? '—' }} / {{ activity.maxCadence ?? '—' }} rpm</div>
        </div>
        <div v-if="activity.avgPowerW != null || activity.maxPowerW != null">
          <div class="text-muted-fg flex items-center gap-1"><Zap :size="10" />{{ $t('editTour.powerAvgMax') }}</div>
          <div class="font-medium">{{ activity.avgPowerW ?? '—' }} / {{ activity.maxPowerW ?? '—' }} W</div>
        </div>
      </div>

      <!-- ── Start location minimap + location labels ───────────────────────── -->
      <div v-if="activity?.startLat != null && activity?.startLon != null">
        <div class="text-xs font-medium text-muted-fg mb-1 flex items-center gap-1">
          <MapPin :size="11" /> {{ $t('common.start') }} <span class="text-[10px] font-normal ml-1">{{ fmtCoord(activity.startLat, activity.startLon) }}</span>
        </div>
        <StartLocationMap
          :lat="activity.startLat ?? null"
          :lon="activity.startLon ?? null"
          :activity-id="activity.id ?? null"
        />
        <div class="grid grid-cols-2 gap-3 mt-2">
          <LocationAutocomplete
            v-model:location="startLocation"
            v-model:country="startCountry"
            :label="$t('common.startLocation')"
            placeholder-location="e.g. Tegernsee"
            placeholder-country="DE"
            compact
          />
          <LocationAutocomplete
            v-model:location="endLocation"
            v-model:country="endCountry"
            :label="$t('common.endLocation')"
            placeholder-location="(blank = loop)"
            placeholder-country=""
            compact
          />
        </div>
      </div>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg">{{ $t('common.name') }}</span>
        <input v-model="name"
          class="mt-1 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm focus:border-primary focus:outline-none" />
      </label>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg">{{ $t('common.description') }}</span>
        <textarea v-model="description" rows="3"
          class="mt-1 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm focus:border-primary focus:outline-none" />
      </label>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg flex items-center gap-1">
          <Scale :size="11" /> {{ $t('common.weightKg') }} <span class="text-[10px] font-normal opacity-60">— {{ $t('editTour.weightHint') }}</span>
        </span>
        <input v-model.number="weightKg" type="number" step="0.1" min="30" max="200"
          placeholder="—"
          class="mt-1 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm focus:border-primary focus:outline-none" />
      </label>

      <div class="text-sm">
        <div class="flex items-center gap-1.5 text-xs font-medium text-muted-fg mb-1">
          <CloudSun :size="13" />
          <span>{{ $t('common.weather') }}</span>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div><span class="text-[10px] text-muted-fg">{{ $t('common.tempC') }}</span>
            <input v-model.number="tempC" type="number" step="0.1" placeholder="—"
              class="block w-full mt-0.5 rounded border border-border bg-transparent px-2 py-1 text-xs" />
          </div>
          <div><span class="text-[10px] text-muted-fg">{{ $t('common.humidity') }}</span>
            <input v-model.number="humidityPct" type="number" placeholder="—"
              class="block w-full mt-0.5 rounded border border-border bg-transparent px-2 py-1 text-xs" />
          </div>
          <div><span class="text-[10px] text-muted-fg">{{ $t('common.wind') }}</span>
            <input v-model.number="windKph" type="number" step="0.1" placeholder="—"
              class="block w-full mt-0.5 rounded border border-border bg-transparent px-2 py-1 text-xs" />
          </div>
        </div>
        <div class="mt-2 flex items-center gap-2">
          <label class="flex-1 block text-sm">
            <span class="text-[10px] text-muted-fg">{{ $t('common.condition') }}</span>
            <select v-model="weatherCondition" class="mt-0.5 block w-full rounded border border-border bg-transparent px-2 py-1 text-xs">
              <option value="">—</option>
              <option v-for="c in conditions" :key="c" :value="c">{{ weatherLabel(c) }}</option>
            </select>
          </label>
          <component v-if="weatherIcon(weatherCondition)" :is="weatherIcon(weatherCondition)"
            :size="22" :class="['mt-3 flex-shrink-0', weatherColor(weatherCondition)]" />
        </div>
      </div>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg flex items-center gap-1"><Bike :size="11" /> {{ $t('common.gear') }}</span>
        <select v-model="gearId"
          class="mt-1 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm focus:border-primary focus:outline-none">
          <option value="">{{ $t('common.none') }}</option>
          <option v-for="g in gear" :key="g.id!" :value="g.id">{{ g.name }}<template v-if="g.type"> ({{ gearTypeName(g.type) }})</template></option>
        </select>
      </label>

      <div>
        <span class="text-xs font-medium text-muted-fg flex items-center gap-1 mb-1"><TagIcon :size="11" /> {{ $t('common.tags') }}</span>
        <TagCombobox v-model="selectedTags" />
      </div>

      <!-- Photos — drop personal photos onto this ride (geo-matched by EXIF) -->
      <div>
        <span class="text-xs font-medium text-muted-fg flex items-center gap-1 mb-1"><ImagePlus :size="11" /> {{ $t('common.photos') }}</span>
        <div
          class="rounded-md border border-dashed px-3 py-3 text-center transition-colors cursor-pointer"
          :class="mediaDragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'"
          @click="($refs.mediaInput as HTMLInputElement).click()"
          @dragover.prevent="mediaDragOver = true"
          @dragleave="mediaDragOver = false"
          @drop.prevent="mediaDragOver = false; addMedia($event.dataTransfer?.files ?? null)"
        >
          <input ref="mediaInput" type="file" accept="image/*,video/*" multiple class="hidden"
            @change="addMedia(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
          <div class="text-[11px] text-muted-fg flex items-center justify-center gap-1.5">
            <ImagePlus :size="13" />
            {{ mediaUploading ? $t('common.uploading') : $t('common.dropPhotosOrVideosHere') }}
          </div>
        </div>
        <!-- Legend so public-domain vs personal photos are distinguishable. -->
        <div v-if="media && media.length" class="flex items-center gap-3 mt-2 text-[10px] text-muted-fg">
          <span class="inline-flex items-center gap-1"><span class="photo-legend-dot photo-legend-dot--public"><Globe :size="9" /></span>{{ $t('common.publicDomain') }}</span>
          <span class="inline-flex items-center gap-1"><span class="photo-legend-dot photo-legend-dot--personal"><UserRound :size="9" /></span>{{ $t('common.personal') }}</span>
        </div>
        <div v-if="media && media.length" class="grid grid-cols-4 sm:grid-cols-5 gap-1.5 mt-1.5">
          <div v-for="m in media" :key="m.name" class="relative group aspect-square rounded overflow-hidden border border-border"
            :title="m.author ? $t('editTour.photoBy') + ' ' + m.author : ''">
            <video v-if="isVideoFile(m.name)" :src="mediaUrl(m.name)" class="w-full h-full object-cover" muted preload="metadata" />
            <img v-else :src="mediaUrl(m.name)" :alt="m.name" class="w-full h-full object-cover" loading="lazy" />

            <!-- Origin badge (bottom) -->
            <span class="absolute bottom-0 inset-x-0 px-0.5 py-px text-[7px] font-semibold text-white text-center inline-flex items-center justify-center gap-0.5"
              :class="m.origin === 'public' ? 'bg-emerald-600/85' : 'bg-slate-700/85'">
              <component :is="m.origin === 'public' ? Globe : UserRound" :size="7" />{{ originLabel(m.origin) }}
            </span>

            <!-- Always-visible delete button (top-right). -->
            <button type="button"
              class="absolute top-1 right-1 w-5 h-5 inline-flex items-center justify-center rounded-full bg-red-600 text-white shadow ring-1 ring-white/70 hover:bg-red-700 transition-colors"
              :title="$t('common.deletePhoto')" @click.stop="removeMedia(m.name)">
              <XIcon :size="12" :stroke-width="3" />
            </button>

            <!-- Public → move to personal (top-left). -->
            <button v-if="m.origin === 'public'" type="button"
              class="absolute top-1 left-1 w-5 h-5 inline-flex items-center justify-center rounded-full bg-black/60 text-white shadow ring-1 ring-white/40 hover:bg-black/85 transition-colors disabled:opacity-40"
              :disabled="movingPhoto === m.name" :title="$t('editTour.moveToPersonal')" @click.stop="movePhotoToPersonal(m.name)">
              <UserRound :size="11" />
            </button>
          </div>
        </div>
      </div>

      <!-- ── Events & attributes ───────────────────────────────────────────── -->
      <div v-if="activity" class="border-t border-border pt-3">
        <div class="text-xs font-medium text-muted-fg flex items-center gap-1 mb-2">
          <Tags :size="11" /> {{ $t('editTour.eventsAttributes') }}
        </div>
        <RideAttributesPanel :activity-id="activityId" />
      </div>

      <!-- ── Source provenance (read-only, collapsible) ─────────────────────── -->
      <div v-if="activity" class="text-[11px] border-t border-border pt-3 space-y-1.5">
        <button type="button" class="w-full text-xs font-medium text-muted-fg flex items-center gap-1 hover:text-foreground"
          @click="srcOpen = !srcOpen">
          <component :is="srcOpen ? ChevronDown : ChevronRight" :size="12" />
          <FileText :size="11" /> {{ $t('editTour.sourceFile') }}
        </button>
        <div v-if="srcOpen" class="grid grid-cols-[100px_1fr_auto] gap-x-2 gap-y-1 items-center">
          <div class="text-muted-fg">{{ $t('common.format') }}</div>
          <div class="font-mono">{{ activity.sourceFormat?.toUpperCase() ?? '—' }}</div>
          <div />

          <div class="text-muted-fg">{{ $t('editTour.original') }}</div>
          <div class="font-mono truncate" :title="activity.originalFilename ?? ''">{{ activity.originalFilename ?? '—' }}</div>
          <button v-if="activity.originalFilename"
            class="btn-icon" :title="$t('editTour.copyOriginalFilename')"
            @click="copyToClipboard(activity.originalFilename)">
            <Copy :size="11" />
          </button>

          <div class="text-muted-fg">{{ $t('editTour.storedAs') }}</div>
          <div class="font-mono truncate text-[10px] opacity-75" :title="activity.sourceFilename ?? ''">{{ activity.sourceFilename ?? '—' }}</div>
          <button v-if="activity.sourceFilename"
            class="btn-icon" :title="$t('editTour.copyStoredFilenameContent')"
            @click="copyToClipboard(activity.sourceFilename)">
            <Copy :size="11" />
          </button>

          <div class="text-muted-fg">{{ $t('editTour.path') }}</div>
          <div class="font-mono text-[10px] truncate" :title="sourcePath ?? ''">{{ sourcePath ?? '—' }}</div>
          <button v-if="sourcePath"
            class="btn-icon" :title="$t('editTour.copyFullPath')"
            @click="copyToClipboard(sourcePath)">
            <Copy :size="11" />
          </button>

          <div class="text-muted-fg flex items-center gap-1"><Hash :size="10" />SHA-256</div>
          <div class="font-mono text-[10px] truncate" :title="activity.sourceHash ?? ''">
            {{ activity.sourceHash ? activity.sourceHash.substring(0, 16) + '…' : '—' }}
          </div>
          <button v-if="activity.sourceHash"
            class="btn-icon" :title="$t('editTour.copyFullHash')"
            @click="copyToClipboard(activity.sourceHash)">
            <Copy :size="11" />
          </button>

          <div class="text-muted-fg">{{ $t('editTour.imported') }}</div>
          <div class="font-mono">{{ fmtDateTime(activity.importedAt) }}</div>
          <div />

          <div class="text-muted-fg">{{ $t('editTour.activityId') }}</div>
          <div class="font-mono text-[10px] truncate" :title="activity.id ?? ''">{{ activity.id ?? '—' }}</div>
          <button v-if="activity.id" class="btn-icon" :title="$t('editTour.copyActivityId')"
            @click="copyToClipboard(activity.id)">
            <Copy :size="11" />
          </button>
        </div>
      </div>
    </div>

    <div class="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-border bg-muted/10">
      <button class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded border border-transparent text-muted-fg hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-900 disabled:opacity-50"
        :disabled="deleteMut.isPending.value"
        :title="$t('editTour.deleteTourPermanentlyAlso')"
        @click="showDeleteConfirm = true">
        <Trash2 :size="12" /> {{ deleteMut.isPending.value ? $t('common.deleting') : $t('editTour.deleteTour') }}
      </button>
      <div class="flex items-center gap-2">
        <button class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded border border-border text-muted-fg hover:text-foreground"
          @click="emit('cancel')">
          <XIcon :size="12" /> {{ $t('common.cancel') }}
        </button>
        <button class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-primary text-primary-fg hover:bg-primary/90 disabled:opacity-50"
          :disabled="saveMut.isPending.value || !name.trim()" @click="saveMut.mutate()">
          <Save :size="12" /> {{ saveMut.isPending.value ? $t('common.saving') : $t('common.save') }}
        </button>
      </div>
    </div>

    <ConfirmDialog :open="showDeleteConfirm" :title="$t('editTour.deleteTourQuestion')"
      :message="$t('editTour.deleteQuestion', { name: tourName })"
      :confirm-label="$t('editTour.deleteTour')" :busy="deleteMut.isPending.value"
      @confirm="deleteMut.mutate()" @cancel="showDeleteConfirm = false" />
  </div>
</template>
