// Languages some browsers have no names and number formats for, e.g. Chrome for
// Kurdish: Intl silently answers in the browser's own language instead. The names
// are from the Unicode CLDR, https://github.com/unicode-org/cldr-json

type Unit = 'day' | 'week' | 'month' | 'year'
export interface LanguageData {
  name: string
  /** A language every browser knows, with the same notation of numbers and dates. */
  like: string
  months: string[]
  monthsShort: string[]
  /** From Sunday, as in Date.getDay(). */
  weekdays: string[]
  weekdaysShort: string[]
  /** "yesterday", "3 days ago"; n = 0 is this day/week/month/year. */
  ago: (n: number, unit: Unit) => string
}

const KURMANJI: Record<Unit, { now: string; last: string; many: string }> = {
  day: { now: 'îro', last: 'duh', many: 'rojan' },
  week: { now: 'ev hefte', last: 'hefteya borî', many: 'hefteyan' },
  month: { now: 'ev meh', last: 'meha borî', many: 'mehan' },
  year: { now: 'îsal', last: 'sala borî', many: 'salan' },
}

export const BROWSER_GAPS: Record<string, LanguageData | undefined> = {
  ku: {
    name: 'Kurdî (Kurmancî)',
    like: 'tr',
    months: ['rêbendan', 'sibat', 'adar', 'nîsan', 'gulan', 'hezîran', 'tîrmeh', 'tebax', 'îlon', 'cotmeh', 'mijdar', 'berfanbar'],
    monthsShort: ['rbn', 'sbt', 'adr', 'nsn', 'gln', 'hzr', 'trm', 'tbx', 'îln', 'cot', 'mjd', 'brf'],
    weekdays: ['yekşem', 'duşem', 'sêşem', 'çarşem', 'pêncşem', 'înî', 'şemî'],
    weekdaysShort: ['yşm', 'dşm', 'sşm', 'çşm', 'pşm', 'înî', 'şem'],
    ago: (n, unit) => n === 0 ? KURMANJI[unit].now : n === 1 ? KURMANJI[unit].last : `berî ${n} ${KURMANJI[unit].many}`,
  },
}
