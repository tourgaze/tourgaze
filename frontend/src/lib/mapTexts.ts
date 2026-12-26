import { tr } from '@/i18n'

/** The texts of MapLibre's own buttons, for the map's `locale` option. */
export function mapTexts(): Record<string, string> {
  return {
    'Map.Title': tr('map.title'),
    'NavigationControl.ZoomIn': tr('map.zoomIn'),
    'NavigationControl.ZoomOut': tr('map.zoomOut'),
    'NavigationControl.ResetBearing': tr('map.resetBearing'),
    'AttributionControl.ToggleAttribution': tr('map.toggleAttribution'),
  }
}
