<script setup lang="ts">
import { ref } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import { getGear, createGear, updateGear, deleteGear, type Gear } from '@/api/client'
import { Trash2, Bike, Pencil, Check, X } from '@lucide/vue'
import { gearIconSvg } from '@/gearIcons'
import IconPicker from '@/components/IconPicker.vue'
import { gearTypeName } from '@/lib/builtinNames'
import { tr } from '@/i18n'

// Free-form on the backend; these are the common ones we suggest in the form.
const GEAR_TYPES = ['bike', 'shoes', 'wetsuit', 'other'] as const

const qc = useQueryClient()
const { data: gear, isPending } = useQuery({ queryKey: ['gear'], queryFn: () => getGear() })

const newName = ref('')
const newType = ref<string>('bike')
const newDescription = ref('')
const newIcon = ref<string>('')
const newAssisted = ref(false)
const newWeightKg = ref<number | null>(null)

const createMut = useMutation({
  mutationFn: () => createGear({
    name: newName.value.trim(),
    type: newType.value || null,
    description: newDescription.value.trim() || null,
    icon: newIcon.value || null,
    assisted: newAssisted.value,
    weightKg: typeof newWeightKg.value === 'number' && newWeightKg.value > 0 ? newWeightKg.value : null,
  }),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['gear'] })
    push.success({ title: tr('settings.gear.gearAdded') })
    newName.value = ''
    newType.value = 'bike'
    newDescription.value = ''
    newIcon.value = ''
    newAssisted.value = false
    newWeightKg.value = null
  },
  onError: () => push.error(tr('settings.gear.failedToAddGear')),
})

// ── Inline edit ──────────────────────────────────────────────────────────────
const editingId = ref<string | null>(null)
const editName = ref('')
const editType = ref<string>('bike')
const editDescription = ref('')
const editIcon = ref<string>('')
const editAssisted = ref(false)
const editWeightKg = ref<number | null>(null)

function startEdit(g: Gear) {
  editingId.value = g.id!
  editName.value = g.name ?? ''
  editType.value = g.type ?? 'other'
  editDescription.value = g.description ?? ''
  editIcon.value = g.icon ?? ''
  editAssisted.value = g.assisted ?? false
  editWeightKg.value = g.weightKg ?? null
}
function cancelEdit() { editingId.value = null }

const updateMut = useMutation({
  mutationFn: () => {
    const orig = (gear.value ?? []).find(g => g.id === editingId.value)
    return updateGear(editingId.value!, {
      name: editName.value.trim(),
      type: editType.value || null,
      description: editDescription.value.trim() || null,
      icon: editIcon.value || null,
      assisted: editAssisted.value,
      weightKg: typeof editWeightKg.value === 'number' && editWeightKg.value > 0 ? editWeightKg.value : null,
      // Preserve fields the form doesn't expose so the PUT doesn't wipe them.
      userId: orig?.userId ?? null,
      retiredAt: orig?.retiredAt ?? null,
    })
  },
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['gear'] })
    push.success({ title: tr('settings.gear.gearUpdated') })
    editingId.value = null
  },
  onError: () => push.error(tr('settings.gear.failedToUpdateGear')),
})

const deleteMut = useMutation({
  mutationFn: (id: string) => deleteGear(id),
  onSuccess: () => { qc.invalidateQueries({ queryKey: ['gear'] }); push.success({ title: tr('settings.gear.gearDeleted') }) },
  onError: () => push.error(tr('settings.gear.failedToDeleteGear')),
})
</script>

<template>
  <div class="w-full space-y-4">
    <div v-if="isPending" class="animate-pulse flex flex-col gap-2">
      <div v-for="i in 2" :key="i" class="h-10 bg-muted/20 rounded"></div>
    </div>
    <div v-else-if="!gear || gear.length === 0" class="text-sm text-muted-fg p-4 border border-dashed border-border rounded text-center">
      {{ $t('settings.gear.noGearYetAddBike') }}
    </div>
    <div v-else class="space-y-2">
      <div v-for="g in gear" :key="g.id!" class="p-3 bg-muted/10 border border-border rounded text-sm">
        <!-- Display row -->
        <div v-if="editingId !== g.id" class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span v-if="g.icon" class="text-primary shrink-0 inline-flex" v-html="gearIconSvg(g.icon, 16)"></span>
            <Bike v-else :size="15" class="text-muted-fg shrink-0" />
            <div class="min-w-0">
              <div class="font-medium text-foreground truncate">{{ g.name }}</div>
              <div class="text-[11px] text-muted-fg truncate">
                <span v-if="g.type" class="uppercase tracking-wide">{{ gearTypeName(g.type) }}</span>
                <span v-if="g.type && g.description"> · </span>
                <span v-if="g.description">{{ g.description }}</span>
                <span v-if="g.weightKg"> · {{ g.weightKg }} kg</span>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            <button class="btn-icon" :title="$t('common.edit')" @click="startEdit(g)"><Pencil :size="14" /></button>
            <button class="btn-icon btn-icon-danger" :title="$t('common.delete')" @click="deleteMut.mutate(g.id!)"><Trash2 :size="14" /></button>
          </div>
        </div>

        <!-- Edit row -->
        <form v-else class="space-y-2" @submit.prevent="updateMut.mutate()">
          <div class="grid grid-cols-2 gap-2">
            <input v-model="editName" required :placeholder="$t('common.name')"
              class="px-2.5 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:border-primary" />
            <select v-model="editType"
              class="px-2.5 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:border-primary">
              <option v-for="t in GEAR_TYPES" :key="t" :value="t">{{ gearTypeName(t) }}</option>
            </select>
          </div>
          <input v-model="editDescription" :placeholder="$t('settings.gear.descriptionOptional')"
            class="w-full px-2.5 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:border-primary" />
          <div class="flex items-center gap-2">
            <span class="text-[11px] text-muted-fg mr-0.5">{{ $t('common.icon') }}</span>
            <div class="w-48"><IconPicker v-model="editIcon" /></div>
          </div>
          <label class="flex items-center gap-2 text-[12px]">
            <span class="text-muted-fg">{{ $t('settings.gear.weight') }}</span>
            <input v-model.number="editWeightKg" type="number" min="0" step="0.1" placeholder="kg"
              class="w-24 px-2.5 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:border-primary" />
            <span class="text-[10px] text-muted-fg">{{ $t('settings.gear.kgAddedToBodyWeight') }}</span>
          </label>
          <label class="flex items-center gap-1.5 text-[12px] cursor-pointer select-none">
            <input type="checkbox" v-model="editAssisted" class="accent-primary" />
            {{ $t('settings.gear.motorAssisted') }} <span class="text-[10px] text-muted-fg">— {{ $t('settings.gear.motorHint') }}</span>
          </label>
          <div class="flex items-center gap-1.5">
            <button type="submit" :disabled="updateMut.isPending.value || !editName.trim()"
              class="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded bg-primary text-primary-fg hover:bg-primary/90 disabled:opacity-50">
              <Check :size="13" /> {{ $t('common.save') }}
            </button>
            <button type="button" class="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded border border-border text-muted-fg hover:text-foreground"
              @click="cancelEdit">
              <X :size="13" /> {{ $t('common.cancel') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <form @submit.prevent="createMut.mutate()" class="p-4 border border-border bg-background rounded space-y-2">
      <h3 class="font-medium text-sm">{{ $t('common.addGear') }}</h3>
      <div class="grid grid-cols-2 gap-3">
        <input v-model="newName" required :placeholder="$t('settings.gear.exampleCanyonEndurace')"
          class="px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
        <select v-model="newType"
          class="px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary">
          <option v-for="t in GEAR_TYPES" :key="t" :value="t">{{ gearTypeName(t) }}</option>
        </select>
      </div>
      <input v-model="newDescription" :placeholder="$t('settings.gear.descriptionOptional')"
        class="w-full px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-muted-fg mr-0.5">{{ $t('common.icon') }}</span>
        <div class="w-48"><IconPicker v-model="newIcon" /></div>
      </div>
      <label class="flex items-center gap-2 text-[12px]">
        <span class="text-muted-fg">{{ $t('settings.gear.weight') }}</span>
        <input v-model.number="newWeightKg" type="number" min="0" step="0.1" placeholder="kg"
          class="w-24 px-3 py-1.5 text-sm rounded border border-border bg-transparent focus:outline-none focus:border-primary" />
        <span class="text-[10px] text-muted-fg">{{ $t('settings.gear.kgAddedToBodyWeight') }}</span>
      </label>
      <label class="flex items-center gap-1.5 text-[12px] cursor-pointer select-none">
        <input type="checkbox" v-model="newAssisted" class="accent-primary" />
        {{ $t('settings.gear.motorAssisted') }} <span class="text-[10px] text-muted-fg">— {{ $t('settings.gear.motorHint') }}</span>
      </label>
      <button type="submit" :disabled="createMut.isPending.value || !newName.trim()"
        class="px-4 py-1.5 bg-primary text-primary-fg text-sm font-medium rounded hover:bg-primary/90 disabled:opacity-50">
        {{ $t('common.add') }}
      </button>
    </form>
  </div>
</template>
