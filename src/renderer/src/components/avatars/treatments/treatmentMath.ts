import type { AvatarSignals } from '../signals'

export function treatmentDrive(reacts: number, s: AvatarSignals): number {
  const excited = Math.max(0, s.mood.energy * s.mood.strength) + (s.reaction ? 1 : 0)
  return 1 + reacts * excited
}

export function treatmentPulse(time: number, still: boolean, speed: number, depth: number): number {
  const wave = still || !speed ? 0.5 : 0.5 - 0.5 * Math.cos((time / 1000) * speed * Math.PI * 2)
  return 1 - depth * wave
}
