/** One live particle as behaviours see and change it; the renderer pairs each with its sprite. */
export interface ParticleState {
  x: number
  y: number
  vx: number
  vy: number
  baseSize: number
  size: number
  rotation: number
  spinRad: number
  ageMs: number
  maxLifeMs: number
  alpha: number
  tint: number
  seed: number
}
