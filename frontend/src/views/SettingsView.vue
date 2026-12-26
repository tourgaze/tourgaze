<script setup lang="ts">
import { computed, markRaw, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Splitpanes, Pane } from 'splitpanes'
import { push } from 'notivue'
import {
  UserCog, Tag as TagIcon, Users, HardDrive, Sliders, Globe, Bike, Map as MapIcon,
  Inbox as InboxIcon, PanelLeftClose, PanelLeftOpen, Medal, MapPinned,
} from '@lucide/vue'

import ProfileSection from '@/components/settings/ProfileSection.vue'
import InboxSection from '@/components/settings/InboxSection.vue'
import TagTree from '@/components/TagTree.vue'
import UsersSection from '@/components/settings/UsersSection.vue'
import GearSection from '@/components/settings/GearSection.vue'
import SportsSection from '@/components/settings/SportsSection.vue'
import EventTypesSection from '@/components/settings/EventTypesSection.vue'
import MapProvidersSection from '@/components/settings/MapProvidersSection.vue'
import StorageSection from '@/components/settings/StorageSection.vue'
import LocaleSection from '@/components/settings/LocaleSection.vue'
import AdvancedSection from '@/components/settings/AdvancedSection.vue'

import { SETTINGS_LAYOUT_SLOT, layoutRef, autoLayoutRef, registerLayoutSaver } from '@/composables/useLayoutState'
import { tr } from '@/i18n'

type CategoryId = 'profile' | 'inbox' | 'tags' | 'users' | 'gear' | 'sports' | 'events' | 'maps' | 'locale' | 'storage' | 'advanced'
type Category = { id: CategoryId; label: string; icon: any; component: any; description: string }

const CATEGORIES: Category[] = [
  { id: 'profile',  label: tr('settings.menu.profile'),        icon: UserCog,   component: markRaw(ProfileSection),  description: tr('settings.menu.riderProfileUsedForHr') },
  { id: 'inbox',    label: tr('common.inboxFolders'),  icon: InboxIcon, component: markRaw(InboxSection),    description: tr('settings.menu.foldersGarminMountGoogleDrive') },
  { id: 'tags',     label: tr('common.tags'),           icon: TagIcon,   component: markRaw(TagTree),         description: tr('settings.menu.hierarchicalLabelsCanApplyTo') },
  { id: 'users',    label: tr('settings.menu.users'),          icon: Users,     component: markRaw(UsersSection),    description: tr('settings.menu.ridersSharingInstallActivities') },
  { id: 'gear',     label: tr('common.gear'),           icon: Bike,      component: markRaw(GearSection),     description: tr('settings.menu.bikesShoesAndOtherGear') },
  { id: 'sports',   label: tr('settings.menu.sports'),         icon: Medal,     component: markRaw(SportsSection),   description: tr('settings.menu.activityTypesGarminAlignedAdd') },
  { id: 'events',   label: tr('settings.menu.eventTypes'),    icon: MapPinned, component: markRaw(EventTypesSection), description: tr('settings.menu.rideEventKindsRainDrink') },
  { id: 'maps',     label: tr('settings.menu.mapProviders'),  icon: MapIcon,   component: markRaw(MapProvidersSection), description: tr('settings.menu.customBasemapsRasterXyzOr') },
  { id: 'locale',   label: tr('settings.menu.language'),       icon: Globe,     component: markRaw(LocaleSection),   description: tr('settings.menu.languageAndTimezone') },
  { id: 'storage',  label: tr('settings.menu.storage'),        icon: HardDrive, component: markRaw(StorageSection),  description: tr('settings.menu.diskUsageBreakdownCache') },
  { id: 'advanced', label: tr('settings.menu.advanced'),       icon: Sliders,   component: markRaw(AdvancedSection), description: tr('settings.menu.rawKeyValueSettingsAs') },
]

const activeId = layoutRef<CategoryId>(SETTINGS_LAYOUT_SLOT, 'activeCategory', 'profile')

// Deep-link support: /settings?cat=gear opens that category (used by the
// AddTour empty-state "add gear" link and the header's "Edit profile"). Falls
// back to the persisted choice. Watched (immediate) so it also switches when
// the view is already mounted — e.g. clicking "Edit profile" from another
// settings category.
const route = useRoute()
watch(() => route.query.cat, (cat) => {
  if (typeof cat === 'string' && CATEGORIES.some(c => c.id === cat)) {
    activeId.value = cat as CategoryId
  }
}, { immediate: true })
// auto-persist the sidebar separator / collapse (Save-layout still snapshots them).
const sidebarSize = autoLayoutRef<number>(SETTINGS_LAYOUT_SLOT, 'sidebarSize', 22)
const sidebarCollapsed = autoLayoutRef<boolean>(SETTINGS_LAYOUT_SLOT, 'sidebarCollapsed', false)

const active = computed<Category>(() =>
  CATEGORIES.find(c => c.id === activeId.value) ?? CATEGORIES[0],
)

// splitpanes v4 emits { panes: [...] }; older builds emit the array directly.
type ResizePayload = { panes?: Array<{ size: number }> }
function onResize(e: ResizePayload | Array<{ size: number }>) {
  const panes = Array.isArray(e) ? e : (e?.panes ?? [])
  if (!sidebarCollapsed.value && panes[0]?.size != null) sidebarSize.value = panes[0].size
}

function toggleSidebar() { sidebarCollapsed.value = !sidebarCollapsed.value }

function saveLayout() {
  SETTINGS_LAYOUT_SLOT.save({
    sidebarSize: sidebarSize.value,
    sidebarCollapsed: sidebarCollapsed.value,
    activeCategory: activeId.value,
  })
  push.success({ title: tr('settings.menu.settingsLayoutSaved') })
}

// Hoist saveLayout to the AppHeader. Registered on mount, cleared on unmount.
let unregisterSaver: (() => void) | null = null
onMounted(() => { unregisterSaver = registerLayoutSaver(tr('common.settings'), saveLayout) })
onUnmounted(() => { unregisterSaver?.(); unregisterSaver = null })

const effectiveSidebarSize = computed(() => sidebarCollapsed.value ? 2.4 : sidebarSize.value)
</script>

<template>
  <Splitpanes class="h-full w-full" @resize="onResize">

    <!-- ── Sidebar: category nav ────────────────────────────────────────── -->
    <Pane :size="effectiveSidebarSize" :min-size="2.4" :max-size="40"
      class="flex flex-col bg-background border-r border-border overflow-hidden">

      <button v-if="sidebarCollapsed"
        class="h-full w-full flex items-start justify-center pt-3 text-muted-fg hover:text-foreground"
        :title="$t('settings.menu.showCategories')"
        @click="toggleSidebar">
        <PanelLeftOpen :size="16" />
      </button>

      <template v-else>
        <div class="flex items-center gap-1 px-2 py-1.5 border-b border-border">
          <button class="btn-icon" :title="$t('settings.menu.hideCategories')" @click="toggleSidebar"><PanelLeftClose :size="14" /></button>
          <span class="text-[10px] text-muted-fg font-semibold uppercase tracking-wide ml-1">{{ $t('common.settings') }}</span>
        </div>

        <nav class="flex-1 overflow-y-auto py-1">
          <button v-for="c in CATEGORIES" :key="c.id" type="button"
            class="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted/40 transition-colors text-left"
            :class="activeId === c.id ? 'bg-primary/10 text-primary border-l-2 border-primary' : 'text-foreground border-l-2 border-transparent'"
            @click="activeId = c.id">
            <component :is="c.icon" :size="16" :class="activeId === c.id ? 'text-primary' : 'text-muted-fg'" />
            <span class="font-medium">{{ c.label }}</span>
          </button>
        </nav>
      </template>
    </Pane>

    <!-- ── Detail pane ──────────────────────────────────────────────────── -->
    <!-- Explicit size so collapsing the sidebar reclaims the full width. -->
    <Pane :size="100 - effectiveSidebarSize" class="overflow-hidden flex flex-col">
      <div class="px-4 py-2.5 border-b border-border flex items-center gap-3 bg-muted/10">
        <component :is="active.icon" :size="18" class="text-primary" />
        <div>
          <h2 class="text-sm font-semibold leading-tight">{{ active.label }}</h2>
          <p class="text-[10px] text-muted-fg leading-tight">{{ active.description }}</p>
        </div>
      </div>
      <div class="flex-1 overflow-y-auto p-4">
        <component :is="active.component" />
      </div>
    </Pane>
  </Splitpanes>
</template>
