import { createI18n } from 'vue-i18n'
import { BROWSER_GAPS } from './browserGaps'
import en from './locales/en.json'

// Interface texts. English is the source; every other file in locales/ is a
// language, named by its code (de.json, pt_BR.json). A new file is picked up by
// itself, and texts missing from it show up in English.
//
// The language is fixed while the page is loaded: choosing another one reloads it
// (setUiLanguage). So tr() can be used anywhere, also for constants of a module.

type Messages = { [key: string]: string | Messages }
type Path<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Path<T[K], `${P}${K}.`>
}[keyof T & string]
export type TextKey = Path<typeof en>

const STORAGE_KEY = 'tourgaze.ui.language'
const files = import.meta.glob<Messages>(['./locales/*.json', '!./locales/en.json'], { import: 'default' })
const loaders = new Map(Object.entries(files).map(([path, load]) =>
  [path.replace(/^.*\/|\.json$/g, '').replace(/_/g, '-'), load]))

/** Codes of all languages TourGaze has texts for, English first. */
export const uiLanguages: string[] = ['en', ...[...loaders.keys()].sort()]

/** "Deutsch", "Português (Brasil)": the language's name in that language. */
export function languageName(code: string): string {
  const own = BROWSER_GAPS[code]
  if (own) return own.name
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code
    return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
  } catch {
    return code
  }
}

/** With the usual script and region, and one code per language: kmr and ku are the same, zh-TW is written in Hant. */
function expand(code: string): Intl.Locale | null {
  try {
    return new Intl.Locale(code).maximize()
  } catch {
    return null
  }
}

/** The best language TourGaze has for a list of preferences, or null. */
export function matchLanguage(wanted: readonly string[], available: readonly string[]): string | null {
  for (const w of wanted) {
    const exact = available.find(a => a.toLowerCase() === w.toLowerCase())
    if (exact) return exact
    const want = expand(w)
    const rank = (code: string) => {
      const has = expand(code)
      return (has?.script === want?.script ? 4 : 0) + (has?.region === want?.region ? 2 : 0) + (code.includes('-') ? 0 : 1)
    }
    const same = want ? available.filter(a => expand(a)?.language === want.language) : []
    if (same.length) return same.sort((a, b) => rank(b) - rank(a))[0]!
  }
  return null
}

function stored(): string | null {
  try {
    const code = localStorage.getItem(STORAGE_KEY)
    return code && uiLanguages.includes(code) ? code : null
  } catch {
    return null
  }
}
const browserLanguages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages ?? []

/** What the user picked in Settings; null = follow the browser. */
export const chosenLanguage: string | null = stored()
const matched = chosenLanguage ?? matchLanguage(browserLanguages, uiLanguages)
/** The language the interface is shown in. */
export const uiLanguage: string = matched ?? 'en'

/**
 * Locale for dates and numbers. The browser's own variant of the language if there
 * is one (en-GB, de-AT). Undefined, the browser's default, if TourGaze doesn't have
 * the browser's language: English texts, but dates as the user knows them.
 * For dates use formatDate() in dates.ts, it also has the names browsers lack.
 */
export const formatLocale: string | undefined = matched === null
  ? undefined
  : BROWSER_GAPS[matched]?.like ?? browserLanguages.find(l => l.split('-')[0] === matched.split('-')[0]) ?? matched

export function setUiLanguage(code: string | null) {
  if (code) localStorage.setItem(STORAGE_KEY, code)
  else localStorage.removeItem(STORAGE_KEY)
  window.location.reload()
}

/**
 * Plural forms are separated by "|" in the order of the language's categories
 * (zero, one, two, few, many, other), only those it has: "{n} Tour | {n} Touren",
 * Polish has "one | few | many | other".
 */
export function pluralIndex(code: string, n: number, forms: number): number {
  const rules = new Intl.PluralRules(code)
  const order = ['zero', 'one', 'two', 'few', 'many', 'other']
  const has = rules.resolvedOptions().pluralCategories.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return Math.min(Math.max(0, has.indexOf(rules.select(n))), forms - 1)
}

/** Translation platforms write "" for a text nobody has translated yet: leave it out, so English is used. */
export function withoutEmpty(messages: Messages): Messages {
  const out: Messages = {}
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value !== 'string') out[key] = withoutEmpty(value)
    else if (value.trim()) out[key] = value
  }
  return out
}

export const i18n = createI18n({
  legacy: false,
  locale: uiLanguage,
  fallbackLocale: 'en',
  messages: { en } as Record<string, Messages>,
  pluralRules: Object.fromEntries(uiLanguages.map(code =>
    [code, (n: number, forms: number) => pluralIndex(code, n, forms)])),
  missingWarn: false,
  fallbackWarn: false,
  warnHtmlMessage: false, // nothing is rendered as HTML, see RichText.vue
})

/**
 * Translate, for script code; templates use $t. Not called t, because that name is
 * a tag or a track point in many places.
 */
export function tr(key: TextKey, named?: Record<string, unknown>, plural?: number): string {
  return plural === undefined ? i18n.global.t(key, named ?? {}) : i18n.global.t(key, named ?? {}, plural)
}

export async function loadLanguage(): Promise<void> {
  const load = loaders.get(uiLanguage)
  if (load) i18n.global.setLocaleMessage(uiLanguage, withoutEmpty(await load()))
  document.documentElement.lang = uiLanguage
  document.documentElement.dir = isRightToLeft(uiLanguage) ? 'rtl' : 'ltr'
}

function isRightToLeft(code: string): boolean {
  return ['ar', 'ckb', 'dv', 'fa', 'he', 'ps', 'sd', 'ug', 'ur', 'yi'].includes(code.split('-')[0]!)
}
