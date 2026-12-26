import { createApp } from 'vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createNotivue } from 'notivue'
import { createRouter, createWebHistory } from 'vue-router'
import { i18n } from './i18n'
import App from './App.vue'
import AppShell from './components/layout/AppShell.vue'
import ActivityDetailView from './views/ActivityDetailView.vue'
import ActivityRawView from './views/ActivityRawView.vue'
import SettingsView from './views/SettingsView.vue'
import SetupView from './views/SetupView.vue'
import ToursView from './views/ToursView.vue'
import DashboardView from './views/DashboardView.vue'
import InboxView from './views/InboxView.vue'
import AboutView from './views/AboutView.vue'
import CompareView from './views/CompareView.vue'
import MarkersView from './views/MarkersView.vue'
import './lib/maplibreWorker'
import './style.css'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/setup', component: SetupView, meta: { public: true } },
    {
      path: '/',
      component: AppShell,
      children: [
        // Tours is the browse view — / redirects there.
        { path: '', redirect: '/tours' },
        { path: 'tours', component: ToursView },
        { path: 'tour/:id', component: ActivityDetailView, props: true },
        { path: 'tour/:id/raw', component: ActivityRawView, props: true },
        { path: 'compare/:a/:b', component: CompareView, props: true },
        { path: 'inbox', component: InboxView },
        { path: 'dashboard', component: DashboardView },
        { path: 'markers', component: MarkersView },
        { path: 'settings', component: SettingsView },
        { path: 'about', component: AboutView },
      ],
    },
    // Catch-all: any unknown URL (typo, stale deep link) → the start page,
    // instead of a blank screen + "No match" warning. The first-run gate still
    // applies, so an uninitialised install lands on /setup.
    { path: '/:pathMatch(.*)*', redirect: '/tours' },
  ],
})

// First-run gate: on empty DB, redirect to /setup so a profile is created.
// Once initialized, that's permanent for the app's lifetime — remember it so
// every subsequent navigation (each tour click is a query-only route change)
// doesn't block on a /api/users/status roundtrip.
let userInitialized = false
router.beforeEach(async (to) => {
  if (to.meta.public || userInitialized) return true
  try {
    const r = await fetch('/api/users/status')
    if (r.ok) {
      const status = await r.json()
      if (!status.initialized) return { path: '/setup' }
      userInitialized = true
    }
  } catch {
    // Backend unreachable — let the request fall through.
  }
  return true
})

const notivue = createNotivue({
  position: 'bottom-right',
  limit: 5,
  notifications: { global: { duration: 4000 } },
})

const app = createApp(App)
app.use(i18n)
app.use(router)
app.use(VueQueryPlugin)
app.use(notivue)
app.mount('#app')

document.getElementById('boot-loader')?.remove()
