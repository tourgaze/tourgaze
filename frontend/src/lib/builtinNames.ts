// The server's own sports, ride events and gear types are data with an English name.
// Show them in the user's language, unless the user has given them another name.
import { tr, type TextKey } from '@/i18n'

type Named = { key?: string | null; name?: string | null }

const SPORTS: Record<string, { name: string; text: TextKey }> = {
  cycling: { name: 'Cycling', text: 'sports.cycling' },
  running: { name: 'Running', text: 'sports.running' },
  walking: { name: 'Walking', text: 'sports.walking' },
  hiking: { name: 'Hiking', text: 'sports.hiking' },
  swimming: { name: 'Swimming', text: 'sports.swimming' },
  inline_skating: { name: 'Inline skating', text: 'sports.inlineSkating' },
  generic: { name: 'Generic', text: 'sports.generic' },
}
const EVENTS: Record<string, { name: string; text: TextKey }> = {
  WEATHER_RAIN: { name: 'Rainfall', text: 'eventTypes.rainfall' },
  DRINK_BREAK: { name: 'Drink break', text: 'eventTypes.drinkBreak' },
  FOOD: { name: 'Food stop', text: 'eventTypes.foodStop' },
  PUNCTURE: { name: 'Puncture', text: 'eventTypes.puncture' },
  MECHANICAL: { name: 'Mechanical', text: 'eventTypes.mechanical' },
  VIEWPOINT: { name: 'Viewpoint', text: 'eventTypes.viewpoint' },
  PHOTO: { name: 'Photo', text: 'eventTypes.photo' },
  REST: { name: 'Rest', text: 'eventTypes.rest' },
}
const GEAR: Record<string, TextKey> = {
  bike: 'gearTypes.bike',
  shoes: 'gearTypes.shoes',
  wetsuit: 'gearTypes.wetsuit',
  other: 'gearTypes.other',
}

function shown(of: Named, builtin: Record<string, { name: string; text: TextKey }>): string {
  const own = of.key ? builtin[of.key] : undefined
  if (own && (!of.name || of.name === own.name)) return tr(own.text)
  return of.name || of.key || ''
}

export const sportName = (sport: Named): string => shown(sport, SPORTS)
export const eventTypeName = (type: Named): string => shown(type, EVENTS)
export const gearTypeName = (type: string): string => GEAR[type] ? tr(GEAR[type]) : type
