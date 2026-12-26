// Shared display formatters — one source instead of the same helpers copy-pasted
// into every view. (Genuinely one-off / divergent formats stay local to their
// component: sub-km distances, byte sizes, coordinates, HR-zone ranges, etc.)

import { formatLocale, tr, uiLanguage } from '@/i18n'

/** A number in the user's notation, "12.3" or "12,3"; without digits as precise as it is. Null → "—". */
export function fmtNum(v: number | null | undefined, digits?: number): string {
  if (v == null) return '—'
  return v.toLocaleString(formatLocale, { useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** "Jan" … "Dec" in the language of the interface. */
export function shortMonthNames(): string[] {
  const month = new Intl.DateTimeFormat(uiLanguage, { month: 'short' })
  return Array.from({ length: 12 }, (_, m) => month.format(new Date(2026, m, 1)))
}

/** Ride duration as hours+minutes: "1h 23m" / "23m" / "0m". Null → "—". */
export function fmtDuration(s: number | null | undefined): string {
  if (s == null) return '—'
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h > 0 ? tr('common.durationHM', { h, m }) : tr('common.durationM', { m })
}

/** Clock style: "h:mm:ss" (with hours) or "m:ss". Null → "—". */
export function fmtClock(sec: number | null | undefined): string {
  if (sec == null) return '—'
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60)
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`
}

/** Date + time, locale-aware: "05 Jun 2024, 14:30". Null → "—". */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(formatLocale, {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}
