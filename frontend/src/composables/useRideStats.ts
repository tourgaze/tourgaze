import { computed, type Ref } from 'vue'
import type { ActivitySummary, User } from '@/api/client'
import { estimateMaxHr } from '@/composables/useHrZones'
import { tr } from '@/i18n'
import { elapsedSeconds, MAX_STEP_S, MOVING_SPEED_MS, pointSeconds, positionIn } from '@/lib/trackTime'

/**
 * Ride analytics computed client-side from the full-res track. Every point is
 * weighted with the time it stands for (see lib/trackTime), so the numbers don't
 * depend on how often the device recorded. Everything is best-effort and
 * degrades gracefully when a channel (HR, speed, altitude) is missing.
 * doc/statistics.md explains the numbers to users: keep it in step.
 */

export type StatPoint = { lat: number; lon: number; altM: number | null; hr: number | null; speedMs: number | null; distKm: number; t?: number | null }

export type BestEffort = { label: string; seconds: number; speedKmh: number | null }
export type GradeBucket = { label: string; color: string; meters: number; pct: number }

export type RideStats = {
  hasData: boolean
  isCycling: boolean
  distanceKm: number
  movingTimeS: number
  totalTimeS: number
  avgSpeedKmh: number | null
  maxSpeedKmh: number | null
  ascentM: number
  descentM: number
  maxGradePct: number | null      // steepest 100 m
  vamMh: number | null            // climbing rate, m/h, over climbing time
  avgHr: number | null
  maxHr: number | null
  trimp: number | null            // Banister training-impulse training load
  decouplingPct: number | null    // aerobic decoupling (HR:pace drift)
  avgCadence: number | null       // measured (cadence sensor)
  maxCadence: number | null
  measuredAvgPowerW: number | null // measured (power meter) — distinct from the estimate
  measuredMaxPowerW: number | null
  estAvgPowerW: number | null     // cycling only
  estNpW: number | null           // normalized power
  estClimbPowerW: number | null   // avg estimated power on climbs (>3%) — most reliable estimate
  variabilityIndex: number | null // NP / avg
  workKj: number | null
  calories: number | null
  bestEfforts: BestEffort[]
  gradeBuckets: GradeBucket[]
}

// Climb counts once the altitude has moved this far from the last turning point,
// like GpxParser on the server. Comparing neighbouring points instead would drop
// every steady climb: at one point per second it rises well below a metre.
const ASCENT_BAND_M = 3
const CLIMB_GRADE = 0.03           // steeper than this counts as climbing
// Cycling power model constants (road bike, hoods). Rough but consistent.
const CRR = 0.005, RHO = 1.225, CDA = 0.32, G = 9.81, DRIVE_EFF = 0.97
// Grade is measured over a rolling horizontal window (not a single step) so
// GPS/baro altitude jitter doesn't make climbing power spike, and clamped to a
// sane bound (a single noisy point otherwise injects an extreme gravity term that
// NP's 4th-power weighting then over-amplifies). 30 m smooths noise while still
// resolving real pitch changes; the steepest grade shown needs 100 m, because a
// maximum picks out the worst noise.
const GRADE_WIN_M = 30
const MAX_GRADE_WIN_M = 100
const MAX_GRADE = 0.35

const GRADE_BANDS: { label: string; color: string; lo: number; hi: number }[] = [
  { label: `↓ ${tr('stats.steep')}`,  color: '#1d4ed8', lo: -Infinity, hi: -6 },
  { label: '↓',        color: '#3b82f6', lo: -6, hi: -2 },
  { label: tr('stats.flat'),    color: '#9ca3af', lo: -2, hi: 2 },
  { label: '↑',        color: '#10b981', lo: 2, hi: 6 },
  { label: '↑↑',       color: '#f59e0b', lo: 6, hi: 10 },
  { label: `↑ ${tr('stats.steep')}`,  color: '#ef4444', lo: 10, hi: Infinity },
]

/** Device-measured cadence/power straight off the activity (no derivation). */
function measuredChannels(a: ActivitySummary | null) {
  return {
    avgCadence: a?.avgCadence ?? null,
    maxCadence: a?.maxCadence ?? null,
    measuredAvgPowerW: a?.avgPowerW ?? null,
    measuredMaxPowerW: a?.maxPowerW ?? null,
  }
}

/** Grade over the last `windowM` metres at each point; null where there is no altitude or distance. */
function windowGrades(pts: StatPoint[], windowM: number, minM: number): (number | null)[] {
  let from = 0
  return pts.map((p, i) => {
    while (from < i - 1 && (p.distKm - pts[from + 1].distKm) * 1000 >= windowM) from++
    const m = (p.distKm - pts[from].distKm) * 1000
    const altM = pts[from].altM
    return i > 0 && m > minM && p.altM != null && altM != null ? (p.altM - altM) / m : null
  })
}

/** Nominal bike mass (kg) used when the ride's gear has no recorded weight. */
const DEFAULT_BIKE_KG = 9

export function useRideStats(
  points: () => StatPoint[],
  activity: Ref<ActivitySummary | null>,
  user: Ref<User | null | undefined>,
  gearWeightKg?: () => number | null | undefined,
) {
  return computed<RideStats>(() => {
    const pts = points()
    const empty: RideStats = {
      hasData: false, isCycling: false, distanceKm: 0, movingTimeS: 0, totalTimeS: 0,
      avgSpeedKmh: null, maxSpeedKmh: null, ascentM: 0, descentM: 0, maxGradePct: null, vamMh: null,
      avgHr: null, maxHr: null, trimp: null, decouplingPct: null,
      avgCadence: null, maxCadence: null, measuredAvgPowerW: null, measuredMaxPowerW: null,
      estAvgPowerW: null, estNpW: null, estClimbPowerW: null, variabilityIndex: null, workKj: null, calories: null,
      bestEfforts: [], gradeBuckets: [],
    }
    if (!pts || pts.length < 2) return { ...empty, ...measuredChannels(activity.value) }

    const n = pts.length
    const isCycling = (activity.value?.activityType ?? '') === 'cycling'
    // System mass = rider body weight (at ride time, else profile) + the gear's
    // own weight; fall back to a nominal bike when the gear weight is unknown.
    const bodyKg = activity.value?.weightKg ?? user.value?.weightKg ?? 75
    const mass = bodyKg + (gearWeightKg?.() ?? DEFAULT_BIKE_KG)

    const seconds = pointSeconds(pts)
    const grades = windowGrades(pts, GRADE_WIN_M, 1)
    let recorded = 0
    for (let i = 1; i < n; i++) recorded += seconds[i]

    let ascent = 0, descent = 0, turnAlt: number | null = null
    let movingSeconds = 0, movingM = 0, maxSpeedMs = 0
    let hrSum = 0, hrSeconds = 0, hrMax = 0
    let trimp = 0
    let workJ = 0
    // Climbing: averages over the time spent on grades above 3%. On a climb the
    // power estimate is dominated by the well-known gravity term and barely
    // touched by the fixed-CdA aero guess, so it's the most reliable power number
    // the model produces — surfaced separately for that reason.
    let climbSeconds = 0, climbM = 0, climbWorkJ = 0
    const power = new Float64Array(n)
    // Decoupling accumulators (HR and speed over each half of the ride).
    let hr1 = 0, sp1 = 0, c1 = 0, hr2 = 0, sp2 = 0, c2 = 0
    let clock = 0

    const maxHrEst = estimateMaxHr(user.value)
    const restHr = user.value?.restingHr ?? 60
    const female = user.value?.gender === 'female'

    for (const p of pts) {
      if (p.altM == null) continue
      const climb: number = turnAlt == null ? 0 : p.altM - turnAlt
      if (climb > ASCENT_BAND_M) ascent += climb
      else if (climb < -ASCENT_BAND_M) descent -= climb
      else if (turnAlt != null) continue
      turnAlt = p.altM
    }

    for (let i = 1; i < n; i++) {
      const p = pts[i], prev = pts[i - 1]
      const dt = seconds[i]
      if (dt === 0) continue                       // a pause
      clock += dt
      const horizM = (p.distKm - prev.distKm) * 1000
      const v = p.speedMs != null && dt <= MAX_STEP_S ? p.speedMs : horizM / dt   // m/s
      if (v > maxSpeedMs) maxSpeedMs = v
      const moving = v >= MOVING_SPEED_MS
      if (moving) { movingSeconds += dt; movingM += horizM }

      // Estimated cycling power.
      const grade = Math.max(-MAX_GRADE, Math.min(MAX_GRADE, grades[i] ?? 0))
      const pw = (CRR * mass * G * v) + (0.5 * RHO * CDA * v * v * v) + (mass * G * grade * v)
      const pClamped = Math.max(0, pw) / DRIVE_EFF
      power[i] = pClamped
      if (moving) workJ += pClamped * dt
      if (moving && grade > CLIMB_GRADE) {
        climbSeconds += dt
        climbM += grade * v * dt
        climbWorkJ += pClamped * dt
      }

      // Heart-rate training load (Banister TRIMP) + decoupling halves.
      if (p.hr != null) {
        hrSum += p.hr * dt; hrSeconds += dt; if (p.hr > hrMax) hrMax = p.hr
        const hrr = Math.min(1, Math.max(0, (p.hr - restHr) / Math.max(1, maxHrEst - restHr)))
        const k = female ? 1.67 : 1.92
        const weight = female ? 0.86 : 0.64
        trimp += (dt / 60) * hrr * weight * Math.exp(k * hrr)
        if (moving) {
          if (clock < recorded / 2) { hr1 += p.hr * dt; sp1 += v * dt; c1 += dt }
          else { hr2 += p.hr * dt; sp2 += v * dt; c2 += dt }
        }
      }
    }

    const distanceKm = pts[n - 1].distKm
    const avgSpeedKmh = movingSeconds > 0 ? (movingM / movingSeconds) * 3.6 : null

    // Best efforts: max distance covered in any window of T seconds → speed.
    // A pause inside the window counts, so only a real effort gets a good value.
    const elapsed = elapsedSeconds(pts)
    const distAt = (second: number) => {
      const pos = positionIn(elapsed, second), i = Math.floor(pos)
      return pts[i].distKm + (i + 1 < n ? (pts[i + 1].distKm - pts[i].distKm) * (pos - i) : 0)
    }
    const windows: { label: string; s: number }[] = [
      { label: '1 min', s: 60 }, { label: '5 min', s: 300 },
      { label: '20 min', s: 1200 }, { label: '60 min', s: 3600 },
    ]
    const bestEfforts: BestEffort[] = windows
      .filter(w => w.s <= recorded)
      .map(w => {
        let best = 0
        for (let i = 1; i < n; i++) {
          if (elapsed[i] < w.s) continue
          const d = pts[i].distKm - distAt(elapsed[i] - w.s)
          if (d > best) best = d
        }
        return { label: w.label, seconds: w.s, speedKmh: best > 0 ? best / (w.s / 3600) : null }
      })

    // Normalized power: 30s rolling mean, then 4th-power mean, on one value per second.
    let estAvgPowerW: number | null = null, estNpW: number | null = null, vi: number | null = null
    let estClimbPowerW: number | null = null
    if (isCycling && climbSeconds > 60) estClimbPowerW = Math.round(climbWorkJ / climbSeconds)
    if (isCycling && movingSeconds > 0) {
      estAvgPowerW = workJ / movingSeconds
      const win = 30
      const perSecond: number[] = []
      let second = 0
      for (let i = 1; i < n; i++) {
        second += seconds[i]
        while (perSecond.length < Math.round(second)) perSecond.push(power[i])
      }
      let rollSum = 0, fourthSum = 0, cnt = 0
      for (let i = 0; i < perSecond.length; i++) {
        rollSum += perSecond[i]
        if (i >= win) rollSum -= perSecond[i - win]
        if (i >= win - 1) { const avg = rollSum / win; fourthSum += avg ** 4; cnt++ }
      }
      estNpW = cnt > 0 ? Math.round((fourthSum / cnt) ** 0.25) : null
      estAvgPowerW = Math.round(estAvgPowerW)
      vi = estNpW && estAvgPowerW ? +(estNpW / estAvgPowerW).toFixed(2) : null
    }

    // Aerobic decoupling: (HR/pace) second half vs first half.
    let decouplingPct: number | null = null
    if (c1 > 30 && c2 > 30) {
      const r1 = (hr1 / c1) / (sp1 / c1)
      const r2 = (hr2 / c2) / (sp2 / c2)
      if (r1 > 0) decouplingPct = +(((r2 - r1) / r1) * 100).toFixed(1)
    }

    // Gradient distribution by distance.
    const bandMeters = GRADE_BANDS.map(() => 0)
    for (let i = 1; i < n; i++) {
      const horizM = (pts[i].distKm - pts[i - 1].distKm) * 1000
      const grade = grades[i]
      if (seconds[i] === 0 || horizM <= 0.3 || grade == null) continue
      const bi = GRADE_BANDS.findIndex(b => grade * 100 >= b.lo && grade * 100 < b.hi)
      if (bi >= 0) bandMeters[bi] += horizM
    }
    const totalBandM = bandMeters.reduce((a, b) => a + b, 0) || 1
    const gradeBuckets: GradeBucket[] = GRADE_BANDS.map((b, i) => ({
      label: b.label, color: b.color, meters: bandMeters[i], pct: (bandMeters[i] / totalBandM) * 100,
    }))

    // Steepest 100 m; more than 35% is a measuring error.
    let maxGrade = -Infinity
    windowGrades(pts, MAX_GRADE_WIN_M, MAX_GRADE_WIN_M - 1).forEach((g, i) => {
      if (g != null && seconds[i] > 0 && g > maxGrade && g < MAX_GRADE) maxGrade = g
    })

    const workKj = isCycling ? Math.round(workJ / 1000) : null

    return {
      hasData: true,
      isCycling,
      distanceKm: +distanceKm.toFixed(2),
      movingTimeS: Math.round(movingSeconds),
      totalTimeS: Math.round(elapsed[n - 1]),
      avgSpeedKmh: avgSpeedKmh != null ? +avgSpeedKmh.toFixed(1) : null,
      maxSpeedKmh: maxSpeedMs > 0 ? +(maxSpeedMs * 3.6).toFixed(1) : null,
      // What the device measured (barometer) beats working it out again.
      ascentM: Math.round(activity.value?.elevationGainM ?? ascent),
      descentM: Math.round(activity.value?.elevationLossM ?? descent),
      maxGradePct: maxGrade > -Infinity ? +(maxGrade * 100).toFixed(1) : null,
      vamMh: climbSeconds > 60 ? Math.round(climbM / (climbSeconds / 3600)) : null,
      avgHr: hrSeconds > 0 ? Math.round(hrSum / hrSeconds) : null,
      maxHr: hrMax > 0 ? hrMax : (activity.value?.maxHr ?? null),
      trimp: trimp > 0 ? Math.round(trimp) : null,
      decouplingPct,
      ...measuredChannels(activity.value),
      estAvgPowerW,
      estNpW,
      estClimbPowerW,
      variabilityIndex: vi,
      workKj,
      calories: workKj != null ? workKj : null,   // ~1 kcal per kJ (human efficiency cancels)
      bestEfforts,
      gradeBuckets,
    }
  })
}
