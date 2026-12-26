// Dates in the language of the interface. Use these instead of toLocaleDateString():
// for some languages the browser has no month names, see browserGaps.ts.
import { formatLocale, uiLanguage } from '.'
import { BROWSER_GAPS } from './browserGaps'

const own = BROWSER_GAPS[uiLanguage]

/** "05.06.2024", with options also "05 Jun 2024" or "Wed, 5 June 2024". */
export function formatDate(date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  const day = new Date(date)
  const format = new Intl.DateTimeFormat(formatLocale, options)
  if (!own) return format.format(day)
  return format.formatToParts(day).map(({ type, value }) => {
    if (type === 'weekday') return (options?.weekday === 'long' ? own.weekdays : own.weekdaysShort)[day.getDay()]
    if (type === 'month' && options?.month === 'long') return own.months[day.getMonth()]
    if (type === 'month' && options?.month === 'short') return own.monthsShort[day.getMonth()]
    return value
  }).join('')
}

/** January to December. */
export function monthNames(style: 'long' | 'short'): string[] {
  if (own) return style === 'long' ? own.months : own.monthsShort
  const format = new Intl.DateTimeFormat(uiLanguage, { month: style })
  return Array.from({ length: 12 }, (_, m) => format.format(new Date(2026, m, 1)))
}

/** Sunday to Saturday. */
export function weekdayNames(style: 'long' | 'short'): string[] {
  if (own) return style === 'long' ? own.weekdays : own.weekdaysShort
  const format = new Intl.DateTimeFormat(uiLanguage, { weekday: style })
  return Array.from({ length: 7 }, (_, d) => format.format(new Date(2026, 1, 1 + d))) // 1 February 2026 is a Sunday
}

/** "today", "yesterday", "2 months ago", "last year": the coarsest unit that fits. */
export function relativeDay(date: Date | string | number): string {
  const days = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 86_400_000))
  const [n, unit] = days < 7 ? [days, 'day'] as const
    : days < 30 ? [Math.round(days / 7), 'week'] as const
    : days < 365 ? [Math.round(days / 30), 'month'] as const
    : [Math.round(days / 365), 'year'] as const
  return own ? own.ago(n, unit) : new Intl.RelativeTimeFormat(uiLanguage, { numeric: 'auto' }).format(-n, unit)
}
