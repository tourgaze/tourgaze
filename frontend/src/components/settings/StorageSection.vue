<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import { getDiskUsage, purgeCache, getSettings, saveSetting, openRepositoryFolder, checkIntegrity, exportMetadata, purgeOrphans, type IntegrityReport } from '@/api/client'
import { FolderOpen, ShieldCheck } from '@lucide/vue'
import { tr } from '@/i18n'
import RichText from '@/components/RichText.vue'
import { fmtNum } from '@/lib/format'

const qc = useQueryClient()
const { data: disk, refetch } = useQuery({ queryKey: ['disk'], queryFn: getDiskUsage })

// "Reduce uploaded images" — downscale big photos on upload (default on; absent = on).
const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings })
const reduceImages = ref(true)
watch(settings, (list) => {
  reduceImages.value = list?.find(s => s.key === 'media.reduceImages')?.value !== 'false'
}, { immediate: true })
const reduceMut = useMutation({
  mutationFn: (on: boolean) => saveSetting('media.reduceImages', on ? 'true' : 'false'),
  onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }) },
  onError: () => push.error(tr('settings.storage.couldNotSaveSetting')),
})
function toggleReduce() {
  reduceImages.value = !reduceImages.value
  reduceMut.mutate(reduceImages.value)
}
const adminUnsupported = computed(() =>
  disk.value?.storeBytes === 0 && disk.value?.cacheBytes === 0
  && disk.value?.tilesBytes === 0 && disk.value?.totalBytes === 0,
)

const purgeMut = useMutation({
  mutationFn: purgeCache,
  onSuccess: (r) => {
    push.success({ title: tr('settings.storage.cachePurged'), message: tr('settings.storage.filesRemoved', {}, r.deleted) })
    refetch()
  },
  onError: (e: any) => {
    if (String(e?.message ?? '').includes('ADMIN_ENDPOINT_UNSUPPORTED')) {
      push.warning({ title: tr('settings.storage.unavailableOnCurrentBackend') })
      return
    }
    push.error(tr('settings.storage.failedToPurgeCache'))
  },
})

// Force a full metadata-sidecar export (rider + gear + every ride). Sidecars
// are normally kept current on every change; this is the on-demand full
// reconcile (e.g. after editing files outside the app).
const exportMetaMut = useMutation({
  mutationFn: exportMetadata,
  onSuccess: (r) => push.success({ title: tr('settings.storage.metadataBackedUp'), message: tr('settings.storage.sidecarsWritten', {}, r.written) }),
  onError: () => push.error(tr('settings.storage.metadataBackupFailed')),
})

// Download a ZIP recreating every ride's original dropped file (name + content)
// + its metadata sidecar — a plaintext escape hatch (handy with encryption) and
// a re-importable backup (unzip into the inbox).
const exportMedia = ref(false)
function exportRides() {
  window.location.href = '/api/admin/export' + (exportMedia.value ? '?media=true' : '')
}

// DB ↔ filesystem integrity check (missing files, bit-rot, orphan folders).
const integrity = ref<IntegrityReport | null>(null)
// Generated arrays are optional → normalise for the template.
const rep = computed(() => integrity.value ? {
  total: integrity.value.totalActivities ?? 0,
  missing: integrity.value.missing ?? [],
  corrupt: integrity.value.corrupt ?? [],
  orphans: integrity.value.orphanFolders ?? [],
} : null)
const integrityMut = useMutation({
  mutationFn: checkIntegrity,
  onSuccess: (r) => {
    integrity.value = r
    const issues = (r.missing?.length ?? 0) + (r.corrupt?.length ?? 0) + (r.orphanFolders?.length ?? 0)
    if (issues === 0) push.success({ title: tr('settings.storage.allGood'), message: tr('settings.storage.noProblems', {}, r.totalActivities ?? 0) })
    else push.warning({ title: tr('settings.storage.issuesFound', {}, issues), message: tr('settings.storage.seeReportBelow') })
  },
  onError: () => push.error(tr('settings.storage.integrityCheckFailed')),
})

// Remove orphan store/<id> folders (leftovers with no matching ride).
const purgeOrphansMut = useMutation({
  mutationFn: purgeOrphans,
  onSuccess: (r) => {
    const mb = fmtNum(r.bytesFreed / (1024 * 1024), 1)
    push.success({ title: tr('settings.storage.orphansRemoved', {}, r.removed), message: tr('settings.storage.freed', { size: `${mb} MB` }) })
    integrityMut.mutate() // refresh the report
    refetch()
  },
  onError: () => push.error(tr('settings.storage.couldNotRemoveOrphanFolders')),
})

// Open the repository folder in the OS file manager (server-side; only works when
// the app runs on your own machine, not a remote/container backend).
const openFolderMut = useMutation({
  mutationFn: openRepositoryFolder,
  onSuccess: (r) => push.success({ title: tr('settings.storage.openingFolder'), message: r.path }),
  onError: (e: any) => push.warning({ title: tr('settings.storage.couldntOpenFolder'), message: String(e?.message ?? '') }),
})

function fmtBytes(b: number | undefined): string {
  if (b == null) return '—'
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${fmtNum(b / 1024, 1)} KB`
  if (b < 1024 * 1024 * 1024) return `${fmtNum(b / 1024 / 1024, 1)} MB`
  return `${fmtNum(b / 1024 / 1024 / 1024, 2)} GB`
}
</script>

<template>
  <div class="w-full space-y-4">
    <div class="p-4 rounded border border-border bg-muted/10 space-y-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-medium">{{ $t('settings.storage.repositoryFolder') }}</p>
          <p class="text-[11px] text-muted-fg mt-0.5">
            <RichText :text="$t('settings.storage.repositoryHint')" />
          </p>
        </div>
        <button class="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded border border-border hover:border-primary hover:text-primary transition-colors shrink-0 disabled:opacity-50"
          :disabled="openFolderMut.isPending.value" @click="openFolderMut.mutate()">
          <FolderOpen :size="14" /> {{ $t('settings.storage.openFolder') }}
        </button>
      </div>
      <!-- Where the library actually lives on disk (resolved server-side). Handy
           when the app runs headless/in a container and "Open folder" is a no-op. -->
      <dl v-if="disk?.repositoryDir" class="text-[11px] space-y-1.5 border-t border-border pt-3">
        <div>
          <dt class="text-muted-fg">{{ $t('settings.storage.repositoryRoot') }}</dt>
          <dd class="font-mono text-foreground break-all select-all">{{ disk.repositoryDir }}</dd>
        </div>
        <div v-if="disk?.libraryFile">
          <dt class="text-muted-fg">{{ $t('settings.storage.userInformationProfileGear') }}</dt>
          <dd class="font-mono text-foreground break-all select-all">{{ disk.libraryFile }}</dd>
        </div>
      </dl>
    </div>

    <div class="grid grid-cols-2 gap-2 text-sm p-4 rounded border border-border bg-muted/10">
      <div class="text-muted-fg">{{ $t('settings.storage.fitFilesStore') }}</div>
      <div class="font-mono text-right">{{ fmtBytes(disk?.storeBytes) }}</div>
      <div class="text-muted-fg">{{ $t('settings.storage.trackCache') }}</div>
      <div class="font-mono text-right">{{ fmtBytes(disk?.cacheBytes) }}</div>
      <div class="text-muted-fg">{{ $t('settings.storage.tileCache') }}</div>
      <div class="font-mono text-right">{{ fmtBytes(disk?.tilesBytes) }}</div>
      <div class="text-foreground font-medium border-t border-border pt-2 mt-1 col-span-1">{{ $t('common.total') }}</div>
      <div class="font-mono text-right font-medium border-t border-border pt-2 mt-1">{{ fmtBytes(disk?.totalBytes) }}</div>
    </div>

    <div class="flex items-start justify-between gap-3 p-4 rounded border border-border bg-muted/10">
      <div>
        <p class="text-sm font-medium">{{ $t('settings.storage.reduceUploadedImages') }}</p>
        <p class="text-[11px] text-muted-fg mt-0.5">
          {{ $t('settings.storage.downscaleLargePhotosTo2048') }}
        </p>
      </div>
      <button type="button" role="switch" :aria-checked="reduceImages"
        class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
        :class="reduceImages ? 'bg-primary' : 'bg-muted-fg/40'"
        @click="toggleReduce">
        <span class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
          :class="reduceImages ? 'translate-x-4' : 'translate-x-0.5'" />
      </button>
    </div>

    <div class="flex items-start justify-between gap-3 p-4 rounded border border-border bg-muted/10">
      <div>
        <p class="text-sm font-medium">{{ $t('settings.storage.purgeTrackCache') }}</p>
        <p class="text-[11px] text-muted-fg mt-0.5">
          {{ adminUnsupported
            ? $t('settings.storage.notAvailableOnCurrentBackend')
            : $t('settings.storage.deletesCachedJsonFilesThey') }}
        </p>
      </div>
      <button class="px-3 py-1.5 text-sm font-medium rounded border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
        :disabled="purgeMut.isPending.value || adminUnsupported" @click="purgeMut.mutate()">
        {{ purgeMut.isPending.value ? $t('settings.storage.purging') : $t('settings.storage.purge') }}
      </button>
    </div>

    <div class="flex items-start justify-between gap-3 p-4 rounded border border-border bg-muted/10">
      <div>
        <p class="text-sm font-medium">{{ $t('settings.storage.backUpMetadataNow') }}</p>
        <p class="text-[11px] text-muted-fg mt-0.5">
          <RichText :text="$t('settings.storage.metadataHint')" />
        </p>
      </div>
      <button class="px-3 py-1.5 text-sm font-medium rounded border border-border hover:border-primary hover:text-primary transition-colors shrink-0 disabled:opacity-50"
        :disabled="exportMetaMut.isPending.value" @click="exportMetaMut.mutate()">
        {{ exportMetaMut.isPending.value ? $t('settings.storage.backingUp') : $t('settings.storage.backUpNow') }}
      </button>
    </div>

    <div class="flex items-start justify-between gap-3 p-4 rounded border border-border bg-muted/10">
      <div>
        <p class="text-sm font-medium">{{ $t('settings.storage.exportAllRidesZip') }}</p>
        <p class="text-[11px] text-muted-fg mt-0.5">
          <RichText :text="$t('settings.storage.exportHint')" />
        </p>
        <label class="flex items-center gap-1.5 mt-1.5 text-[11px] text-muted-fg cursor-pointer select-none">
          <input type="checkbox" v-model="exportMedia" class="accent-primary" />
          <RichText :text="$t('settings.storage.includeMedia')" />
        </label>
      </div>
      <button class="px-3 py-1.5 text-sm font-medium rounded border border-border hover:border-primary hover:text-primary transition-colors shrink-0"
        @click="exportRides">
        {{ $t('settings.storage.download') }}
      </button>
    </div>

    <!-- DB ↔ filesystem integrity check -->
    <div class="p-4 rounded border border-border bg-muted/10 space-y-2">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-medium flex items-center gap-1.5"><ShieldCheck :size="14" /> {{ $t('settings.storage.checkIntegrity') }}</p>
          <p class="text-[11px] text-muted-fg mt-0.5">
            <RichText :text="$t('settings.storage.integrityHint')" />
          </p>
        </div>
        <button class="px-3 py-1.5 text-sm font-medium rounded border border-border hover:border-primary hover:text-primary transition-colors shrink-0 disabled:opacity-50"
          :disabled="integrityMut.isPending.value" @click="integrityMut.mutate()">
          {{ integrityMut.isPending.value ? $t('settings.storage.checking') : $t('settings.storage.runCheck') }}
        </button>
      </div>
      <div v-if="rep" class="text-[11px]">
        <div class="flex flex-wrap gap-x-4 gap-y-1 font-mono">
          <span>{{ $t('common.rides', rep.total ?? 0) }}</span>
          <span :class="rep.missing.length ? 'text-red-600' : 'text-muted-fg'">{{ $t('settings.storage.missing', { n: rep.missing.length }) }}</span>
          <span :class="rep.corrupt.length ? 'text-red-600' : 'text-muted-fg'">{{ $t('settings.storage.corrupt', { n: rep.corrupt.length }) }}</span>
          <span :class="rep.orphans.length ? 'text-amber-600' : 'text-muted-fg'">{{ $t('settings.storage.orphans', rep.orphans.length) }}</span>
        </div>
        <ul v-if="rep.missing.length || rep.corrupt.length || rep.orphans.length"
          class="mt-1.5 space-y-0.5 text-muted-fg max-h-40 overflow-y-auto">
          <li v-for="m in rep.missing" :key="'m' + m.id" class="text-red-600">⚠ {{ $t('settings.storage.missingFile') }} — {{ m.name || m.id }}</li>
          <li v-for="c in rep.corrupt" :key="'c' + c.id" class="text-red-600">⚠ {{ $t('settings.storage.contentChanged') }} — {{ c.name || c.id }}</li>
          <li v-for="o in rep.orphans" :key="'o' + o" class="text-amber-600">⌁ {{ $t('settings.storage.orphanFolder') }} — {{ o }}</li>
        </ul>
        <p v-else class="mt-1 text-emerald-600">✓ {{ $t('settings.storage.inSync') }}</p>
        <button v-if="rep.orphans.length"
          class="mt-2 px-3 py-1.5 text-sm font-medium rounded border border-amber-400 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors disabled:opacity-50"
          :disabled="purgeOrphansMut.isPending.value" @click="purgeOrphansMut.mutate()">
          {{ purgeOrphansMut.isPending.value ? $t('common.removing') : $t('settings.storage.removeOrphans', rep.orphans.length) }}
        </button>
      </div>
    </div>
  </div>
</template>
