import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import { languageName, matchLanguage, pluralIndex, uiLanguages, withoutEmpty } from '.'
import { BROWSER_GAPS } from './browserGaps'

type Messages = { [key: string]: string | Messages }
const flat = (m: Messages, prefix = ''): [string, string][] => Object.entries(m).flatMap(([k, v]): [string, string][] =>
  typeof v === 'string' ? [[prefix + k, v]] : flat(v, `${prefix}${k}.`))

const english = new Map(flat(en))
const dir = path.join(import.meta.dirname, 'locales')
const files = fs.readdirSync(dir)
const load = (file: string) => withoutEmpty(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as Messages)

const names = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]))].sort()
const tags = (text: string) => [...text.matchAll(/<\/?[a-z!][^>]*>?/gi)].map(m => m[0]).sort()
// Paths and file names must stay as they are; an example like `People` may be translated.
const codes = (text: string) => [...text.matchAll(/`[^`]+`/g)].map(m => /[./\\_{]/.test(m[0]) ? m[0] : '`…`').sort()
const forms = (text: string) => text.split('|')

describe('sources', () => {
  const src = path.join(import.meta.dirname, '..')
  const sources = (fs.readdirSync(src, { recursive: true }) as string[])
    .filter(f => /\.(vue|ts)$/.test(f) && !/\.spec\.ts$/.test(f))
    .map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n')
  const used = new Set([...sources.matchAll(/(?:\$t|\btr)\(\s*'([\w.]+)'|keypath="([\w.]+)"|'([a-z]\w*(?:\.\w+)+)'/g)]
    .map(m => m[1] ?? m[2] ?? m[3]!))

  it('use only texts that exist', () => {
    const called = [...sources.matchAll(/(?:\$t|\btr)\(\s*'([\w.]+)'|keypath="([\w.]+)"/g)].map(m => m[1] ?? m[2]!)
    expect(called.length).toBeGreaterThan(500)
    expect(called.filter(key => !english.has(key))).toEqual([])
  })
  it('use every text', () => {
    expect([...english.keys()].filter(key => !used.has(key))).toEqual([])
  })
})

describe.each(files)('%s', (file) => {
  const code = file.replace('.json', '').replace(/_/g, '-')
  const messages = load(file)
  const texts = flat(messages)

  it('has a valid language code', () => {
    expect(file).toMatch(/^[a-z]{2,3}(_[A-Z][a-z]{3})?(_([A-Z]{2}|\d{3}))?\.json$/)
    expect(() => new Intl.Locale(code)).not.toThrow()
  })
  it('has only texts that English has', () => {
    expect(texts.map(([key]) => key).filter(key => !english.has(key))).toEqual([])
  })
  it('keeps {placeholders}, `code` and brings no markup of its own', () => {
    for (const [key, text] of texts) {
      const source = english.get(key)!
      // A plural form may leave its number out ("one ride"), but never use an unknown name.
      const unknown = names(text).filter(n => !names(source).includes(n))
      expect(unknown, key).toEqual([])
      if (forms(source).length === 1) expect(names(text), key).toEqual(names(source))
      if (forms(source).length === 1) expect(codes(text), key).toEqual(codes(source))
      expect(tags(text), key).toEqual(tags(source))
    }
  })
  it('has as many plural forms as the language needs, or one for all', () => {
    const needed = new Intl.PluralRules(code).resolvedOptions().pluralCategories.length
    for (const [key, text] of texts) {
      if (forms(english.get(key)!).length > 1) expect([1, needed], key).toContain(forms(text).length)
      else expect(forms(text).length, key).toBe(1)
    }
  })
  it('compiles', () => {
    const errors: string[] = []
    const { global } = createI18n({
      legacy: false, locale: code, messages: { [code]: messages } as Record<string, Messages>, warnHtmlMessage: false,
      missing: (_locale, key) => { errors.push(key) },
    })
    for (const [key, text] of texts) {
      const shown = global.t(key, Object.fromEntries(names(text).map(n => [n!, 7])), 7)
      if (!shown.trim() || shown === key || /\{\w+\}/.test(shown)) errors.push(`${key}: ${shown}`)
    }
    expect(errors).toEqual([])
  })
})

// Browsers may lack these names; Node has them all, so check ours against it.
describe.each(Object.entries(BROWSER_GAPS))('names for %s', (code, own) => {
  const names = (options: Intl.DateTimeFormatOptions, count: number) => {
    const format = new Intl.DateTimeFormat(code, options)
    return Array.from({ length: count }, (_, i) => format.format(count === 12 ? new Date(2026, i, 1) : new Date(2026, 1, 1 + i)))
  }
  it('are those of the Unicode CLDR', () => {
    expect(own!.months).toEqual(names({ month: 'long' }, 12))
    expect(own!.monthsShort).toEqual(names({ month: 'short' }, 12))
    expect(own!.weekdays).toEqual(names({ weekday: 'long' }, 7))
    expect(own!.weekdaysShort).toEqual(names({ weekday: 'short' }, 7))
    expect(languageName(code).toLowerCase()).toBe(new Intl.DisplayNames([code], { type: 'language' }).of(code))
    expect(new Intl.NumberFormat(own!.like).format(1234.5)).toBe(new Intl.NumberFormat(code).format(1234.5))
    expect(new Intl.DateTimeFormat(own!.like).format(0)).toBe(new Intl.DateTimeFormat(code).format(0))
  })
  it('say how long ago', () => {
    const cldr = new Intl.RelativeTimeFormat(code, { numeric: 'auto' })
    for (const unit of ['day', 'week', 'month', 'year'] as const) {
      for (const n of [0, 1]) expect(own!.ago(n, unit)).toBe(cldr.format(-n, unit))
      expect(own!.ago(2, unit)).toMatch(/ 2 /)
    }
    expect(own!.ago(5, 'year')).toBe(cldr.format(-5, 'year'))
  })
})

describe('language choice', () => {
  it('finds the best match', () => {
    expect(matchLanguage(['de-AT', 'en'], ['en', 'de'])).toBe('de')
    expect(matchLanguage(['pt-BR'], ['en', 'pt', 'pt-BR'])).toBe('pt-BR')
    expect(matchLanguage(['pt-PT'], ['en', 'pt-BR'])).toBe('pt-BR')
    expect(matchLanguage(['pt-PT'], ['en', 'pt-BR', 'pt'])).toBe('pt')
    expect(matchLanguage(['ku-TR'], ['en', 'ckb', 'kmr'])).toBe('kmr')
    expect(matchLanguage(['ckb-IQ'], ['en', 'ckb', 'kmr'])).toBe('ckb')
    expect(matchLanguage(['zh-TW'], ['en', 'zh-Hans', 'zh-Hant'])).toBe('zh-Hant')
    expect(matchLanguage(['zh-CN'], ['en', 'zh-Hant', 'zh-Hans'])).toBe('zh-Hans')
    expect(matchLanguage(['fr', 'en-GB'], ['en', 'de'])).toBe('en')
    expect(matchLanguage(['fr'], ['en', 'de'])).toBeNull()
    expect(uiLanguages[0]).toBe('en')
  })
  it('picks plural forms by the rules of the language', () => {
    expect([0, 1, 2].map(n => pluralIndex('en', n, 2))).toEqual([1, 0, 1])
    expect([1, 3, 5].map(n => pluralIndex('pl', n, 4))).toEqual([0, 1, 2])
    expect([1, 5].map(n => pluralIndex('ckb', n, 2))).toEqual([0, 1])
    expect(pluralIndex('pl', 5, 1)).toBe(0)
  })
  it('drops texts that are not translated yet', () => {
    expect(withoutEmpty({ a: '', b: { c: ' ', d: 'x' } })).toEqual({ b: { d: 'x' } })
  })
})
