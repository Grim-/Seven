import type { TimeDef } from './catalog'
export interface ClockConfig {
  hourSeconds: number
  hoursPerDay: number
}

export interface ClockState {
  time: number
}

export interface Calendar {
  day: number
  hour: number
  minute: number
  daylight: number
}

export class GameClock {
  time = 0

  constructor(readonly config: ClockConfig) {}

  get daySeconds(): number {
    return this.config.hourSeconds * this.config.hoursPerDay
  }

  advance(seconds: number): void {
    if (seconds > 0) this.time += seconds
  }

  calendar(): Calendar {
    const day = this.daySeconds
    const hour = this.config.hourSeconds
    const inDay = this.time % day
    const dayPart = inDay / day
    return {
      day: Math.floor(this.time / day) + 1,
      hour: Math.floor(inDay / hour),
      minute: Math.floor((inDay % hour) / (hour / 60)),
      daylight: Math.max(0, Math.sin((dayPart - 0.25) * Math.PI * 2) * 0.5 + 0.5)
    }
  }

  toJSON(): ClockState {
    return { time: this.time }
  }

  fromJSON(state: Partial<ClockState>): void {
    this.time = state.time ?? 0
  }
}

export function dawnsBetween(config: ClockConfig, dawnHour: number, from: number, to: number): number {
  const day = config.hourSeconds * config.hoursPerDay
  const dawn = dawnHour * config.hourSeconds
  return Math.max(0, Math.floor((to - dawn) / day) - Math.floor((from - dawn) / day))
}

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night'

/** A clock's day: its length, and the hour each part of it starts. */
export interface DayParts {
  hourSeconds: number
  hoursPerDay: number
  dawnHour: number
  dayHour: number
  duskHour: number
  nightHour: number
}

export const dayPartsOf = (t: TimeDef): DayParts => ({ ...t.clock, dawnHour: t.dawnHour, dayHour: t.dayHour, duskHour: t.duskHour, nightHour: t.nightHour })

/** The hour of the clock's day a world time falls in. */
export function hourOfDay(seconds: number, d: DayParts): number {
  const day = d.hourSeconds * d.hoursPerDay
  return Math.floor((((seconds % day) + day) % day) / d.hourSeconds)
}

/** Part of day for a world time: the part whose start hour was the last one reached. */
export function dayPhaseFromSeconds(seconds: number, d: DayParts): DayPhase {
  const hour = hourOfDay(seconds, d)
  const starts: [DayPhase, number][] = [
    ['dawn', d.dawnHour],
    ['day', d.dayHour],
    ['dusk', d.duskHour],
    ['night', d.nightHour]
  ]
  starts.sort((a, b) => a[1] - b[1])
  let phase = starts[starts.length - 1][0]
  for (const [p, start] of starts) if (hour >= start) phase = p
  return phase
}
