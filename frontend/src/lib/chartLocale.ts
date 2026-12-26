import { registerLocale } from 'echarts/core'
import { monthNames, weekdayNames } from '@/i18n/dates'

registerLocale('ui', {
  time: {
    month: monthNames('long'),
    monthAbbr: monthNames('short'),
    dayOfWeek: weekdayNames('long'),
    dayOfWeekAbbr: weekdayNames('short'),
  },
} as Parameters<typeof registerLocale>[1])

/** For a chart with a time axis: month names in the language of the interface. */
export const chartInitOptions = { locale: 'ui' }
