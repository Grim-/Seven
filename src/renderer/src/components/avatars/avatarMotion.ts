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

/**
 * How a picture avatar moves for its mood, scaled by the look's `motion` dial: high energy trembles (angry, glitched)
 * or bounces (laughing), warmth bobs, low energy slumps and sways slowly (sad), hostility throbs, and everyone
 * breathes; talking adds a quick pulse. Offsets are in canvas pixels relative to the avatar's size.
 */
export function avatarMotion(s: AvatarSignals, time: number, w: number, h: number, look: { motion: number; lean: number; tint: number }): AvatarMotion {
  const t = time / 1000
  const m = look.motion * (Math.min(w, h) < 40 ? 0.4 : 1)
  const unit = Math.min(w, h) / 64
  const energy = s.mood.energy * s.mood.strength
  const warmth = s.mood.warmth * s.mood.strength
  const lean = look.lean * unit
  const shake = Math.max(0, energy - 0.4) * 7 * m * unit
  const tremble = shake ? (Math.random() * 2 - 1) * shake : 0
  const bounce = Math.max(0, warmth) * (2 + Math.max(0, energy) * 4) * m * unit * Math.abs(Math.sin(t * (3 + Math.max(0, energy) * 4)))
  const slump = Math.max(0, -energy)
  const droop = slump * 4 * m * unit
  const sway = slump * 4 * m * unit * Math.sin(t * 0.9)
  const throb = Math.max(0, -warmth) * Math.max(0, energy) * 0.05 * m * Math.abs(Math.sin(t * 7))
  const breath = (0.02 + Math.max(0, energy) * 0.015) * m * Math.sin(t * (2 + Math.max(0, energy) * 2))
  return {
    ox: (s.gaze?.x ?? 0) * lean + sway + tremble,
    oy: (s.gaze?.y ?? 0) * lean - bounce + droop + (shake ? (Math.random() * 2 - 1) * shake : 0),
    scale: (1 + breath + throb - slump * 0.03 * m) * (1 + 0.05 * m * s.rate * Math.abs(Math.sin(t * 14))),
    grey: slump * 0.6,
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
