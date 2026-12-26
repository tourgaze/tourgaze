import { loadLanguage } from '@/i18n'

// The language has to be there before anything else is imported: many texts are
// constants of a module (menus, camera names, chart series, …).
loadLanguage().finally(() => import('./app'))
