<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { UserPlus, AlertCircle } from '@lucide/vue'
import { createUser, getUsers, saveSetting } from '@/api/client'
import { tr } from '@/i18n'
import RichText from '@/components/RichText.vue'

/** Browser's IANA timezone (e.g. "Europe/Berlin", "America/New_York"), used as a
 *  sensible first-run default. Falls back to Europe/Berlin if unavailable. */
function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'
  } catch {
    return 'Europe/Berlin'
  }
}

const router = useRouter()
const submitting = ref(false)
const errorMsg = ref<string | null>(null)

const username = ref('')
const displayName = ref('')
const dateOfBirth = ref<string>('')      // yyyy-mm-dd
const heightCm = ref<number | null>(null)
const weightKg = ref<number | null>(null)
const gender = ref<string>('')

onMounted(async () => {
  // If a user already exists, the setup is done — skip this screen.
  try {
    const users = await getUsers()
    if (users.length > 0) router.replace('/')
  } catch {
    // ignore — surface real errors on submit
  }
})

async function submit() {
  if (submitting.value) return
  errorMsg.value = null
  submitting.value = true
  try {
    await createUser({
      username: username.value.trim(),
      displayName: displayName.value.trim() || null,
      dateOfBirth: dateOfBirth.value || null,
      heightCm: heightCm.value,
      weightKg: weightKg.value,
      gender: gender.value || null,
    } as any)
    // Seed a sensible default timezone from the browser so local times render
    // right out of the box (changeable in Settings → Language). Non-fatal.
    try { await saveSetting('app.timezone', detectTimezone()) } catch { /* ignore */ }
    router.replace('/')
  } catch (e: any) {
    errorMsg.value = e?.message ?? tr('setup.couldNotCreateProfile')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#f8f9fa] dark:bg-black p-4">
    <form
      class="w-full max-w-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl shadow-sm p-6 space-y-4"
      @submit.prevent="submit"
    >
      <div class="text-center space-y-1">
        <div class="mx-auto w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center">
          <UserPlus :size="22" class="text-emerald-500" />
        </div>
        <h1 class="text-lg font-semibold">{{ $t('setup.setUpProfile') }}</h1>
        <p class="text-xs text-muted-fg">{{ $t('setup.usedForHrZonesAnd') }}</p>
      </div>

      <div v-if="errorMsg" class="flex items-start gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-900/20 border border-red-200 rounded-md px-3 py-2">
        <AlertCircle :size="14" class="mt-0.5 flex-shrink-0" />
        <span>{{ errorMsg }}</span>
      </div>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg">{{ $t('setup.username') }}</span>
        <input v-model="username" type="text" required autofocus
          class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
      </label>

      <label class="block text-sm">
        <span class="text-xs font-medium text-muted-fg">{{ $t('common.displayName') }}</span>
        <input v-model="displayName" type="text"
          class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
      </label>

      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm">
          <span class="text-xs font-medium text-muted-fg">{{ $t('common.dateOfBirth') }}</span>
          <input v-model="dateOfBirth" type="date"
            class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
        </label>
        <label class="block text-sm">
          <span class="text-xs font-medium text-muted-fg">{{ $t('common.gender') }}</span>
          <select v-model="gender"
            class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none">
            <option value="">—</option>
            <option value="male">{{ $t('common.male') }}</option>
            <option value="female">{{ $t('common.female') }}</option>
            <option value="other">{{ $t('common.otherGender') }}</option>
          </select>
        </label>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm">
          <span class="text-xs font-medium text-muted-fg">{{ $t('common.heightCm') }}</span>
          <input v-model.number="heightCm" type="number" min="50" max="250"
            class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
        </label>
        <label class="block text-sm">
          <span class="text-xs font-medium text-muted-fg">{{ $t('common.weightKg') }}</span>
          <input v-model.number="weightKg" type="number" step="0.1" min="20" max="300"
            class="mt-1 block w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
        </label>
      </div>

      <p class="text-[11px] text-muted-fg text-center">
        <RichText :text="$t('setup.maxHrHint')" />
      </p>

      <button type="submit" :disabled="submitting || !username"
        class="w-full inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium px-3 py-2 transition-colors">
        <UserPlus :size="14" />
        {{ submitting ? $t('common.saving') : $t('setup.createProfile') }}
      </button>
    </form>
  </div>
</template>
