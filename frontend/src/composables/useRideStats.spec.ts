import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import type { ActivitySummary, User } from '@/api/client'
import { distanceKm } from '@/lib/geo'
import { elapsedSeconds, pointSeconds, positionIn, rideClock } from '@/lib/trackTime'
import { computeZones, timeInZone } from './useHrZones'
import { useRideStats, type StatPoint } from './useRideStats'

type Point = Omit<StatPoint, 'distKm'> & { t: number | null }
const LAT_PER_M = 1 / 111_195

/**
 * An hour's ride, one point per second: 20 min flat at 10 m/s, 20 min up a 7 %
 * climb at 4 m/s, 20 min down again at 12 m/s with half a minute of sprint.
 */
function ride(): Point[] {
  const out: Point[] = []
  let m = 0, altM = 100
  for (let t = 0; t <= 3600; t++) {
    const speedMs = t <= 1200 ? 10 : t <= 2400 ? 4 : t > 3000 && t <= 3030 ? 18 : 12
    const grade = t <= 1200 ? 0 : t <= 2400 ? 0.07 : -0.03
    if (t > 0) { m += speedMs; altM += speedMs * grade }
    out.push({ lat: 47 + m * LAT_PER_M, lon: 11, altM: Math.round(altM * 10) / 10, speedMs, hr: t <= 1200 ? 120 : t <= 2400 ? 165 : 130, t })
  }
  return out
}
const every = (n: number, pts: Point[]) => pts.filter((_, i) => i % n === 0)
/** The device pauses at second `at` for `s` seconds; the rider stays where they are. */
const pauseAt = (at: number, s: number, pts: Point[]) => pts.map(p => ({ ...p, t: p.t! > at ? p.t! + s : p.t }))

const user = { weightKg: 75, restingHr: 50, maxHr: 185 } as User
function stats(pts: Point[], activity: Partial<ActivitySummary> = {}) {
  let km = 0
  const withDist = pts.map((p, i) => {
    if (i > 0) km += distanceKm(pts[i - 1].lat, pts[i - 1].lon, p.lat, p.lon)
    return { ...p, distKm: km }
  })
  return useRideStats(() => withDist, ref({ activityType: 'cycling', ...activity } as ActivitySummary), ref(user)).value
}

describe('ride statistics', () => {
  const each = stats(ride())

  it('gives the true values', () => {
    expect(each.movingTimeS).toBe(3600)
    expect(each.avgSpeedKmh).toBeCloseTo((1200 * 10 + 1200 * 4 + 1200 * 12 + 30 * 6) / 3600 * 3.6, 0)
    expect(each.ascentM).toBeGreaterThan(328)      // 336 m
    expect(each.ascentM).toBeLessThanOrEqual(336)
    expect(each.maxGradePct).toBeCloseTo(7, 0)
    expect(each.vamMh).toBeGreaterThan(970)        // 4 m/s × 7 % = 1008 m/h
    expect(each.vamMh).toBeLessThan(1020)
    expect(each.bestEfforts.map(b => b.label)).toEqual(['1 min', '5 min', '20 min', '60 min'])
    expect(each.bestEfforts[0].speedKmh).toBeCloseTo(15 * 3.6, 0)
  })

  it.each([2, 4, 7])('does not depend on the recording interval (%i s)', (n) => {
    const s = stats(every(n, ride()))
    for (const key of ['movingTimeS', 'avgSpeedKmh', 'ascentM', 'descentM', 'maxGradePct', 'vamMh', 'avgHr', 'trimp',
      'estAvgPowerW', 'estNpW', 'estClimbPowerW', 'workKj'] as const) {
      expect(Math.abs(s[key]! / each[key]! - 1), `${key}: ${s[key]} instead of ${each[key]}`).toBeLessThan(0.03)
    }
    expect(s.decouplingPct).toBeCloseTo(each.decouplingPct!, 0)
    s.gradeBuckets.forEach((b, i) => expect(b.pct).toBeCloseTo(each.gradeBuckets[i].pct, -0.5))
    s.bestEfforts.forEach((b, i) => expect(Math.abs(b.speedKmh! / each.bestEfforts[i].speedKmh! - 1)).toBeLessThan(0.03))
  })

  it('leaves a pause out', () => {
    const s = stats(pauseAt(2700, 5400, ride()))
    for (const key of ['movingTimeS', 'avgSpeedKmh', 'trimp', 'workKj', 'estNpW'] as const) {
      expect(Math.abs(s[key]! / each[key]! - 1), key).toBeLessThan(0.01)
    }
    expect(s.totalTimeS).toBe(9000)
    // 20 minutes with a break in the middle are no 20-minute effort.
    expect(s.bestEfforts[0].speedKmh).toBeCloseTo(each.bestEfforts[0].speedKmh!, 1)
    expect(s.bestEfforts[2].speedKmh!).toBeLessThan(each.bestEfforts[2].speedKmh! - 1)
  })

  it('counts lost reception as riding', () => {
    const s = stats(ride().filter(p => p.t! < 300 || p.t! > 500))
    expect(s.movingTimeS).toBe(3600)
    expect(s.avgSpeedKmh).toBeCloseTo(each.avgSpeedKmh!, 1)
    expect(s.bestEfforts[0].speedKmh).toBeCloseTo(each.bestEfforts[0].speedKmh!, 1)
  })

  it('shows the climb the device measured', () => {
    expect(stats(ride(), { elevationGainM: 301.4, elevationLossM: 290 })).toMatchObject({ ascentM: 301, descentM: 290 })
  })

  it('takes one second per point for files without times', () => {
    const s = stats(ride().map(p => ({ ...p, t: null })))
    expect(s.movingTimeS).toBe(3600)
    expect(s.trimp).toBe(each.trimp)
  })
})

describe('time in heart-rate zones', () => {
  const zones = computeZones(user)
  const total = (pts: Point[]) => timeInZone(pts, zones).reduce((a, b) => a + b, 0)

  it('counts seconds, not points', () => {
    expect(timeInZone(ride(), zones)).toEqual(timeInZone(every(4, ride()), zones))
    expect(total(every(4, ride()))).toBe(3600)
    expect(total(pauseAt(600, 5400, ride()))).toBeCloseTo(3600, -1)
    expect(total(ride().map(p => ({ ...p, t: null })))).toBe(3601)
  })
})

describe('track time', () => {
  const at = (t: number, m: number) => ({ lat: 47 + m * LAT_PER_M, lon: 11, t })

  it('tells pauses, lost reception and clock jumps apart', () => {
    const track = [at(0, 0), at(5, 50), at(605, 55), at(610, 100), at(910, 2100), at(900, 2110), at(903, 2140)]
    expect([...pointSeconds(track)]).toEqual([0, 5, 0, 5, 300, 0, 3])
    expect([...rideClock(track)]).toEqual([0, 5, 5, 10, 310, 310, 313])
    expect([...elapsedSeconds(track)]).toEqual([0, 5, 605, 610, 910, 910, 913])
  })
  it('finds the place between two points', () => {
    const clock = Float64Array.of(0, 5, 5, 10)
    expect([-1, 0, 2.5, 5, 7.5, 10, 99].map(s => positionIn(clock, s))).toEqual([0, 0, 0.5, 2, 2.5, 3, 3])
    expect(positionIn(new Float64Array(), 3)).toBe(0)
  })
})
