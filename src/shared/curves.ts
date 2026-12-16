import type { VfxCurveStop } from './vfx/types'

/** Piecewise-linear value of a curve at `t` (flat beyond the first / last stop); `fallback` for an empty curve. */
export function sampleCurve(stops: readonly VfxCurveStop[] | undefined, t: number, fallback: number): number {
  if (!stops || !stops.length) return fallback
  if (t <= stops[0].t) return stops[0].value
  const last = stops[stops.length - 1]
  if (t >= last.t) return last.value
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i]
    const b = stops[i + 1]
    if (t >= a.t && t <= b.t) {
      const span = Math.max(0.0001, b.t - a.t)
      return a.value + ((t - a.t) / span) * (b.value - a.value)
    }
  }
  return fallback
}
