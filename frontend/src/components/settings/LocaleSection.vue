<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import { ExternalLink, Globe, Languages, Save } from '@lucide/vue'
import { getSettings, saveSetting } from '@/api/client'
import { chosenLanguage, languageName, setUiLanguage, tr, uiLanguage, uiLanguages } from '@/i18n'
import RichText from '@/components/RichText.vue'

// Language of the interface: kept per browser, applied right away (reloads the page).
const HELP_TRANSLATE_URL = 'https://github.com/tourgaze/tourgaze/blob/main/CONTRIBUTING.md#translations'
const uiChoice = ref(chosenLanguage ?? '')
watch(uiChoice, (code) => setUiLanguage(code || null))

const qc = useQueryClient()
const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings })

// Language of place names. Backend default is 'de' when the setting row doesn't exist (per PredictionService.currentLanguage).
const LANG_KEY = 'app.language'
const language = ref<string>('de')
const dirty = ref(false)

// Timezone (IANA name) lives in `app.timezone`; used to render local times.
// When unset (e.g. an install predating the setup default), pre-fill the
// browser's zone so the field is never blank — "depending where we are".
function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'
  } catch {
    return 'Europe/Berlin'
  }
}
const timezone = ref('')
watch(settings, (list) => {
  if (!list || dirty.value) return
  const s = list.find(s => s.key === LANG_KEY)
  if (s?.value) language.value = s.value
  timezone.value = list.find(s => s.key === 'app.timezone')?.value || detectTimezone()
}, { immediate: true })

const saveTimezoneMut = useMutation({
  mutationFn: () => saveSetting('app.timezone', timezone.value.trim()),
  onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); push.success({ title: tr('settings.language.timezoneSaved') }) },
  onError: () => push.error(tr('settings.language.couldNotSaveTimezone')),
})

const OPTIONS = [
  { code: 'de', label: 'Deutsch',    example: 'Mallorca, Spanien · München, Bayern' },
  { code: 'en', label: 'English',    example: 'Majorca, Spain · Munich, Bavaria' },
  { code: 'it', label: 'Italiano',   example: 'Maiorca, Spagna · Monaco di Baviera' },
  { code: 'fr', label: 'Français',   example: 'Majorque, Espagne · Munich, Bavière' },
  { code: 'es', label: 'Español',    example: 'Mallorca, España · Múnich, Baviera' },
]

const currentExample = computed(() => OPTIONS.find(o => o.code === language.value)?.example ?? '')

const saveMut = useMutation({
  mutationFn: () => saveSetting(LANG_KEY, language.value),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['settings'] })
    dirty.value = false
    push.success({ title: tr('settings.language.placeNamesSaved') })
  },
  onError: () => push.error(tr('common.couldNotSave')),
})

function pick(code: string) {
  language.value = code
  dirty.value = true
}
</script>

<template>
  <div class="w-full space-y-4">
    <div class="border-b border-border pb-4">
      <label class="block text-sm">
        <span class="text-xs font-medium flex items-center gap-1.5">
          <Languages :size="13" class="text-primary shrink-0" /> {{ $t('settings.language.interface') }}
        </span>
        <select v-model="uiChoice" class="mt-1 block w-full rounded border border-border bg-transparent px-2 py-1.5 text-sm">
          <option value="">{{ $t('settings.language.automatic') }}</option>
          <option v-for="code in uiLanguages" :key="code" :value="code" :lang="code">{{ languageName(code) }}</option>
        </select>
      </label>
      <p class="mt-1 text-[10px] text-muted-fg">
        {{ $t('settings.language.interfaceHint', { language: languageName(uiLanguage) }) }}
        <a :href="HELP_TRANSLATE_URL" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 text-primary hover:underline">
          {{ $t('settings.language.helpTranslate') }} <ExternalLink :size="10" />
        </a>
      </p>
    </div>

    <div>
      <h3 class="text-xs font-medium flex items-center gap-1.5">
        <Globe :size="13" class="text-primary shrink-0" /> {{ $t('settings.language.placeNames') }}
      </h3>
      <p class="mt-1 text-[10px] text-muted-fg">{{ $t('settings.language.placeNamesHint') }}</p>
    </div>

    <div class="space-y-2">
      <div v-for="opt in OPTIONS" :key="opt.code"
        class="flex items-center gap-3 p-2.5 rounded border cursor-pointer transition-colors"
        :class="language === opt.code
          ? 'border-primary bg-primary/5'
          : 'border-border hover:bg-muted/30'"
        @click="pick(opt.code)">
        <div class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0"
          :class="language === opt.code ? 'border-primary' : 'border-border'">
          <div v-if="language === opt.code" class="w-2 h-2 rounded-full bg-primary" />
        </div>
        <div class="flex-1">
          <div class="text-sm font-medium">{{ opt.label }}</div>
          <div class="text-[10px] text-muted-fg font-mono">{{ opt.example }}</div>
        </div>
        <code class="text-[10px] text-muted-fg">{{ opt.code }}</code>
      </div>
    </div>

    <div class="flex items-center justify-between border-t border-border pt-3">
      <div class="text-[11px] text-muted-fg">
        {{ $t('settings.language.preview') }} <span class="text-foreground font-mono">{{ currentExample }}</span>
      </div>
      <button
        class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-fg text-xs font-medium rounded hover:bg-primary/90 disabled:opacity-50"
        :disabled="!dirty || saveMut.isPending.value"
        @click="saveMut.mutate()">
        <Save :size="12" /> {{ saveMut.isPending.value ? $t('common.saving') : $t('common.save') }}
      </button>
    </div>

    <label class="block text-sm border-t border-border pt-4">
      <span class="text-xs font-medium text-muted-fg">{{ $t('settings.language.timezone') }}</span>
      <p class="text-[10px] text-muted-fg mb-1 mt-0.5">
        <RichText :text="$t('settings.language.timezoneHint')" />
      </p>
      <div class="flex gap-2">
        <input v-model="timezone" type="text" placeholder="Europe/Berlin"
          class="flex-1 mt-1 rounded-md border border-border bg-transparent px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none" />
        <button class="mt-1 inline-flex items-center gap-1 px-3 py-2 bg-primary text-primary-fg text-xs font-medium rounded hover:bg-primary/90 disabled:opacity-50"
          :disabled="saveTimezoneMut.isPending.value" @click="saveTimezoneMut.mutate()">
          <Save :size="12" /> {{ $t('common.save') }}
        </button>
      </div>
    </label>
  </div>
</template>
