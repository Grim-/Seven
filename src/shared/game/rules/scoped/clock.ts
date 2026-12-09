import { dayPhaseFromSeconds } from '../../core'
import { registerConditionKind } from '../conditionKinds'

const hourOf = (seconds: number): number => Math.floor((((seconds % 86400) + 86400) % 86400) / 3600)

function inHours(hour: number, from: number, to: number): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to
}

registerConditionKind({
  kind: 'clock',
  label: 'Time of Day',
  description: 'World clock hour range and/or part of day (dawn, day, dusk, night).',
  sentence: () => [
    'part of day',
    { key: 'phase', spec: { kind: 'choice', choices: ['', 'dawn', 'day', 'dusk', 'night'], labels: { '': 'any' }, default: '', description: 'Part of day.' } },
    'from hour',
    { key: 'fromHour', spec: { kind: 'number', min: 0, max: 23, default: '', description: 'Start hour (0–23). Wraps past midnight.' } },
    'to hour',
    { key: 'toHour', spec: { kind: 'number', min: 0, max: 24, default: '', description: 'End hour (exclusive).' } }
  ],
  make: () => ({ type: 'clock', phase: 'night' }),
  explain: (d) => {
    const parts: string[] = []
    if (d.phase) parts.push(String(d.phase))
    if (d.fromHour !== undefined && d.toHour !== undefined) parts.push(`${d.fromHour}:00–${d.toHour}:00`)
    return parts.length ? `Time ${parts.join(', ')}` : 'Any time'
  },
  check: (def, ctx) => {
    const time = ctx.scope?.time
    if (time === undefined) return false
    if (def.phase && dayPhaseFromSeconds(time) !== def.phase) return false
    if (def.fromHour !== undefined && def.toHour !== undefined && !inHours(hourOf(time), Number(def.fromHour), Number(def.toHour))) return false
    return true
  }
})
