<script setup lang="ts">
import { ref } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import { getMapProviders, createMapProvider, updateMapProvider, deleteMapProvider, testMapProvider, type MapProvider } from '@/api/client'
import { Trash2, Map as MapIcon, Pencil, Check, X, Plus, Wifi, Loader2 } from '@lucide/vue'
import { tr } from '@/i18n'
import RichText from '@/components/RichText.vue'

const qc = useQueryClient()
const { data: providers, isPending } = useQuery({ queryKey: ['map-providers'], queryFn: getMapProviders })

function blank(): MapProvider {
  return { name: '', type: 'raster', urlTemplate: '', styleUrl: '', attribution: '', maxZoom: 19, dark: false }
}
const draft = ref<MapProvider>(blank())
const editingId = ref<string | null>(null)
const formOpen = ref(false)

const testResult = ref<{ ok: boolean; message: string } | null>(null)
function openAdd() { draft.value = blank(); editingId.value = null; formOpen.value = true; testResult.value = null }
function openEdit(p: MapProvider) { draft.value = { ...p }; editingId.value = p.id ?? null; formOpen.value = true; testResult.value = null }
function cancel() { formOpen.value = false; editingId.value = null; testResult.value = null }

// Probe the draft against the live server before saving — surfaces typos,
// dead hosts and wrong-shape URLs without persisting a broken provider.
const testMut = useMutation({
  mutationFn: () => {
    const d = draft.value
    return testMapProvider({
      name: d.name.trim() || 'test', type: d.type,
      urlTemplate: d.type === 'raster' ? (d.urlTemplate?.trim() || null) : null,
      styleUrl: d.type === 'vector' ? (d.styleUrl?.trim() || null) : null,
    })
  },
  onSuccess: (r) => { testResult.value = r },
  onError: () => { testResult.value = { ok: false, message: tr('settings.maps.testRequestFailed') } },
})
function runTest() { testResult.value = null; testMut.mutate() }

function invalidate() { qc.invalidateQueries({ queryKey: ['map-providers'] }); qc.invalidateQueries({ queryKey: ['tile-providers'] }) }

const saveMut = useMutation({
  mutationFn: () => {
    const d = draft.value
    const body: MapProvider = {
      name: d.name.trim(), description: d.description?.trim() || null, type: d.type,
      urlTemplate: d.type === 'raster' ? (d.urlTemplate?.trim() || null) : null,
      styleUrl: d.type === 'vector' ? (d.styleUrl?.trim() || null) : null,
      maxZoom: d.maxZoom ?? 19, attribution: d.attribution?.trim() || null, dark: !!d.dark,
    }
    return editingId.value ? updateMapProvider(editingId.value, body) : createMapProvider(body)
  },
  onSuccess: () => { invalidate(); push.success({ title: editingId.value ? tr('settings.maps.providerUpdated') : tr('settings.maps.providerAdded') }); formOpen.value = false; editingId.value = null },
  onError: () => push.error(tr('settings.maps.saveFailedRasterNeedsTile')),
})
const deleteMut = useMutation({
  mutationFn: (id: string) => deleteMapProvider(id),
  onSuccess: () => { invalidate(); push.success({ title: tr('settings.maps.providerDeleted') }) },
  onError: () => push.error(tr('settings.maps.deleteFailed')),
})

const canSave = () => !!draft.value.name.trim() &&
  (draft.value.type === 'raster' ? !!draft.value.urlTemplate?.trim() : !!draft.value.styleUrl?.trim())
</script>

<template>
  <div class="w-full space-y-4">
    <p class="text-[11px] text-muted-fg">
      <RichText :text="$t('settings.maps.hint', { url: 'https://tile.example.org/{z}/{x}/{y}.png' })" />
    </p>

    <div v-if="isPending" class="animate-pulse flex flex-col gap-2">
      <div v-for="i in 2" :key="i" class="h-10 bg-muted/20 rounded"></div>
    </div>
    <div v-else-if="!providers || providers.length === 0" class="text-sm text-muted-fg p-4 border border-dashed border-border rounded text-center">
      {{ $t('settings.maps.noCustomProvidersYetBuilt') }}
    </div>
    <div v-else class="space-y-2">
      <div v-for="p in providers" :key="p.id!" class="flex items-center justify-between gap-2 p-3 bg-muted/10 border border-border rounded text-sm">
        <div class="flex items-center gap-2.5 min-w-0">
          <MapIcon :size="15" class="text-muted-fg shrink-0" />
          <div class="min-w-0">
            <div class="font-medium text-foreground truncate">{{ p.name }}</div>
            <div class="text-[11px] text-muted-fg truncate">
              <span class="uppercase tracking-wide">{{ p.type }}</span>
              · {{ p.type === 'raster' ? p.urlTemplate : p.styleUrl }}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          <button class="btn-icon" :title="$t('common.edit')" @click="openEdit(p)"><Pencil :size="14" /></button>
          <button class="btn-icon btn-icon-danger" :title="$t('common.delete')" @click="deleteMut.mutate(p.id!)"><Trash2 :size="14" /></button>
        </div>
      </div>
    </div>

    <button v-if="!formOpen" class="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded border border-border hover:border-primary hover:text-primary" @click="openAdd">
      <Plus :size="14" /> {{ $t('settings.maps.addProvider') }}
    </button>

    <form v-else @submit.prevent="saveMut.mutate()" class="p-4 border border-border bg-background rounded space-y-2">
      <h3 class="font-medium text-sm">{{ editingId ? $t('settings.maps.editProvider') : $t('settings.maps.addProvider') }}</h3>
      <div class="grid grid-cols-2 gap-3">
        <input v-model="draft.name" required :placeholder="$t('settings.maps.nameExampleOpentopomap')"
          class="px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
        <select v-model="draft.type"
          class="px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary">
          <option value="raster">{{ $t('settings.maps.rasterXyzTiles') }}</option>
          <option value="vector">{{ $t('settings.maps.vectorStyleJson') }}</option>
        </select>
      </div>
      <input v-if="draft.type === 'raster'" v-model="draft.urlTemplate" placeholder="https://…/{z}/{x}/{y}.png"
        @input="testResult = null"
        class="w-full px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary font-mono text-[12px]" />
      <input v-else v-model="draft.styleUrl" placeholder="https://…/style.json"
        @input="testResult = null"
        class="w-full px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary font-mono text-[12px]" />
      <input v-model="draft.attribution" :placeholder="$t('settings.maps.attributionHtmlAllowedOptional')"
        class="w-full px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
      <div class="flex items-center gap-3">
        <label class="flex items-center gap-1.5 text-xs text-muted-fg">
          {{ $t('settings.maps.maxZoom') }}
          <input v-model.number="draft.maxZoom" type="number" min="1" max="22"
            class="w-16 px-2 py-1 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
        </label>
        <label class="flex items-center gap-1.5 text-xs text-muted-fg">
          <input v-model="draft.dark" type="checkbox" class="accent-primary" /> {{ $t('settings.maps.darkBasemap') }}
        </label>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="submit" :disabled="saveMut.isPending.value || !canSave()"
          class="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded bg-primary text-primary-fg hover:bg-primary/90 disabled:opacity-50">
          <Check :size="13" /> {{ editingId ? $t('common.save') : $t('common.add') }}
        </button>
        <button type="button" :disabled="testMut.isPending.value || !canSave()"
          class="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded border border-border text-muted-fg hover:text-primary hover:border-primary disabled:opacity-50"
          @click="runTest">
          <Loader2 v-if="testMut.isPending.value" :size="13" class="animate-spin" />
          <Wifi v-else :size="13" /> {{ $t('settings.maps.test') }}
        </button>
        <button type="button" class="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded border border-border text-muted-fg hover:text-foreground" @click="cancel">
          <X :size="13" /> {{ $t('common.cancel') }}
        </button>
      </div>
      <p v-if="testResult" class="flex items-start gap-1.5 text-[12px]"
        :class="testResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'">
        <component :is="testResult.ok ? Check : X" :size="14" class="shrink-0 mt-px" />
        <span>{{ testResult.message }}</span>
      </p>
    </form>
  </div>
</template>
