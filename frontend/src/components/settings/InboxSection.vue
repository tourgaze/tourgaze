<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import { getSettings, saveSetting } from '@/api/client'
import { FolderInput, Save, RefreshCw, Plus, Trash2 } from '@lucide/vue'
import { tr } from '@/i18n'
import RichText from '@/components/RichText.vue'

type InboxSource = { label: string; path: string; keepOriginal: boolean }

const qc = useQueryClient()
const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings })

// Inbox folders live in the `inbox.sources` setting as a JSON array of
// {label, path}.
const sources = ref<InboxSource[]>([])

function parseSources(list: { key?: string; value?: string }[] | undefined): InboxSource[] {
  const json = list?.find(s => s.key === 'inbox.sources')?.value
  if (json && json.trim()) {
    try {
      const parsed = JSON.parse(json)
      if (Array.isArray(parsed)) {
        return parsed
          .filter(e => e && typeof e.path === 'string')
          .map(e => ({
            label: typeof e.label === 'string' ? e.label : '',
            path: e.path,
            // Default true when absent — never move/delete device files unless opted out.
            keepOriginal: e.keepOriginal !== false,
          }))
      }
    } catch { /* malformed — start empty */ }
  }
  return []
}

watch(settings, (list) => {
  sources.value = parseSources(list)
}, { immediate: true })

function addSource() {
  sources.value.push({ label: '', path: '', keepOriginal: true })
}
function removeSource(i: number) {
  sources.value.splice(i, 1)
}

const saveMut = useMutation({
  mutationFn: () => {
    const cleaned = sources.value
      .map(s => ({ label: s.label.trim(), path: s.path.trim(), keepOriginal: s.keepOriginal }))
      .filter(s => s.path !== '')
    return saveSetting('inbox.sources', JSON.stringify(cleaned))
  },
  onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); push.success({ title: tr('settings.inbox.inboxFoldersSaved') }) },
  onError: () => push.error(tr('common.couldNotSave')),
})

const scanning = ref(false)
async function scanNow() {
  scanning.value = true
  try {
    const r = await fetch('/api/inbox/scan-watch-folders', { method: 'POST' })
    const j = await r.json()
    push.success({ title: tr('settings.inbox.scanComplete'), message: tr('settings.inbox.copied', {}, j.copied ?? 0) })
    qc.invalidateQueries({ queryKey: ['inbox'] })
  } catch {
    push.error(tr('settings.inbox.scanFailed'))
  } finally {
    scanning.value = false
  }
}
</script>

<template>
  <div class="w-full space-y-4">
    <div class="text-sm">
      <span class="text-xs font-medium text-muted-fg flex items-center gap-1"><FolderInput :size="11" /> {{ $t('common.inboxFolders') }}</span>
      <p class="text-[10px] text-muted-fg mb-2 mt-0.5">
        <RichText :text="$t('settings.inbox.hint')" />
      </p>
    </div>

    <div class="space-y-2">
      <div v-for="(src, i) in sources" :key="i" class="flex gap-2 items-center">
        <input v-model="src.label" type="text" :placeholder="$t('settings.inbox.labelExampleGarmin')"
          class="w-36 rounded-md border border-border bg-transparent px-3 py-2 text-sm focus:border-primary focus:outline-none" />
        <input v-model="src.path" type="text" placeholder="X:\garmin\activity"
          class="flex-1 rounded-md border border-border bg-transparent px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none" />
        <label class="flex items-center gap-1 text-[10px] text-muted-fg whitespace-nowrap cursor-pointer select-none shrink-0"
          :title="$t('settings.inbox.onCopyLeavingFileOn')">
          <input type="checkbox" v-model="src.keepOriginal" class="accent-primary" /> {{ $t('settings.inbox.keepOnDevice') }}
        </label>
        <button class="btn-icon text-muted-fg hover:text-red-500" :title="$t('settings.inbox.removeFolder')" @click="removeSource(i)">
          <Trash2 :size="14" />
        </button>
      </div>
      <p v-if="sources.length === 0" class="text-[11px] text-muted-fg italic">{{ $t('settings.inbox.noInboxFoldersYet') }}</p>

      <button class="inline-flex items-center gap-1 px-2 py-1.5 border border-border text-xs font-medium rounded hover:bg-muted/40"
        @click="addSource">
        <Plus :size="12" /> {{ $t('settings.inbox.addFolder') }}
      </button>
    </div>

    <div class="flex gap-2 border-t border-border pt-3">
      <button class="inline-flex items-center gap-1 px-3 py-2 bg-primary text-primary-fg text-xs font-medium rounded hover:bg-primary/90 disabled:opacity-50"
        :disabled="saveMut.isPending.value" @click="saveMut.mutate()">
        <Save :size="12" /> {{ $t('common.save') }}
      </button>
      <button class="inline-flex items-center gap-1 px-3 py-2 border border-border text-xs font-medium rounded hover:bg-muted/40 disabled:opacity-50"
        :disabled="scanning" @click="scanNow">
        <RefreshCw :size="12" /> {{ scanning ? $t('settings.inbox.scanning') : $t('settings.inbox.scanNow') }}
      </button>
    </div>
  </div>
</template>
