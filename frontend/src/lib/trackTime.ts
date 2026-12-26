import { distanceM } from '@/lib/geo'

type TimedPoint = { lat: number; lon: number; t?: number | null }

/** Below this the rider stands still (≈ 2 km/h). */
export const MOVING_SPEED_MS = 0.6
/** While riding, devices leave at most this long between two points. */
export const MAX_STEP_S = 30

/**
 * Seconds that each point stands for: the time since the point before it.
 *
 * Devices don't record every second (many only when something changes), so the
 * number of points says nothing about time. A longer gap without real movement
 * is a pause (auto-pause, or the recording was stopped) and counts 0; with
 * movement it is lost reception and counts in full. For files without times
 * every point is one second.
 */
export function pointSeconds(points: readonly TimedPoint[]): Float64Array {
  const seconds = new Float64Array(points.length)
  if (!hasTimes(points)) return seconds.fill(1)
  for (let i = 1; i < points.length; i++) {
    const step = stepSeconds(points, i)
    const pause = step > MAX_STEP_S
      && distanceM(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon) / step < MOVING_SPEED_MS
    seconds[i] = pause ? 0 : step
  }
  return seconds
}

/** Seconds since the start at each point, pauses included. */
export function elapsedSeconds(points: readonly TimedPoint[]): Float64Array {
  const timed = hasTimes(points)
  const elapsed = new Float64Array(points.length)
  for (let i = 1; i < points.length; i++) elapsed[i] = elapsed[i - 1] + (timed ? stepSeconds(points, i) : 1)
  return elapsed
}

/** Seconds since the start at each point, without the pauses. */
export function rideClock(points: readonly TimedPoint[]): Float64Array {
  const seconds = pointSeconds(points)
  const clock = new Float64Array(points.length)
  for (let i = 1; i < points.length; i++) clock[i] = clock[i - 1] + seconds[i]
  return clock
}

/**
 * Position of `value` in an ascending list as index + fraction, so that values
 * between two points can be interpolated. Stays within the list.
 */
export function positionIn(ascending: Float64Array, value: number): number {
  let lo = 0, hi = ascending.length - 1
  if (hi < 0 || value <= ascending[0]) return 0
  if (value >= ascending[hi]) return hi
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ascending[mid] <= value) lo = mid
    else hi = mid
  }
  return lo + (value - ascending[lo]) / (ascending[hi] - ascending[lo])
}

function hasTimes(points: readonly TimedPoint[]): boolean {
  return points.length > 0 && points.every(p => p.t != null)
}

/** Clocks can jump back (GPS time correction); that is no time at all. */
function stepSeconds(points: readonly TimedPoint[], i: number): number {
  return Math.max(0, points[i].t! - points[i - 1].t!)
}
