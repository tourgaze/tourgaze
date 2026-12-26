<script setup lang="ts">
import { fmtDuration, fmtNum } from '@/lib/format'
import { computed, nextTick, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { Splitpanes, Pane } from 'splitpanes'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { push } from 'notivue'
import {
  getActivities, getTags, addTagToActivity, getGear, getEventTypes,
  getFilterPresets, createFilterPreset, updateFilterPreset, deleteFilterPreset,
  searchPlaces,
  type ActivitySummary, type Tag, type ActivityType, type EventType,
} from '@/api/client'
import { type GeoBox } from '@/composables/useTourSearch'
import {
  Bike, PersonStanding, Waves, Footprints, Mountain, Activity as ActivityIcon,
  Filter, ChevronDown, ChevronRight, Ruler, Timer, Tag as TagIcon,
  PanelLeftClose, PanelLeftOpen, X, Pencil, Map as MapIcon, MapPin,
  Bookmark, Save, Trash2, RotateCcw, ImagePlus, Gauge,
  ChevronsUpDown, ChevronsDownUp, MoreVertical, ListTree,
} from '@lucide/vue'
import { weatherIcon, weatherColor } from '@/composables/weatherIcon'
import { TOURS_LAYOUT_SLOT, VIEWER_LAYOUT_SLOT, autoLayoutRef, registerLayoutSaver, LayoutSlot } from '@/composables/useLayoutState'
import { useTourSearch } from '@/composables/useTourSearch'
import ActivityViewer from '@/components/ActivityViewer.vue'
import EditTourPanel from '@/components/EditTourPanel.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import TagTree from '@/components/TagTree.vue'
import TagTreeSelect from '@/components/TagTreeSelect.vue'
import ToursSearchBar from '@/components/ToursSearchBar.vue'

const qc = useQueryClient()

const route = useRoute()
const router = useRouter()
const { data: activities } = useQuery({ queryKey: ['activities'], queryFn: getActivities })
const { data: tags } = useQuery({ queryKey: ['tags'], queryFn: getTags })
const { data: gearList } = useQuery({ queryKey: ['gear'], queryFn: () => getGear() })
const { data: eventTypesList } = useQuery({ queryKey: ['event-types'], queryFn: () => getEventTypes() })

// ── Selection (URL-driven, deep-linkable) ───────────────────────────────────
const selectedId = computed<string | null>(() => {
  const q = route.query.id
  return typeof q === 'string' && q.length > 0 ? q : null
})
function openActivity(id: string | undefined | null) {
  if (!id) return
  rightMode.value = 'view'
  router.replace({ path: '/tours', query: { id } })
}
const selectedName = computed(() =>
  (activities.value ?? []).find(a => a.id === selectedId.value)?.name ?? '')

// ── Drag-drop: tag from the tag tree onto an activity row ───────────────────
const dropHoverId = ref<string | null>(null)
function onActivityDragOver(e: DragEvent, activityId: string) {
  if (!e.dataTransfer?.types.includes('text/tourgaze-tag')) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  dropHoverId.value = activityId
}
function onActivityDragLeave(activityId: string) {
  if (dropHoverId.value === activityId) dropHoverId.value = null
}
async function onActivityDrop(e: DragEvent, activity: ActivitySummary) {
  e.preventDefault()
  dropHoverId.value = null
  const tagId = e.dataTransfer?.getData('text/tourgaze-tag')
  if (!tagId || !activity.id) return
  try {
    await addTagToActivity(activity.id, tagId, activity.tagIds ?? [])
    qc.invalidateQueries({ queryKey: ['activities'] })
    const tag = (tags.value ?? []).find(t => t.id === tagId)
    push.success({
      title: tr('tours.tagApplied'),
      message: `${tag?.name ?? tr('tours.tag')} → ${activity.name ?? 'tour'}`,
    })
  } catch {
    push.error(tr('tours.couldNotApplyTag'))
  }
}

// View | Edit toggle for the right pane.
const rightMode = ref<'view' | 'edit'>('view')
// "Tours" overlay — when on, pin every OTHER tour whose start falls in the
// current map view, so you can spot & jump to nearby rides. Default off.
const showNearbyTours = ref(false)
// Viewer map-overlay toggles, hosted here next to "Tours" so all three live in
// one place. Persisted in the shared viewer layout slot under the same keys the
// viewer used before, so a prior on/off choice carries over.
const showPhotos = autoLayoutRef<boolean>(VIEWER_LAYOUT_SLOT, 'showPhotos', true)
const showHighlights = autoLayoutRef<boolean>(VIEWER_LAYOUT_SLOT, 'showHighlights', true)
function startEdit() { if (selectedId.value) rightMode.value = 'edit' }
function endEdit() { rightMode.value = 'view' }

// EditTourPanel deleted the open tour → drop the ?id selection & return to map.
function onTourDeleted() {
  rightMode.value = 'view'
  router.replace({ path: '/tours' })
}

// ── Keyboard navigation ────────────────────────────────────────────────────
// Build a flat ordered list of selectable activities matching what the tree
// renders (filtered + grouped order). Up/Down move selection, Enter opens
// edit mode, Left/Right collapse/expand the current group.
const flatActivities = computed<ActivitySummary[]>(() => {
  const out: ActivitySummary[] = []
  const walk = (groups: GroupNode[]) => {
    for (const g of groups) {
      if (!expanded.value.has(g.key)) continue
      if (g.children?.length) walk(g.children)
      else out.push(...g.activities)
    }
  }
  walk(grouped.value)
  return out
})

function onKeydown(e: KeyboardEvent) {
  // Don't hijack typing in inputs / selects.
  const target = e.target as HTMLElement | null
  if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return

  const list = flatActivities.value
  if (!list.length) return
  const curIdx = list.findIndex(a => a.id === selectedId.value)

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    const next = list[Math.min(list.length - 1, curIdx < 0 ? 0 : curIdx + 1)]
    openActivity(next?.id)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    const next = list[Math.max(0, curIdx <= 0 ? 0 : curIdx - 1)]
    openActivity(next?.id)
  } else if (e.key === 'Enter' && selectedId.value) {
    // A focused button/link owns its own Enter (tree rows, toolbar actions) —
    // stealing it here would activate "edit" instead of the focused control.
    if (target?.closest('button, a, [role="button"]')) return
    e.preventDefault()
    startEdit()
  } else if (e.key === 'Escape' && rightMode.value === 'edit') {
    e.preventDefault()
    endEdit()
  }
}

import { onMounted, onUnmounted } from 'vue'
import { gearTypeName, sportName } from '@/lib/builtinNames'
import { formatLocale, tr } from '@/i18n'
import { formatDate, monthNames as namesOfMonths } from '@/i18n/dates'
import RichText from '@/components/RichText.vue'
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// ── Persisted layout state ──────────────────────────────────────────────────
// auto-persist: the separator position / collapse survive without needing the
// explicit Save-layout click (Save still snapshots them too).
const leftCollapsed = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'leftCollapsed', false)
const leftSize = autoLayoutRef<number>(TOURS_LAYOUT_SLOT, 'leftSize', 28)
// The left pane is two foldable areas: Filter & grouping (top) and Results
// (bottom). Each remembers its open/closed state.
const filterOpen = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'filterOpen', true)
const resultsOpen = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'resultsOpen', true)
const tagDockOpen = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'tagDockOpen', false)
const gearDockOpen = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'gearDockOpen', false)

// ── Grouping (also persistable) ─────────────────────────────────────────────
// Filtering itself is the faceted search bar — see `search` below.
type GroupBy = 'year-month' | 'sport' | 'year' | 'tag-then-year' | 'tag-children'
const groupBy = autoLayoutRef<GroupBy>(TOURS_LAYOUT_SLOT, 'groupBy', 'year-month')
let didAutoExpand = false // reset when grouping mode changes so the new tree opens its first bucket
// Ad-hoc: when groupBy = 'tag-children', this is the parent tag whose
// children buckets activities (e.g. "Pass" → Gambenpass, Stelvio, ...).
const groupTagId = autoLayoutRef<string>(TOURS_LAYOUT_SLOT, 'groupTagId', '')

const groupPills: { value: GroupBy; label: string }[] = [
  { value: 'year-month',    label: tr('tours.yearMonth') },
  { value: 'year',          label: tr('tours.year') },
  { value: 'sport',         label: tr('common.sport') },
  { value: 'tag-then-year', label: tr('tours.tagYear') },
]
function selectPillMode(v: GroupBy) {
  groupBy.value = v
  groupTagId.value = ''
}

// Drag-drop: drop a tag from the tag tree onto the group-by zone to
// pivot the tree to that tag's children (ad-hoc dynamic grouping).
const groupDropHover = ref(false)
function onGroupDragOver(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('text/tourgaze-tag')) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  groupDropHover.value = true
}
function onGroupDragLeave() { groupDropHover.value = false }
function onGroupDrop(e: DragEvent) {
  e.preventDefault()
  groupDropHover.value = false
  const tagId = e.dataTransfer?.getData('text/tourgaze-tag')
  if (!tagId) return
  groupTagId.value = tagId
  groupBy.value = 'tag-children'
  didAutoExpand = false // re-trigger first-bucket open on the new tree
}
function clearGroupTag() {
  groupTagId.value = ''
  groupBy.value = 'year-month'
}
// Textbox/tree picker for the same ad-hoc grouping (keyboard/click alternative
// to dragging a tag onto the drop zone).
function setGroupTag(id: string) {
  if (!id) { clearGroupTag(); return }
  groupTagId.value = id
  groupBy.value = 'tag-children'
  didAutoExpand = false // re-trigger first-bucket open on the new tree
}

// ── Splitpane size tracking ─────────────────────────────────────────────────
// Splitpanes' @resize fires while the user drags; we record the latest expanded
// size so it persists (autoLayoutRef) and the unfold action can restore it.
// splitpanes v4 emits an OBJECT { panes: [...] }, older builds emit the array
// directly — accept either so the size is actually captured.
type ResizePayload = { panes?: Array<{ size: number }> }
function panesOf(e: ResizePayload | Array<{ size: number }>): Array<{ size: number }> {
  return Array.isArray(e) ? e : (e?.panes ?? [])
}
function onSplitResize(e: ResizePayload | Array<{ size: number }>) {
  // panes[0] is the left tree pane.
  const panes = panesOf(e)
  if (!leftCollapsed.value && panes[0]?.size != null) {
    leftSize.value = panes[0].size
  }
}

function toggleLeftPane() {
  leftCollapsed.value = !leftCollapsed.value
}

function saveLayout() {
  TOURS_LAYOUT_SLOT.save({
    leftCollapsed: leftCollapsed.value,
    leftSize: leftSize.value,
    groupBy: groupBy.value,
    groupTagId: groupTagId.value,
    tagDockOpen: tagDockOpen.value,
    gearDockOpen: gearDockOpen.value,
    query: search.serialize(),
  })
  push.success({ title: tr('tours.toursLayoutSaved'), message: tr('tours.paneSizeSearchAndGrouping') })
}

// Promote saveLayout to the global header. Cleared automatically on unmount.
let unregisterSaver: (() => void) | null = null
onMounted(() => { unregisterSaver = registerLayoutSaver(tr('common.tours'), saveLayout) })
onUnmounted(() => { unregisterSaver?.(); unregisterSaver = null })

// ── Derived data ────────────────────────────────────────────────────────────
const tagsList = computed<Tag[]>(() => (tags.value ?? []) as Tag[])
const tagsById = computed(() => new Map(tagsList.value.map(t => [t.id!, t])))

// ── Faceted search (JIRA/Lucene-style) ──────────────────────────────────────
// `near:<place>` boxes, resolved lazily by forward-geocoding each place once.
const geoBoxes = ref<Map<string, GeoBox | null>>(new Map())
const eventTypesRef = computed<EventType[]>(() => (eventTypesList.value ?? []) as EventType[])
const search = useTourSearch({ activities, tags: tagsList, eventTypes: eventTypesRef, geoBoxes })

// Geocode any new `near:` place → its bounding box (the place's real extent;
// fall back to a ~22 km box around the point for coordinate-only hits). Cached
// per place so a chip toggle doesn't re-hit Nominatim.
watch(() => search.nearTerms.value, async (terms) => {
  for (const place of terms) {
    if (geoBoxes.value.has(place)) continue
    geoBoxes.value.set(place, null)   // mark in-flight (fail-open until resolved)
    try {
      const hit = (await searchPlaces(place))[0]
      let box: GeoBox | null = null
      if (hit?.south != null && hit.north != null && hit.west != null && hit.east != null) {
        box = { south: hit.south, north: hit.north, west: hit.west, east: hit.east }
      } else if (hit?.lat != null && hit.lon != null) {
        const R = 0.2
        box = { south: hit.lat - R, north: hit.lat + R, west: hit.lon - R, east: hit.lon + R }
      }
      // Replace the map (new ref identity) so the matches() computed recomputes.
      geoBoxes.value = new Map(geoBoxes.value).set(place, box)
    } catch {
      geoBoxes.value = new Map(geoBoxes.value).set(place, null)
    }
  }
}, { immediate: true })
// Seed the bar from the persisted layout query (load() runs once on mount).
search.load(TOURS_LAYOUT_SLOT.load()?.query ?? '')
// Auto-persist the filter so it survives a reload (no need to hit "Save layout").
// Debounced — no reason to hit localStorage on every keystroke of free text.
watchDebounced(() => search.serialize(), (q) => {
  // merge-save just the query field (cast to the loose slot type, like autoLayoutRef)
  ;(TOURS_LAYOUT_SLOT as LayoutSlot<Record<string, unknown>>).save({ ...(TOURS_LAYOUT_SLOT.load() ?? {}), query: q })
}, { debounce: 400 })

// Double-click / Enter on a tag in the tree → add it as a WHERE condition.
// Matching is transitive (a parent tag matches all its descendants), handled
// in useTourSearch's tag evaluation.
function onTagActivate(tag: Tag) {
  search.addTagFilter(tag.name ?? '')
}

// ── Keyboard: jump from the search bar into the results, then ↑/↓ through them ─
const resultsEl = ref<HTMLElement | null>(null)
function resultButtons(): HTMLElement[] {
  return Array.from(resultsEl.value?.querySelectorAll<HTMLElement>('button') ?? [])
}
function focusFirstResult() {
  resultButtons()[0]?.focus()
}
function findGroup(key: string): GroupNode | null {
  const walk = (ns: GroupNode[]): GroupNode | null => {
    for (const n of ns) {
      if (n.key === key) return n
      if (n.children) { const f = walk(n.children); if (f) return f }
    }
    return null
  }
  return walk(grouped.value)
}

function onResultsKeydown(e: KeyboardEvent) {
  // →/← on a focused group row expand / collapse its whole subtree.
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const key = (document.activeElement as HTMLElement)?.getAttribute?.('data-group-key')
    if (!key) return
    e.preventDefault()
    const node = findGroup(key)
    if (e.key === 'ArrowRight') { if (node) expandSubtree(node); else toggle(key) }
    else if (node) collapseSubtree(node)
    else if (expanded.value.has(key)) toggle(key)
    return
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const btns = resultButtons()
  if (!btns.length) return
  e.preventDefault()
  const i = btns.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'ArrowDown'
    ? Math.min(btns.length - 1, (i < 0 ? -1 : i) + 1)
    : Math.max(0, (i < 0 ? 0 : i) - 1)
  btns[next]?.focus()
}

// Gear dock: picking a gear adds a `gear:<name>` filter to the search.
// It NEVER writes to ride metadata — it only narrows what's shown.
function onGearPick(name: string) {
  if (name) search.addGearFilter(name)
}

const filtered = computed<ActivitySummary[]>(() => {
  const pred = search.matches.value
  return (activities.value ?? []).filter(pred)
})

// ── Saved presets (named, server-persisted "perspectives") ───────────────────
const { data: presets } = useQuery({ queryKey: ['filter-presets'], queryFn: getFilterPresets })
const selectedPresetId = ref('')

function applyPreset(id: string) {
  selectedPresetId.value = id
  if (!id) return
  const p = (presets.value ?? []).find(x => x.id === id)
  if (!p) return
  search.load(p.query ?? '')
  if (p.groupBy) {
    groupBy.value = p.groupBy as GroupBy
    // Restore the ad-hoc parent tag for tag-children grouping; clear it for
    // every other mode so a stale parent can't leak across presets.
    groupTagId.value = p.groupBy === 'tag-children' ? (p.groupTagId ?? '') : ''
  }
  didAutoExpand = false
}

// Preset save/delete run through the house ConfirmDialog instead of the
// blocking, unstyled window.prompt/confirm (which also froze the replay rAF
// loop while open).
const savePresetOpen = ref(false)
const deletePresetOpen = ref(false)
function savePreset() { savePresetOpen.value = true }
async function savePresetAs(name: string) {
  savePresetOpen.value = false
  if (!name) return
  const existing = (presets.value ?? []).find(x => x.id === selectedPresetId.value)
  const body = {
    name,
    query: search.serialize(),
    groupBy: groupBy.value,
    // Only meaningful for tag-children; omitted (→ null server-side) otherwise.
    groupTagId: groupBy.value === 'tag-children' ? groupTagId.value : undefined,
  }
  try {
    // Overwrite when the typed name matches the loaded preset; else create new.
    const overwrite = existing && existing.name === name ? existing : null
    const saved = overwrite
      ? await updateFilterPreset(overwrite.id!, body)
      : await createFilterPreset(body)
    await qc.invalidateQueries({ queryKey: ['filter-presets'] })
    selectedPresetId.value = saved.id ?? ''
    push.success({ title: overwrite ? tr('tours.presetUpdated') : tr('tours.presetSaved'), message: name })
  } catch {
    push.error(tr('tours.couldNotSavePreset'))
  }
}

const selectedPreset = computed(() => (presets.value ?? []).find(x => x.id === selectedPresetId.value) ?? null)
function removePreset() { if (selectedPreset.value) deletePresetOpen.value = true }
async function removePresetConfirmed() {
  deletePresetOpen.value = false
  const p = selectedPreset.value
  if (!p) return
  try {
    await deleteFilterPreset(p.id!)
    await qc.invalidateQueries({ queryKey: ['filter-presets'] })
    selectedPresetId.value = ''
    push.success({ title: tr('tours.presetDeleted'), message: p.name ?? '' })
  } catch {
    push.error(tr('tours.couldNotDeletePreset'))
  }
}

// ── Grouped tree ────────────────────────────────────────────────────────────
type GroupNode = { key: string; label: string; activities: ActivitySummary[]; children?: GroupNode[]; count: number; km?: number }
const monthNames = namesOfMonths('short')

const groupedRaw = computed<GroupNode[]>(() => {
  const list = filtered.value

  if (groupBy.value === 'year-month') {
    const byYear = new Map<string, Map<string, ActivitySummary[]>>()
    for (const a of list) {
      const t = a.startTime ? new Date(a.startTime) : null
      const y = t ? String(t.getFullYear()) : tr('tours.noDate')
      const m = t ? String(t.getMonth()) : '—'
      if (!byYear.has(y)) byYear.set(y, new Map())
      const inner = byYear.get(y)!
      if (!inner.has(m)) inner.set(m, [])
      inner.get(m)!.push(a)
    }
    return Array.from(byYear.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([year, inner]) => {
        const children = Array.from(inner.entries())
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([mIdx, acts]) => ({
            key: `${year}-${mIdx}`,
            label: mIdx === '—' ? tr('tours.unknownMonth') : monthNames[Number(mIdx)],
            activities: acts.sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? '')),
            count: acts.length,
          }))
        return { key: year, label: year, activities: [], children, count: children.reduce((s, c) => s + c.count, 0) }
      })
  }

  if (groupBy.value === 'year') {
    const byYear = new Map<string, ActivitySummary[]>()
    for (const a of list) {
      const y = a.startTime ? String(new Date(a.startTime).getFullYear()) : tr('tours.noDate')
      if (!byYear.has(y)) byYear.set(y, [])
      byYear.get(y)!.push(a)
    }
    return Array.from(byYear.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([y, acts]) => ({ key: y, label: y, activities: acts, count: acts.length }))
  }

  if (groupBy.value === 'sport') {
    const bySport = new Map<string, ActivitySummary[]>()
    for (const a of list) {
      const s = a.activityType ?? ''
      if (!bySport.has(s)) bySport.set(s, [])
      bySport.get(s)!.push(a)
    }
    return Array.from(bySport.entries())
      .map(([s, acts]) => ({ key: s || 'other', label: s ? sportName({ key: s }) : tr('tours.otherSport'), activities: acts, count: acts.length }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }

  if (groupBy.value === 'tag-children') {
    // Ad-hoc dynamic grouping: drop a parent tag (e.g. "Pass") and we bucket
    // activities by which of its children they carry (Gambenpass, Stelvio, ...).
    const parent = tagsById.value.get(groupTagId.value)
    if (!parent) {
      return [{ key: '__nogroup__', label: tr('tours.dropTagOntoGroupBy'), activities: list, count: list.length }]
    }
    const childTags = tagsList.value.filter(t => t.parentId === parent.id)
    const byChild = new Map<string, ActivitySummary[]>()
    for (const c of childTags) byChild.set(c.id!, [])
    const other: ActivitySummary[] = []
    for (const a of list) {
      const ids = new Set(a.tagIds ?? [])
      const matched = childTags.filter(c => ids.has(c.id!))
      if (matched.length === 0) {
        // Activity has the parent tag but no child — or no relation at all.
        if (ids.has(parent.id!)) other.push(a)
      } else {
        for (const c of matched) byChild.get(c.id!)!.push(a)
      }
    }
    const children = childTags
      .map(c => ({
        key: `tc-${c.id}`,
        label: c.name ?? tr('tours.unnamedTag'),
        activities: byChild.get(c.id!)!.sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? '')),
        count: byChild.get(c.id!)!.length,
      }))
      .filter(g => g.count > 0)
      .sort((a, b) => a.label.localeCompare(b.label))
    if (other.length) {
      children.push({
        key: `tc-${parent.id}-other`,
        label: tr('tours.noSubTag'),
        activities: other.sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? '')),
        count: other.length,
      })
    }
    return [{
      key: `tc-${parent.id}-root`,
      label: parent.name ?? '(tag)',
      activities: [],
      children,
      count: children.reduce((s, c) => s + c.count, 0),
    }]
  }

  // tag-then-year
  const buckets = new Map<string, Map<string, ActivitySummary[]>>()
  for (const a of list) {
    const ids = (a.tagIds ?? [])
    const tagKeys = ids.length ? ids : ['__untagged__']
    const y = a.startTime ? String(new Date(a.startTime).getFullYear()) : tr('tours.noDate')
    for (const tid of tagKeys) {
      if (!buckets.has(tid)) buckets.set(tid, new Map())
      const inner = buckets.get(tid)!
      if (!inner.has(y)) inner.set(y, [])
      inner.get(y)!.push(a)
    }
  }
  return Array.from(buckets.entries())
    .map(([tid, years]) => {
      const label = tid === '__untagged__' ? tr('tours.untagged') : (tagsById.value.get(tid)?.name ?? tr('tours.unknown'))
      const children = Array.from(years.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([y, acts]) => ({ key: `${tid}-${y}`, label: y, activities: acts, count: acts.length }))
      return { key: tid, label, activities: [], children, count: children.reduce((s, c) => s + c.count, 0) }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
})

// Annotate every node with the summed distance of its rides (own + descendants)
// so each group header can show e.g. "2026 · 100 km".
function sumKm(n: GroupNode): number {
  const own = n.activities.reduce((s, a) => s + (a.distanceKm ?? 0), 0)
  const kids = (n.children ?? []).reduce((s, c) => s + sumKm(c), 0)
  return own + kids
}
function annotateKm(nodes: GroupNode[]): GroupNode[] {
  return nodes.map(n => ({
    ...n,
    km: sumKm(n),
    children: n.children ? annotateKm(n.children) : undefined,
  }))
}
const grouped = computed<GroupNode[]>(() => annotateKm(groupedRaw.value))

function fmtGroupKm(km: number | null | undefined) {
  if (!km) return ''
  return `${Math.round(km)} km`
}

// Grand total for the summary row under the last group. Summed over the distinct
// FILTERED rides (not over groups) so tag grouping — where one ride can sit in
// several buckets — doesn't double-count.
const totalKm = computed(() => filtered.value.reduce((s, a) => s + (a.distanceKm ?? 0), 0))
const totalKmLabel = computed(() => (totalKm.value ? `${Math.round(totalKm.value).toLocaleString(formatLocale)} km` : ''))

// ── Expand state (session only — not persisted) ─────────────────────────────
const expanded = ref(new Set<string>())
function toggle(key: string) {
  if (expanded.value.has(key)) expanded.value.delete(key)
  else expanded.value.add(key)
  expanded.value = new Set(expanded.value)
}

// A node's key + all descendant group keys (the tree is group → children).
function subtreeKeys(n: GroupNode): string[] {
  const out = [n.key]
  if (n.children) for (const c of n.children) out.push(...subtreeKeys(c))
  return out
}
const allGroupKeys = computed(() => grouped.value.flatMap(subtreeKeys))
function expandSubtree(n: GroupNode) {
  const s = new Set(expanded.value); subtreeKeys(n).forEach(k => s.add(k)); expanded.value = s
}
function collapseSubtree(n: GroupNode) {
  const s = new Set(expanded.value); subtreeKeys(n).forEach(k => s.delete(k)); expanded.value = s
}
// Subtree expand state (drives the kebab — disable the no-op action).
function isSubtreeFullyExpanded(n: GroupNode): boolean {
  return subtreeKeys(n).every(k => expanded.value.has(k))
}
function isSubtreeAnyExpanded(n: GroupNode): boolean {
  return subtreeKeys(n).some(k => expanded.value.has(k))
}

// Whole-tree control — one button cycling three actions. "fold" also sets the
// per-group-click depth to one level; "expand all" sets it to recursive (so
// clicking a group after Expand-all keeps drilling to the rides). Persisted.
const recursiveExpand = autoLayoutRef<boolean>(TOURS_LAYOUT_SLOT, 'recursiveExpand', false)
function onGroupToggle(n: GroupNode) {
  if (!recursiveExpand.value) { toggle(n.key); return }
  if (expanded.value.has(n.key)) collapseSubtree(n)
  else expandSubtree(n)
}

// The cycling control's NEXT action (what a click does); advances each click.
const treeAction = ref<'expand' | 'collapse' | 'fold'>('expand')
const treeActionMeta = computed(() => ({
  expand: { icon: ChevronsUpDown, label: tr('tours.expandAll') },
  collapse: { icon: ChevronsDownUp, label: tr('tours.collapseAll') },
  fold: { icon: ListTree, label: tr('tours.fold') },
}[treeAction.value]))
function cycleTree() {
  if (treeAction.value === 'expand') {
    expanded.value = new Set(allGroupKeys.value)   // open the whole tree
    recursiveExpand.value = true                    // group-clicks now drill deep
    treeAction.value = 'collapse'
  } else if (treeAction.value === 'collapse') {
    expanded.value = new Set()                       // close everything
    treeAction.value = 'fold'
  } else {
    // Fold: show top groups only + one-level group-clicks.
    expanded.value = new Set(grouped.value.map(g => g.key))
    recursiveExpand.value = false
    treeAction.value = 'expand'
  }
}
// Per-group kebab ("⋮") menu — which group's menu is open (null = none).
const groupMenuKey = ref<string | null>(null)

// ── Sport facets (icon chips that filter by sport) ──────────────────────────
const activeSportKeys = computed(() =>
  new Set(search.activeFilters.value.filter(f => f.field === 'sport').map(f => f.value.toLowerCase())))
const sportFacets = computed(() => {
  const counts = new Map<string, number>()
  for (const a of activities.value ?? []) {
    const k = (a.activityType ?? '').toLowerCase()
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([key, count]) => ({ key, count }))
})
function toggleSport(key: string) {
  const i = search.activeFilters.value.findIndex(f => f.field === 'sport' && f.value.toLowerCase() === key.toLowerCase())
  if (i >= 0) search.removeFilter(i)
  else search.addSportFilter(key)
}

watch(grouped, (g) => {
  if (didAutoExpand || !g.length) return
  didAutoExpand = true
  const next = new Set(expanded.value)
  next.add(g[0].key)
  if (g[0].children?.[0]) next.add(g[0].children[0].key)
  expanded.value = next
}, { immediate: true })

// The very first activity in the rendered tree (first open bucket's first ride).
const firstResultActivity = computed<ActivitySummary | null>(() => {
  const g = grouped.value
  if (!g.length) return null
  const top = g[0]
  if (top.children?.length) {
    const sub = top.children.find(c => c.activities.length) ?? top.children[0]
    return sub?.activities?.[0] ?? null
  }
  return top.activities?.[0] ?? null
})

// Auto-select filtering: whenever the faceted query changes, open the top result
// bucket and preview the first match. Driven off the serialized query so it
// fires on facet/text changes but not on unrelated re-renders. Debounced: while
// the user is still typing, switching the open ride on every keystroke kicks
// off a full track load + map fly-to per character — jank for nothing. Uses
// router.replace (no history spam) and never steals focus from the search box.
watchDebounced(() => search.serialize(), () => {
  nextTick(() => {
    const g = grouped.value
    if (g.length) {
      const next = new Set(expanded.value)
      next.add(g[0].key)
      if (g[0].children?.[0]) next.add(g[0].children[0].key)
      expanded.value = next
    }
    const first = firstResultActivity.value
    if (first?.id && first.id !== selectedId.value) openActivity(first.id)
  })
}, { debounce: 300 })

function sportIcon(t: ActivityType | null | undefined) {
  switch (t) {
    case 'cycling': return Bike
    case 'running': return PersonStanding
    case 'swimming': return Waves
    case 'walking': return Footprints
    case 'hiking': return Mountain
    default: return ActivityIcon
  }
}
function fmtDate(iso: string | null | undefined) {
  if (!iso) return ''
  return formatDate(iso, { day: '2-digit', month: 'short' })
}
function fmtDist(km: number | null | undefined) {
  if (km == null) return ''
  return km >= 1 ? `${fmtNum(km, 1)} km` : `${Math.round(km * 1000)} m`
}

// Computed Pane size so we can collapse/expand without unmounting the splitpane.
const effectiveLeftSize = computed(() => leftCollapsed.value ? 2.4 : leftSize.value)
</script>

<template>
  <Splitpanes class="h-full w-full" @resize="onSplitResize">

    <!-- ── LEFT pane — collapses to a thin handle strip ──────────────────── -->
    <Pane :size="effectiveLeftSize" :min-size="2.4" :max-size="60"
      class="flex flex-col bg-background border-r border-border overflow-hidden">

      <!-- Collapsed: a full-height vertical tab (icon + vertical label) so the
           strip reads as a deliberate fold control, not an empty dead column. -->
      <button v-if="leftCollapsed"
        class="h-full w-full flex flex-col items-center justify-center gap-3 bg-muted/10 hover:bg-muted/30 text-muted-fg hover:text-foreground transition-colors"
        :title="$t('tours.showFiltersTree')"
        @click="toggleLeftPane">
        <PanelLeftOpen :size="16" class="shrink-0" />
        <span class="text-[10px] font-semibold uppercase tracking-wide [writing-mode:vertical-rl] select-none">{{ $t('common.tours') }}</span>
      </button>

      <template v-else>
        <!-- Action bar: collapse + save layout -->
        <div class="flex items-center gap-1 px-2 py-1.5 border-b border-border">
          <button class="btn-icon" :title="$t('tours.hideFiltersTree')" @click="toggleLeftPane"><PanelLeftClose :size="14" /></button>
          <span class="text-[10px] text-muted-fg font-semibold uppercase tracking-wide ml-1">{{ $t('common.tours') }}</span>
        </div>

        <!-- ── Foldable area 1 — Filter & grouping (incl. tags) ────────────── -->
        <button class="w-full flex items-center gap-1 px-2 py-1.5 border-b border-border hover:bg-muted/30 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-fg"
          @click="filterOpen = !filterOpen">
          <component :is="filterOpen ? ChevronDown : ChevronRight" :size="11" />
          <Filter :size="11" /><span>{{ $t('tours.filterGrouping') }}</span>
        </button>

        <!-- Filter strip -->
        <div v-if="filterOpen" class="flex flex-col gap-1.5 p-2 border-b border-border bg-muted/10 text-[11px]">
          <!-- Saved presets ("perspectives", server-persisted) — kept at the top
               so a saved search (e.g. gear:hibike) is the first thing you reach. -->
          <div class="flex items-center gap-1">
            <Bookmark :size="11" class="text-muted-fg shrink-0" />
            <select
              :value="selectedPresetId"
              class="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-border bg-transparent text-[11px]"
              :title="$t('tours.applySavedSearch')"
              @change="applyPreset(($event.target as HTMLSelectElement).value)"
            >
              <option value="">{{ $t('tours.savedSearches') }}</option>
              <option v-for="p in (presets ?? [])" :key="p.id!" :value="p.id">{{ p.name }}</option>
            </select>
            <button class="btn-icon disabled:opacity-30" :title="$t('tours.restoreReApplySelectedSaved')"
              :disabled="!selectedPresetId" @click="applyPreset(selectedPresetId)">
              <RotateCcw :size="13" />
            </button>
            <button class="btn-icon" :title="$t('tours.saveCurrentSearchAsPreset')" @click="savePreset">
              <Save :size="13" />
            </button>
            <button class="btn-icon disabled:opacity-30" :title="$t('tours.deleteSelectedPreset')"
              :disabled="!selectedPresetId" @click="removePreset">
              <Trash2 :size="13" />
            </button>
          </div>

          <!-- Faceted search — JIRA/Lucene-style key:value tokens + free text -->
          <ToursSearchBar :search="search" @focus-results="focusFirstResult" />

          <div class="mt-0.5 flex flex-col gap-1">
            <div class="flex items-center gap-1 flex-wrap">
              <span class="text-[10px] text-muted-fg mr-0.5">{{ $t('tours.groupBy') }}</span>
              <button v-for="g in groupPills" :key="g.value" type="button"
                class="px-1.5 py-[1px] rounded text-[10px] border transition-colors"
                :class="groupBy === g.value
                  ? 'bg-primary/15 text-primary border-primary/40'
                  : 'border-border text-muted-fg hover:bg-muted/40 hover:text-foreground'"
                @click="selectPillMode(g.value)">
                {{ g.label }}
              </button>
            </div>
            <!-- Pick a parent tag by keyboard/click (alternative to dragging) -->
            <TagTreeSelect
              :model-value="groupBy === 'tag-children' ? groupTagId : ''"
              :placeholder="$t('tours.groupByTagChildren')"
              @update:model-value="setGroupTag"
            />
            <!-- Tag drop zone — drag a parent tag from the dock to group by its children -->
            <div
              data-testid="group-drop-zone"
              class="flex items-center gap-1 px-1.5 py-1 rounded border border-dashed text-[10px] transition-colors"
              :class="groupDropHover
                ? 'border-primary bg-primary/10 text-primary'
                : groupBy === 'tag-children' && groupTagId
                  ? 'border-primary/50 bg-primary/5'
                  : 'border-border text-muted-fg'"
              @dragover="onGroupDragOver"
              @dragleave="onGroupDragLeave"
              @drop="onGroupDrop"
            >
              <TagIcon :size="10" class="shrink-0" />
              <template v-if="groupBy === 'tag-children' && groupTagId">
                <span
                  class="inline-block w-2 h-2 rounded-sm shrink-0"
                  :style="{ backgroundColor: tagsById.get(groupTagId)?.color || '#9ca3af' }"
                />
                <span class="truncate"><RichText :text="$t('tours.groupedBelow', { name: tagsById.get(groupTagId)?.name ?? $t('tours.unknown') })" /></span>
                <button type="button" class="ml-auto p-0.5 rounded hover:bg-muted/60"
                  :title="$t('tours.clearAdHocGrouping')" @click="clearGroupTag">
                  <X :size="10" />
                </button>
              </template>
              <template v-else>
                <span class="italic opacity-80">{{ $t('tours.dropParentTagHereAd') }}</span>
              </template>
            </div>
          </div>
          <p class="text-[10px] text-muted-fg">{{ $t('tours.count', filtered.length) }}</p>
        </div>

        <!-- Tag tree — double-click / Enter to filter by a tag (recursive: a
             parent matches all its descendants); drag a tag onto a tour to
             apply it. Foldable, part of the Filter & grouping area. -->
        <div v-if="filterOpen" class="border-b border-border">
          <button class="w-full flex items-center gap-1 px-2 py-1 hover:bg-muted/30 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-fg"
            @click="tagDockOpen = !tagDockOpen">
            <component :is="tagDockOpen ? ChevronDown : ChevronRight" :size="11" />
            <TagIcon :size="11" />
            <span>{{ $t('common.tags') }}</span>
            <span class="ml-auto text-[9px] normal-case font-normal opacity-70">{{ $t('tours.dblClickFiltersDragOnto') }}</span>
          </button>
          <div v-if="tagDockOpen" class="px-2 pb-2 max-h-72 overflow-y-auto">
            <TagTree mode="pick" :draggable="true" @activate="onTagActivate" />
          </div>
        </div>

        <!-- Gear — foldable. Picking a gear adds a `gear:<name>` filter to the
             search; it only narrows the list and never alters ride metadata. -->
        <div v-if="filterOpen && gearList && gearList.length" class="border-b border-border">
          <button class="w-full flex items-center gap-1 px-2 py-1 hover:bg-muted/30 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-fg"
            @click="gearDockOpen = !gearDockOpen">
            <component :is="gearDockOpen ? ChevronDown : ChevronRight" :size="11" />
            <Bike :size="11" />
            <span>{{ $t('common.gear') }}</span>
            <span class="ml-auto text-[9px] normal-case font-normal opacity-70">{{ $t('tours.clickToFilterByGear') }}</span>
          </button>
          <div v-if="gearDockOpen" class="px-2 pb-2">
            <select
              :value="''"
              class="w-full text-[10px] rounded border border-border bg-transparent px-1 py-0.5 focus:border-primary focus:outline-none"
              :title="$t('tours.addGearFilterToSearch')"
              @change="onGearPick(($event.target as HTMLSelectElement).value)">
              <option value="">{{ $t('tours.filterByGear') }}</option>
              <option v-for="g in gearList" :key="g.id!" :value="g.name">{{ g.name }}<template v-if="g.type"> ({{ gearTypeName(g.type) }})</template></option>
            </select>
          </div>
        </div>

        <!-- ── Foldable area 2 — Results (prominent header) ─────────────────── -->
        <div class="w-full flex items-center gap-2 px-2 py-2 border-b-2 border-primary/30 bg-muted/20">
          <button class="flex items-center gap-1.5 flex-1 min-w-0 text-left hover:text-foreground" @click="resultsOpen = !resultsOpen">
            <component :is="resultsOpen ? ChevronDown : ChevronRight" :size="14" class="text-primary" />
            <span class="text-sm font-semibold">{{ $t('tours.results') }}</span>
            <span class="text-[11px] font-medium px-1.5 rounded-full bg-primary/15 text-primary tabular-nums">{{ filtered.length }}</span>
          </button>
          <button v-if="resultsOpen && grouped.length" class="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded border border-border hover:border-primary hover:text-primary transition-colors shrink-0"
            :title="$t('tours.cycleExpandAllCollapseAll')"
            @click="cycleTree">
            <component :is="treeActionMeta.icon" :size="13" />
            <span>{{ treeActionMeta.label }}</span>
          </button>
        </div>

        <!-- Sport facets — icon chips that toggle a sport: filter -->
        <div v-if="resultsOpen && sportFacets.length > 1" class="flex flex-wrap gap-1 px-2 py-1.5 border-b border-border">
          <button v-for="f in sportFacets" :key="f.key" type="button"
            class="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-full border transition-colors"
            :class="activeSportKeys.has(f.key) ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-fg hover:text-foreground hover:border-primary/50'"
            :title="f.key + ' — ' + $t('common.rides', f.count)"
            @click="toggleSport(f.key)">
            <component :is="sportIcon(f.key)" :size="11" />
            <span class="tabular-nums opacity-80">{{ f.count }}</span>
          </button>
        </div>

        <!-- Grouped tree -->
        <div v-if="resultsOpen" ref="resultsEl" class="flex-1 overflow-y-auto text-xs" @keydown="onResultsKeydown" @click="groupMenuKey = null">
          <div v-for="g in grouped" :key="g.key">
            <div class="relative w-full flex items-stretch border-b border-border hover:bg-muted/60 transition-colors duration-100 group/row">
              <button class="flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1 cursor-pointer hover:text-foreground text-left"
                :data-group-key="g.key" @click="onGroupToggle(g)">
                <div class="flex items-center gap-1">
                  <component :is="expanded.has(g.key) ? ChevronDown : ChevronRight" :size="12" class="text-muted-fg" />
                  <span class="font-semibold">{{ g.label }}</span>
                </div>
                <span class="flex items-center gap-1.5 text-[10px] text-muted-fg">
                  <span v-if="g.km" class="tabular-nums">{{ fmtGroupKm(g.km) }}</span>
                  <span class="opacity-70">{{ g.count }}</span>
                </span>
              </button>
              <!-- Per-group actions (matros-style ⋮ menu — not a filter). -->
              <button v-if="g.children?.length" class="px-1.5 text-muted-fg hover:text-primary shrink-0 opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity"
                :title="$t('tours.groupActions')" @click.stop="groupMenuKey = groupMenuKey === g.key ? null : g.key">
                <MoreVertical :size="13" />
              </button>
              <div v-if="groupMenuKey === g.key" class="absolute right-1 top-7 z-30 bg-background border border-border rounded shadow-lg text-[11px] py-0.5 min-w-[150px]" @click.stop>
                <button class="w-full text-left px-2 py-1 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-default hover:enabled:bg-muted/60"
                  :disabled="isSubtreeFullyExpanded(g)" @click="expandSubtree(g); groupMenuKey = null">
                  <ChevronsUpDown :size="11" /> {{ $t('tours.expandSubtree') }}
                </button>
                <button class="w-full text-left px-2 py-1 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-default hover:enabled:bg-muted/60"
                  :disabled="!isSubtreeAnyExpanded(g)" @click="collapseSubtree(g); groupMenuKey = null">
                  <ChevronsDownUp :size="11" /> {{ $t('tours.collapseSubtree') }}
                </button>
              </div>
            </div>

            <div v-if="expanded.has(g.key)">
              <template v-if="g.children?.length">
                <div v-for="sg in g.children" :key="sg.key">
                  <button class="w-full flex items-center justify-between gap-2 pl-5 pr-2 py-0.5 cursor-pointer
                                 hover:bg-muted/60 hover:text-foreground text-left bg-muted/5
                                 transition-colors duration-100"
                    :data-group-key="sg.key" @click="onGroupToggle(sg)">
                    <div class="flex items-center gap-1">
                      <component :is="expanded.has(sg.key) ? ChevronDown : ChevronRight" :size="10" class="text-muted-fg" />
                      <span>{{ sg.label }}</span>
                    </div>
                    <span class="flex items-center gap-1.5 text-[10px] text-muted-fg">
                      <span v-if="sg.km" class="tabular-nums">{{ fmtGroupKm(sg.km) }}</span>
                      <span class="opacity-70">{{ sg.count }}</span>
                    </span>
                  </button>
                  <div v-if="expanded.has(sg.key)">
                    <!-- eslint-disable vue/valid-v-memo -- v-memo is correctly on the v-for element; the rule false-positives because this list is nested inside the outer "grouped" v-for. -->
                    <button v-for="a in sg.activities" :key="a.id!" type="button"
                      v-memo="[a, selectedId === a.id, dropHoverId === a.id]"
                      class="tour-card w-full text-left flex items-center gap-2 pl-9 pr-2 py-1 cursor-pointer
                             border-l-2 border-l-transparent
                             hover:bg-muted/70 hover:border-l-primary/50 hover:text-foreground
                             transition-colors duration-100"
                      :class="[
                        selectedId === a.id ? 'bg-primary/15 text-primary !border-l-primary' : '',
                        dropHoverId === a.id ? 'ring-2 ring-primary bg-primary/15' : '',
                      ]"
                      @click="openActivity(a.id)"
                      @dragover="onActivityDragOver($event, a.id!)"
                      @dragleave="onActivityDragLeave(a.id!)"
                      @drop="onActivityDrop($event, a)">
                      <component :is="sportIcon(a.activityType)" :size="11" :class="selectedId === a.id ? 'text-primary' : 'text-muted-fg'" />
                      <div class="flex-1 min-w-0">
                        <div class="truncate font-medium">{{ a.name ?? $t('tours.unnamed') }}</div>
                        <div class="text-[10px] text-muted-fg flex gap-1.5">
                          <span>{{ fmtDate(a.startTime) }}</span>
                          <span v-if="a.distanceKm" class="flex items-center gap-0.5"><Ruler :size="8" />{{ fmtDist(a.distanceKm) }}</span>
                          <span v-if="a.movingTimeS ?? a.durationS" class="flex items-center gap-0.5" :title="a.movingTimeS ? $t('common.movingTime') : $t('tours.elapsedTimeNoMovingTime')"><Timer :size="8" />{{ fmtDuration(a.movingTimeS ?? a.durationS) }}</span>
                          <component v-if="a.weatherCondition" :is="weatherIcon(a.weatherCondition)" :size="9" :class="weatherColor(a.weatherCondition)" />
                          <span v-if="a.gearName" class="flex items-center gap-0.5"><Bike :size="8" />{{ a.gearName }}</span>
                        </div>
                        <!-- Applied tag labels -->
                        <div v-if="(a.tagIds ?? []).length" class="flex flex-wrap gap-0.5 mt-0.5">
                          <span v-for="tid in (a.tagIds ?? [])" :key="tid"
                            class="text-[9px] px-1 rounded-full border border-border text-muted-fg"
                            :style="tagsById.get(tid)?.color ? { borderColor: tagsById.get(tid)!.color!, color: tagsById.get(tid)!.color! } : {}">
                            {{ tagsById.get(tid)?.name ?? '…' }}
                          </span>
                        </div>
                      </div>
                    </button>
                    <!-- eslint-enable vue/valid-v-memo -->
                  </div>
                </div>
              </template>
              <template v-else>
                <!-- eslint-disable vue/valid-v-memo -- v-memo is correctly on the v-for element; the rule false-positives because this list is nested inside the outer "grouped" v-for. -->
                <button v-for="a in g.activities" :key="a.id!" type="button"
                  v-memo="[a, selectedId === a.id, dropHoverId === a.id]"
                  class="tour-card w-full text-left flex items-center gap-2 pl-5 pr-2 py-1 cursor-pointer
                         border-l-2 border-l-transparent
                         hover:bg-muted/70 hover:border-l-primary/50 hover:text-foreground
                         transition-colors duration-100"
                  :class="[
                    selectedId === a.id ? 'bg-primary/15 text-primary !border-l-primary' : '',
                    dropHoverId === a.id ? 'ring-2 ring-primary bg-primary/15' : '',
                  ]"
                  @click="openActivity(a.id)"
                  @dragover="onActivityDragOver($event, a.id!)"
                  @dragleave="onActivityDragLeave(a.id!)"
                  @drop="onActivityDrop($event, a)">
                  <component :is="sportIcon(a.activityType)" :size="11" :class="selectedId === a.id ? 'text-primary' : 'text-muted-fg'" />
                  <div class="flex-1 min-w-0">
                    <div class="truncate font-medium">{{ a.name ?? $t('tours.unnamed') }}</div>
                    <div class="text-[10px] text-muted-fg flex gap-1.5">
                      <span>{{ fmtDate(a.startTime) }}</span>
                      <span v-if="a.distanceKm" class="flex items-center gap-0.5"><Ruler :size="8" />{{ fmtDist(a.distanceKm) }}</span>
                      <span v-if="a.movingTimeS ?? a.durationS" class="flex items-center gap-0.5" :title="a.movingTimeS ? $t('common.movingTime') : $t('tours.elapsedTimeNoMovingTime')"><Timer :size="8" />{{ fmtDuration(a.movingTimeS ?? a.durationS) }}</span>
                      <component v-if="a.weatherCondition" :is="weatherIcon(a.weatherCondition)" :size="9" :class="weatherColor(a.weatherCondition)" />
                      <span v-if="a.gearName" class="flex items-center gap-0.5"><Bike :size="8" />{{ a.gearName }}</span>
                    </div>
                    <div v-if="(a.tagIds ?? []).length" class="flex flex-wrap gap-0.5 mt-0.5">
                      <span v-for="tid in (a.tagIds ?? [])" :key="tid"
                        class="text-[9px] px-1 rounded-full border border-border text-muted-fg"
                        :style="tagsById.get(tid)?.color ? { borderColor: tagsById.get(tid)!.color!, color: tagsById.get(tid)!.color! } : {}">
                        {{ tagsById.get(tid)?.name ?? '…' }}
                      </span>
                    </div>
                  </div>
                </button>
                <!-- eslint-enable vue/valid-v-memo -->
              </template>
            </div>
          </div>

          <!-- Grand total — a running km summary that sits under the last group
               (and stays pinned to the bottom while the list scrolls). -->
          <div v-if="grouped.length" class="sticky bottom-0 flex items-stretch border-t-2 border-border bg-background/95 backdrop-blur-sm font-semibold">
            <div class="flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1">
              <div class="flex items-center gap-1">
                <span class="inline-block w-3" aria-hidden="true"></span>
                <span>{{ $t('common.total') }}</span>
              </div>
              <span class="flex items-center gap-1.5 text-[10px] text-muted-fg">
                <span class="tabular-nums text-foreground">{{ totalKmLabel }}</span>
                <span class="opacity-70">{{ filtered.length }}</span>
              </span>
            </div>
          </div>
        </div>
      </template>
    </Pane>

    <!-- ── RIGHT: viewer or editor for the selected tour ─────────────────── -->
    <!-- Splitpanes only auto-fills the second pane on initial mount. Binding
         size explicitly so collapsing the sidebar reclaims the full width. -->
    <Pane :size="100 - effectiveLeftSize" class="overflow-hidden flex flex-col">
      <!-- View/Edit toolbar — only when a tour is selected -->
      <div v-if="selectedId" class="flex items-center gap-1 px-2 py-1 border-b border-border bg-muted/10 text-[11px]">
        <div class="flex items-center gap-1 shrink-0">
          <button class="inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors"
            :class="rightMode === 'view' ? 'bg-primary/10 text-primary' : 'text-muted-fg hover:text-foreground'"
            @click="endEdit">
            <MapIcon :size="11" /> {{ $t('tours.map') }}
          </button>
          <button class="inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors"
            :class="rightMode === 'edit' ? 'bg-primary/10 text-primary' : 'text-muted-fg hover:text-foreground'"
            @click="startEdit">
            <Pencil :size="11" /> {{ $t('common.edit') }}
          </button>
          <label v-if="rightMode === 'view'"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer select-none text-muted-fg hover:text-foreground"
            :title="$t('tours.pinOtherToursWhoseStart')">
            <input type="checkbox" v-model="showNearbyTours" class="accent-primary" />
            <MapPin :size="11" /> {{ $t('common.tours') }}
          </label>
          <label v-if="rightMode === 'view'"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer select-none text-muted-fg hover:text-foreground"
            :title="$t('tours.showGeoMatchedPhotosAs')">
            <input type="checkbox" v-model="showPhotos" class="accent-primary" />
            <ImagePlus :size="11" /> {{ $t('common.photos') }}
          </label>
          <label v-if="rightMode === 'view'"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer select-none text-muted-fg hover:text-foreground"
            :title="$t('common.showAutoDetectedPassesCrossed')">
            <input type="checkbox" v-model="showHighlights" class="accent-primary" />
            <Mountain :size="11" /> {{ $t('common.highlights') }}
          </label>
        </div>
        <!-- Tour title, centred next to the map; click to edit it in the details. -->
        <button class="flex-1 min-w-0 text-center text-[12px] font-semibold text-foreground truncate px-2 hover:text-primary transition-colors"
          :title="$t('tours.editInTourDetails')" @click="startEdit">{{ selectedName }}</button>
        <!-- Quiet link to the per-point raw data view. Fixed width matches the
             left button group so the title stays centred; view mode only. -->
        <div class="w-[96px] shrink-0 flex justify-end">
          <router-link v-if="rightMode === 'view'" :to="`/tour/${selectedId}/raw`"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-muted-fg hover:text-primary transition-colors"
            :title="$t('common.rawPerPointDataElevation')">
            <Gauge :size="11" /> {{ $t('tours.raw') }}
          </router-link>
        </div>
      </div>

      <div class="flex-1 min-h-0">
        <ActivityViewer v-if="rightMode === 'view'" :activity-id="selectedId" :show-nearby-tours="showNearbyTours" :show-photos="showPhotos" :show-highlights="showHighlights" />
        <EditTourPanel v-else-if="selectedId" :activity-id="selectedId" @done="endEdit" @cancel="endEdit" @deleted="onTourDeleted" />
      </div>
    </Pane>

  </Splitpanes>

  <!-- Preset save (prompt-with-input) + delete confirm — house dialogs, not window.prompt/confirm. -->
  <ConfirmDialog :open="savePresetOpen" :title="$t('tours.saveSearchPreset')" :danger="false" input
    :message="$t('tours.nameSearchExistingPresetWith')"
    :initial-value="selectedPreset?.name ?? ''" :input-placeholder="$t('tours.presetNameExample')"
    :confirm-label="$t('tours.savePreset')" @confirm="savePresetAs" @cancel="savePresetOpen = false" />
  <ConfirmDialog :open="deletePresetOpen" :title="$t('tours.deletePresetQuestion')"
    :message="$t('common.deleteNamed', { name: selectedPreset?.name ?? '' })"
    :confirm-label="$t('tours.deletePreset')" @confirm="removePresetConfirmed" @cancel="deletePresetOpen = false" />
</template>
