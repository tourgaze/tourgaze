<script setup lang="ts">
/**
 * Edit a ride's EVENTS (typed: rain, drink break, … pinned on the replay map)
 * and its free-form ATTRIBUTES (arbitrary key/value JSON). Reused by the tour
 * detail "Attributes" tab and the edit panel. Events resolve their display
 * name/icon/colour from the EventType masterdata (Settings → Event types).
 */
import { ref, computed, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import {
  getActivityEvents, setActivityEvents, getActivityAttributes, setActivityAttribute,
  getEventTypes, type RideEvent, type EventType,
} from '@/api/client'
import DynamicIcon from '@/components/DynamicIcon.vue'
import { Trash2, Plus, MapPin, Pencil, Check } from '@lucide/vue'
import { eventTypeName } from '@/lib/builtinNames'
import { tr } from '@/i18n'

const props = defineProps<{ activityId: string }>()
// Emitted when the user clicks an event's location → parent flies the map there.
const emit = defineEmits<{ jump: [lon: number, lat: number] }>()
const qc = useQueryClient()

const { data: serverEvents } = useQuery({
  queryKey: computed(() => ['events', props.activityId]),
  queryFn: () => getActivityEvents(props.activityId),
})
const { data: attrs } = useQuery({
  queryKey: computed(() => ['attributes', props.activityId]),
  queryFn: () => getActivityAttributes(props.activityId),
})
const { data: eventTypes } = useQuery({ queryKey: ['event-types', 'enabled'], queryFn: () => getEventTypes(true) })

const typeByKey = computed(() => {
  const m = new Map<string, EventType>()
  for (const t of eventTypes.value ?? []) if (t.key) m.set(t.key, t)
  return m
})
function typeMeta(key: string): { name: string; icon?: string; color?: string } {
  const t = typeByKey.value.get(key)
  return { name: t ? eventTypeName(t) : key, icon: t?.icon, color: t?.color }
}

// ── Events (local editable copy; persist on each change) ─────────────────────
const events = ref<RideEvent[]>([])
watch(serverEvents, (e) => { events.value = (e ?? []).map(x => ({ ...x })) }, { immediate: true })

async function persistEvents() {
  try {
    await setActivityEvents(props.activityId, events.value)
    await qc.invalidateQueries({ queryKey: ['events', props.activityId] })
    await qc.invalidateQueries({ queryKey: ['activities'] })
  } catch { push.error(tr('attributes.couldNotSaveEvents')) }
}
// Events are added on the ride map (so they get a location); here you edit the
// type/label of existing ones (pencil → edit, check → save) or delete them.
const editingIdx = ref(-1)
function startEdit(i: number) { editingIdx.value = i }
async function saveEdit() { editingIdx.value = -1; await persistEvents() }
function removeEvent(i: number) { events.value.splice(i, 1); editingIdx.value = -1; persistEvents() }

// Type options for a row — include the row's own type even if it's been deleted
// from the masterdata, so a custom/legacy kind isn't silently dropped.
function typeOptions(current: string): EventType[] {
  const list = eventTypes.value ?? []
  if (current && !list.some(t => t.key === current)) {
    return [{ id: current, key: current, name: current, icon: '', color: '', ordinal: -1, enabled: true, builtin: false } as EventType, ...list]
  }
  return list
}

// ── Free-form attributes (everything except the events list) ─────────────────
const attrRows = computed(() => Object.entries(attrs.value ?? {}).filter(([k]) => k !== 'events'))
function isEditable(v: unknown): boolean { return v === null || ['string', 'number', 'boolean'].includes(typeof v) }
function asText(v: unknown): string { return typeof v === 'string' ? v : JSON.stringify(v) }

const newKey = ref('')
const newValue = ref('')
// Same read → pencil → check edit flow as events: edit one key at a time.
const editingKey = ref<string | null>(null)
const editValue = ref('')
function startEditAttr(k: string, v: unknown) { editingKey.value = k; editValue.value = asText(v) }
async function saveEditAttr(k: string) { await setAttr(k, editValue.value); editingKey.value = null }
async function setAttr(key: string, value: unknown) {
  try {
    await setActivityAttribute(props.activityId, key, value)
    await qc.invalidateQueries({ queryKey: ['attributes', props.activityId] })
    await qc.invalidateQueries({ queryKey: ['activities'] })
  } catch { push.error(tr('attributes.couldNotSaveAttribute')) }
}
async function addAttr() {
  const k = newKey.value.trim()
  if (!k || k === 'events') return
  await setAttr(k, newValue.value)
  newKey.value = ''; newValue.value = ''
}
</script>

<template>
  <div class="space-y-4 text-[12px]">
    <!-- Events -->
    <section class="space-y-1.5">
      <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted-fg">{{ $t('common.events') }}</h3>
      <p v-if="!events.length" class="text-[11px] text-muted-fg">{{ $t('attributes.noEventsRainShowersDetected') }}</p>
      <div v-for="(ev, i) in events" :key="i" class="flex items-center gap-1.5">
        <span class="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0 text-white"
          :style="{ background: typeMeta(ev.type ?? '').color || '#64748b' }">
          <DynamicIcon :name="typeMeta(ev.type ?? '').icon" :size="12" />
        </span>

        <!-- Edit mode: type + label, confirm with the check. -->
        <template v-if="editingIdx === i">
          <select v-model="ev.type"
            class="shrink-0 w-32 px-1.5 py-1 rounded border border-border bg-background text-foreground focus:outline-none focus:border-primary">
            <option v-for="t in typeOptions(ev.type ?? '')" :key="t.key" :value="t.key">{{ t.name }}</option>
          </select>
          <input v-model="ev.label" :placeholder="$t('attributes.label')"
            class="flex-1 min-w-0 px-1.5 py-1 rounded border border-border bg-background text-foreground focus:outline-none focus:border-primary" />
          <button class="btn-icon btn-icon-primary shrink-0" :title="$t('attributes.done')" @click="saveEdit"><Check :size="14" /></button>
        </template>

        <!-- Read mode: name + label, click the pin to fly there, pencil to edit. -->
        <template v-else>
          <span class="shrink-0 w-32 truncate">{{ typeMeta(ev.type ?? '').name }}</span>
          <span class="flex-1 min-w-0 truncate text-muted-fg">{{ ev.label }}</span>
          <button v-if="ev.lat != null && ev.lon != null" class="btn-icon shrink-0"
            :title="$t('attributes.goTo', { place: ev.lat?.toFixed(5) + ', ' + ev.lon?.toFixed(5) })"
            @click="emit('jump', ev.lon!, ev.lat!)"><MapPin :size="13" /></button>
          <button class="btn-icon btn-icon-primary shrink-0" :title="$t('common.edit')" @click="startEdit(i)"><Pencil :size="13" /></button>
        </template>

        <button class="btn-icon btn-icon-danger shrink-0" :title="$t('attributes.deleteEvent')" @click="removeEvent(i)"><Trash2 :size="13" /></button>
      </div>
    </section>

    <!-- Free-form custom attributes -->
    <section class="space-y-1.5">
      <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted-fg">{{ $t('attributes.customAttributes') }}</h3>
      <div v-for="[k, v] in attrRows" :key="k" class="flex items-center gap-1.5">
        <code class="shrink-0 w-28 truncate text-[11px] text-muted-fg" :title="k">{{ k }}</code>

        <!-- Edit mode: value field, confirm with the check. -->
        <template v-if="editingKey === k">
          <input v-model="editValue"
            class="flex-1 min-w-0 px-1.5 py-1 rounded border border-border bg-background text-foreground focus:outline-none focus:border-primary" />
          <button class="btn-icon btn-icon-primary shrink-0" :title="$t('attributes.done')" @click="saveEditAttr(k)"><Check :size="14" /></button>
        </template>

        <!-- Read mode: value text, pencil to edit (editable scalars only). -->
        <template v-else>
          <span v-if="isEditable(v)" class="flex-1 min-w-0 truncate">{{ asText(v) }}</span>
          <code v-else class="flex-1 min-w-0 truncate text-[10px] text-muted-fg" :title="asText(v)">{{ asText(v) }}</code>
          <button v-if="isEditable(v)" class="btn-icon btn-icon-primary shrink-0" :title="$t('common.edit')" @click="startEditAttr(k, v)"><Pencil :size="13" /></button>
        </template>

        <button class="btn-icon btn-icon-danger shrink-0" :title="$t('attributes.remove')" @click="setAttr(k, null)"><Trash2 :size="13" /></button>
      </div>
      <form class="flex items-center gap-1.5 pt-1" @submit.prevent="addAttr">
        <input v-model="newKey" :placeholder="$t('attributes.key')" class="w-28 px-1.5 py-1 rounded border border-border bg-background text-foreground focus:outline-none focus:border-primary" />
        <input v-model="newValue" :placeholder="$t('attributes.value')" class="flex-1 min-w-0 px-1.5 py-1 rounded border border-border bg-background text-foreground focus:outline-none focus:border-primary" />
        <button type="submit" :disabled="!newKey.trim()" class="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-border hover:bg-muted/40 disabled:opacity-50"><Plus :size="12" /> {{ $t('common.add') }}</button>
      </form>
    </section>
  </div>
</template>
