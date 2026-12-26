import { registerLocale } from 'echarts/core'
import { uiLanguage } from '@/i18n'

const names = (count: number, options: Intl.DateTimeFormatOptions, date: (i: number) => Date) => {
  const format = new Intl.DateTimeFormat(uiLanguage, options)
  return Array.from({ length: count }, (_, i) => format.format(date(i)))
}
const month = (i: number) => new Date(2026, i, 1)
const weekday = (i: number) => new Date(2026, 1, 1 + i) // 1 February 2026 is a Sunday

registerLocale('ui', {
  time: {
    month: names(12, { month: 'long' }, month),
    monthAbbr: names(12, { month: 'short' }, month),
    dayOfWeek: names(7, { weekday: 'long' }, weekday),
    dayOfWeekAbbr: names(7, { weekday: 'short' }, weekday),
  },
} as Parameters<typeof registerLocale>[1])

/** For a chart with a time axis: month names in the language of the interface. */
export const chartInitOptions = { locale: 'ui' }
