import type { AvatarMotionStyle } from '@shared/avatars/lookSettings'
import { moodRgb } from './moodColor'
import type { AvatarSignals } from './signals'

export interface AvatarMotion {
  ox: number
  oy: number
  scale: number
  grey: number
  tint: number
  rgb: number[]
}

export interface AvatarMotionLook {
  motion: number
  lean: number
  tint: number
  style?: string
  speed?: number
}

interface MotionDelta {
  ox: number
  oy: number
  scale: number
  grey: number
}

interface MotionCtx {
  t: number
  m: number
  unit: number
  energy: number
  warmth: number
  rate: number
  tint: number
}

const ZERO_DELTA: MotionDelta = { ox: 0, oy: 0, scale: 1, grey: 0 }

/** Smooth deterministic micro-oscillation driven directly by `t` so `motionSpeed` controls tempo cleanly. */
function shiverX(t: number): number {
  return Math.sin(t * 14.3) * 0.6 + Math.sin(t * 23.7) * 0.4
}

function shiverY(t: number): number {
  return Math.cos(t * 17.1) * 0.6 + Math.sin(t * 27.9) * 0.4
}

const STYLE_CALC: Record<AvatarMotionStyle, (c: MotionCtx) => MotionDelta> = {
  none: () => ZERO_DELTA,
  breathe: ({ t, m }) => ({
    ox: 0,
    oy: 0,
    scale: 1 + 0.014 * m * Math.sin(t * 1.6),
    grey: 0
  }),
  float: ({ t, m, unit }) => ({
    ox: 0,
    oy: -1.4 * m * unit * Math.sin(t * 1.4),
    scale: 1 + 0.006 * m * Math.sin(t * 1.4),
    grey: 0
  }),
  bounce: ({ t, m, unit }) => ({
    ox: 0,
    oy: -1.8 * m * unit * Math.abs(Math.sin(t * 2.6)),
    scale: 1 + 0.012 * m * Math.abs(Math.sin(t * 2.6)),
    grey: 0
  }),
  sway: ({ t, m, unit }) => ({
    ox: 1.5 * m * unit * Math.sin(t * 1.1),
    oy: 0.35 * m * unit * Math.cos(t * 2.2),
    scale: 1,
    grey: 0
  }),
  tremble: ({ t, m, unit }) => {
    const amp = 0.9 * m * unit
    return {
      ox: shiverX(t) * amp,
      oy: shiverY(t) * amp,
      scale: 1,
      grey: 0
    }
  },
  pulse: ({ t, m }) => ({
    ox: 0,
    oy: 0,
    scale: 1 + 0.024 * m * Math.abs(Math.sin(t * 3.0)),
    grey: 0
  }),
  auto: ({ t, m, unit, energy, warmth, rate, tint }) => {
    const shakeAmp = Math.max(0, energy - 0.45) * 1.2 * m * unit
    const bounce = Math.max(0, warmth) * (0.7 + Math.max(0, energy) * 0.9) * m * unit * Math.abs(Math.sin(t * (2.2 + Math.max(0, energy) * 1.4)))
    const slump = Math.max(0, -energy)
    const droop = slump * 1.2 * m * unit
    const sway = slump * 1.3 * m * unit * Math.sin(t * 0.85)
    const throb = Math.max(0, -warmth) * Math.max(0, energy) * 0.018 * m * Math.abs(Math.sin(t * 4.0))
    const breath = (0.01 + Math.max(0, energy) * 0.006) * m * Math.sin(t * (1.5 + Math.max(0, energy) * 0.8))
    const talkPulse = 0.016 * m * rate * Math.abs(Math.sin(t * 8.0))
    return {
      ox: sway + shiverX(t) * shakeAmp,
      oy: -bounce + droop + shiverY(t) * shakeAmp,
      scale: (1 + breath + throb - slump * 0.012 * m) * (1 + talkPulse),
      grey: tint > 0.01 ? slump * 0.5 * Math.min(1, tint * 2) : 0
    }
  }
}

/**
 * Computes live avatar motion for the active pose/state.
 * Respects explicit `motionStyle` (`none`, `breathe`, `float`, `bounce`, `sway`, `tremble`, `pulse`, or `auto`),
 * `motion` strength (`0..1`), and `motionSpeed` tempo (`0.1..3`) — smooth and deterministic across every style.
 */
export function avatarMotion(s: AvatarSignals, time: number, w: number, h: number, look: AvatarMotionLook): AvatarMotion {
  const speed = typeof look.speed === 'number' && Number.isFinite(look.speed) && look.speed > 0 ? look.speed : 1
  const t = (time / 1000) * speed
  const m = Math.max(0, look.motion) * (Math.min(w, h) < 40 ? 0.4 : 1)
  const unit = Math.min(w, h) / 64
  const energy = s.mood.energy * s.mood.strength
  const warmth = s.mood.warmth * s.mood.strength
  const lean = look.lean * unit
  const styleKey = (look.style && look.style in STYLE_CALC ? look.style : 'auto') as AvatarMotionStyle
  const delta = m > 0.001 && styleKey !== 'none'
    ? STYLE_CALC[styleKey]({ t, m, unit, energy, warmth, rate: s.rate, tint: look.tint })
    : ZERO_DELTA

  return {
    ox: (s.gaze?.x ?? 0) * lean + delta.ox,
    oy: (s.gaze?.y ?? 0) * lean + delta.oy,
    scale: delta.scale,
    grey: delta.grey,
    tint: look.tint * Math.min(1, Math.hypot(energy, warmth)),
    rgb: moodRgb(energy, warmth)
  }
}

export function breatheScale(time: number, breathe: number): number {
  return 1 + breathe * Math.sin((time / 1000) * 2)
}

export function pulseAlpha(time: number, pulse: number, flicker: number): number {
  const alpha = pulse ? 0.2 + ((Math.sin(time * 0.005 * pulse) + 1) / 2) * 0.8 : 1
  return flicker && Math.random() < flicker ? alpha * 0.25 : alpha
}
