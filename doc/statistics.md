# Statistics

Open a ride and choose the **Stats** tab below the map. This page explains the numbers, and
which of them are measured and which are only estimated.

| Measured by your device | Worked out from it | Estimated |
|---|---|---|
| distance, speed, climb, heart rate, cadence, power (with a power meter) | moving time, average speed, VAM, steepest grade, zones, training load, best efforts | power without a power meter, calories, maximum heart rate from your age |

## Set up your profile first

Several numbers depend on you. Fill these in under **Settings → Profile**:

| Value | Used for | Without it |
|---|---|---|
| Weight | power, calories | 75 kg for power, no calories from heart rate |
| Date of birth and gender | maximum heart rate, calories | maximum heart rate 190, no calories from heart rate |
| Resting heart rate | zones, training load | zones from the maximum only, training load with 60 |
| Maximum heart rate, if you have measured it | zones, training load | estimated from your age |

The weight of the bike comes from **Settings → Gear** (without it: 9 kg). Your own weight is
stored with each ride on import, so older rides keep the weight you had then. FTP can be
entered but isn't used yet.

## Summary

**Moving time** counts only while you move faster than about 2 km/h. Pauses don't count, whether
your device recorded them or not. The tour list shows the time the *device* counted. That's often
longer, because without auto-pause the device counts traffic lights and stops, too.

**Average speed** is the distance divided by moving time, so it can be higher than on your
device.

## Climbing

**Ascent and descent** are the values from your device. Files without them, such as GPX, are
added up from the altitude. Ups and downs of up to 3 m are left out, because they are mostly
measuring errors.

**Max grade** is the steepest stretch of 100 m. Single peaks of a few metres are not shown.

**VAM** says how many metres you would climb in one hour, looking only at parts steeper than 3 %.

> Example: 300 m of climbing in 30 minutes on the pass is a VAM of 600 m/h.

Many hobby riders are between 400 and 900 m/h. VAM is good for comparing yourself on the same
climb, because the bike and the wind matter little there.

**Gradient distribution** (the coloured bar) shows how much of the distance was flat, uphill or
downhill.

## Heart rate

**Zones** show how long you rode at which effort:

| Zone | Share of maximum heart rate | Feels like |
|---|---|---|
| 1 Recovery | 50–60 % | very easy |
| 2 Aerobic | 60–70 % | easy, talking is no problem |
| 3 Tempo | 70–80 % | brisk |
| 4 Threshold | 80–90 % | hard, only short sentences |
| 5 VO2max | from 90 % | very hard, only for minutes |

If you enter your resting heart rate, the percentages apply to the range between resting and
maximum instead (Karvonen method). That fits most people better.

The maximum is estimated as 208 − 0.7 × age, for women as 206 − 0.88 × age. Individual people can
be 10 beats or more away from that. If you know your real value, enter it.

**Training load (TRIMP)** puts duration and effort into one number. An hour at a high heart rate
counts far more than an hour at an easy pace.

| TRIMP | Roughly |
|---|---|
| below 100 | easy or short |
| 100–250 | a solid ride |
| above 250 | long or hard, plan some rest |

Compare it only with your own rides.

**Aerobic decoupling** compares the second half of the ride with the first: how much more
heartbeat did you need for the same speed?

- around 0–5 %: your endurance held up
- clearly above: you got tired, it was hot, or you drank too little
- negative: the second half was easier, for example downhill or with the wind behind you

It only says something on rides with an even course. After a mountain pass, the descent decides
the number, not your fitness.

## Power

**With a power meter** you see the measured average and maximum in a section of their own.

**Estimated** power is worked out from speed, grade and weight, for bike rides only. TourGaze
doesn't know the wind, your position on the bike, drafting or the tyres. So:

| Value | How far to trust it |
|---|---|
| **Climbing >3%** | best, because on a climb weight and height decide |
| **Avg power** | rough |
| **Normalized (NP)** | rough |
| on the flat, in wind or in a group | may be far off |

**NP** (normalized power) weights hard phases more. A ride with many sprints is more tiring than
its average suggests, and NP shows that.

**Variability index** is NP divided by the average. Close to 1.0 means an even effort. The more it
goes up and down, the higher the number.

**Work (kJ)** is the energy that reached the pedals.

## Best efforts

Your highest average speed over 1, 5, 20 and 60 minutes. A break within that time counts, so
only efforts in one go get a good value. It is about speed, so a long descent can win.

## Calories: two different values

| Where | How | Good when |
|---|---|---|
| **Stats** tab, next to *Work* | from the estimated power: 1 kJ of work is about 1 kcal burned | there is no heart rate |
| **Raw** page of the ride | from the power meter; without one, from heart rate, weight, age and gender | you wore a heart-rate strap |

The two can differ clearly. The one on the **Raw** page is usually better, because it uses
something that was measured. It's worked out once, on import.

## Rides without times

Some files, such as planned routes, have no times. Then every point counts as one second, and
everything to do with time or speed means nothing.

## For those who want to know exactly

| Number | Method |
|---|---|
| Training load | Banister TRIMP: minutes × HRR × 0.64 × e^(1.92 × HRR), for women 0.86 and 1.67. HRR is the share of the range between resting and maximum heart rate |
| Maximum heart rate | Tanaka (208 − 0.7 × age), women Gulati (206 − 0.88 × age) |
| Estimated power | Martin et al. 1998 with rolling resistance 0.005, CdA 0.32 m², air density 1.225 kg/m³, drivetrain 97 %; grade over 30 m |
| NP | 30-second average, fourth power, mean, fourth root |
| Calories from heart rate | Keytel et al. 2005 |
| Pauses | gaps of more than 30 seconds without real movement |

The code is in [`useRideStats.ts`](../frontend/src/composables/useRideStats.ts),
[`useHrZones.ts`](../frontend/src/composables/useHrZones.ts) and
[`CalorieEstimator.java`](../server/src/main/java/io/github/tourgaze/service/CalorieEstimator.java).

---

[All pages](README.md) · Next: [Backup and encryption](backup.md)
