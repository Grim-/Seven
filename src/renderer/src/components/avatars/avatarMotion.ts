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

export function avatarMotion(s: AvatarSignals, time: number, w: number, h: number, look: { motion: number; lean: number; tint: number }): AvatarMotion {
  const t = time / 1000
  const m = look.motion * (Math.min(w, h) < 40 ? 0.4 : 1)
  const unit = Math.min(w, h) / 64
  const energy = s.mood.energy * s.mood.strength
  const warmth = s.mood.warmth * s.mood.strength
  const shake = Math.max(0, energy - 0.5) * 4 * m * unit
  const bob = Math.max(0, warmth) * 2 * m * unit * Math.abs(Math.sin(t * 3))
  const droop = Math.max(0, -energy) * 3 * m * unit
  const lean = look.lean * unit
  return {
    ox: (s.gaze?.x ?? 0) * lean + (shake ? (Math.random() * 2 - 1) * shake : 0),
    oy: (s.gaze?.y ?? 0) * lean - bob + droop + (shake ? (Math.random() * 2 - 1) * shake : 0),
    scale: (1 + 0.015 * m * Math.sin(t * 2)) * (1 + 0.04 * m * s.rate * Math.abs(Math.sin(t * 14))),
    grey: Math.max(0, -energy) * 0.6,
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
