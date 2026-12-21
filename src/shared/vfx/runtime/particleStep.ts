import type { BehaviorStepContext } from '../behaviors/registry'
import { resolveParticleBehavior } from '../behaviors/registry'
import type { ParticleState } from '../particle'
import type { VfxBehaviorDef, VfxLayerDef } from '../types'

function randRange(lo: number, hi: number, random: () => number): number {
  return lo + random() * Math.max(0, hi - lo)
}

/**
 * Computes initial particle velocity `[vx, vy]` by composing:
 * - Directional `velocity` (`vec2`, px/s)
 * - Per-axis random spread `velocityRandom` (`vec2`, ± px/s)
 * - Radial `speed` + `angle` (only when speed is non-zero; defaults to 0 when `velocity` is explicitly set without speed)
 */
export function computeSpawnVelocity(
  def: Pick<VfxLayerDef, 'velocity' | 'velocityRandom' | 'speedMin' | 'speedMax' | 'angleMinDeg' | 'angleMaxDeg'>,
  scale: number,
  random: () => number = Math.random
): { vx: number; vy: number } {
  const hasVecVel = Boolean(def.velocity || def.velocityRandom)
  const hasExplicitSpeed = def.speedMin !== undefined || def.speedMax !== undefined

  let vx = (def.velocity?.[0] ?? 0) * scale
  let vy = (def.velocity?.[1] ?? 0) * scale

  if (def.velocityRandom) {
    vx += (random() * 2 - 1) * def.velocityRandom[0] * scale
    vy += (random() * 2 - 1) * def.velocityRandom[1] * scale
  }

  if (hasExplicitSpeed || !hasVecVel) {
    const speedMin = def.speedMin ?? (hasVecVel ? 0 : 40)
    const speedMax = def.speedMax ?? (hasVecVel ? 0 : 140)
    if (speedMin !== 0 || speedMax !== 0) {
      const angleMin = def.angleMinDeg ?? 0
      const angleMax = def.angleMaxDeg ?? 360
      const angleRad = (randRange(angleMin, angleMax, random) * Math.PI) / 180
      const speed = randRange(speedMin, speedMax, random) * scale
      vx += Math.cos(angleRad) * speed
      vy += Math.sin(angleRad) * speed
    }
  }

  return { vx, vy }
}

export type ParticlePhysicsDef = Pick<
  VfxLayerDef,
  | 'gravity'
  | 'drag'
  | 'wind'
  | 'turbulence'
  | 'spinDeg'
  | 'alignToVelocity'
  | 'vortex'
  | 'vortexRadius'
  | 'vortexKillRadius'
  | 'bounceY'
  | 'bounceRestitution'
>

/**
 * Advances one particle's kinematics by `dt` seconds directly from typed Vector2/Float/Bool emitter fields
 * (plus any external extension behaviors if present).
 */
export function stepParticlePhysics(
  p: ParticleState,
  dt: number,
  def: ParticlePhysicsDef,
  behaviors: readonly VfxBehaviorDef[],
  stepCtx?: BehaviorStepContext
): void {
  const scale = stepCtx?.scale ?? 1

  // 1. Constant gravity [gx, gy]
  if (def.gravity && (def.gravity[0] !== 0 || def.gravity[1] !== 0)) {
    p.vx += def.gravity[0] * scale * dt
    p.vy += def.gravity[1] * scale * dt
  }

  // 2. Wind field [wx, wy] with gentle organic sinusoidal sway
  if (def.wind && (def.wind[0] !== 0 || def.wind[1] !== 0)) {
    const t = p.ageMs * 0.001
    const sway = 0.65 + 0.35 * Math.sin(t * 2.1 + p.seed)
    p.vx += def.wind[0] * scale * sway * dt
    p.vy += def.wind[1] * scale * sway * dt
  }

  // 3. 2D Turbulence [tx, ty]
  if (def.turbulence && (def.turbulence[0] !== 0 || def.turbulence[1] !== 0)) {
    const t = p.ageMs * 0.0024 + p.seed
    p.vx += Math.cos(t * 2.3) * def.turbulence[0] * scale * dt
    p.vy += Math.sin(t * 1.9) * def.turbulence[1] * scale * dt
  }

  // 4. Radial Vortex [pull, swirl]
  if (def.vortex && (def.vortex[0] !== 0 || def.vortex[1] !== 0)) {
    const ox = stepCtx?.origin.x ?? 0
    const oy = stepCtx?.origin.y ?? 0
    const dx = ox - p.x
    const dy = oy - p.y
    const dist = Math.hypot(dx, dy)
    if (dist > 0.001) {
      const killR = (def.vortexKillRadius ?? 0) * scale
      if (killR > 0 && dist <= killR) {
        p.ageMs = p.maxLifeMs
        return
      }
      const maxR = Math.max(10, (def.vortexRadius ?? 220) * scale)
      if (dist <= maxR) {
        const falloff = 1 - dist / maxR
        const nx = dx / dist
        const ny = dy / dist
        const tx = -ny
        const ty = nx
        const pull = def.vortex[0] * scale * falloff
        const swirl = def.vortex[1] * scale * falloff
        p.vx += (nx * pull + tx * swirl) * dt
        p.vy += (ny * pull + ty * swirl) * dt
      }
    }
  }

  // 5. Air drag (0..0.99)
  if (def.drag !== undefined && def.drag > 0) {
    const clamped = Math.max(0, Math.min(0.99, def.drag))
    const factor = Math.pow(1 - clamped, dt * 60)
    p.vx *= factor
    p.vy *= factor
  }

  // 6. Integrate position
  p.x += p.vx * dt
  p.y += p.vy * dt

  // 7. Optional floor bounce plane relative to origin
  if (def.bounceY !== undefined && def.bounceY !== 0) {
    const floorY = (stepCtx?.origin.y ?? 0) + def.bounceY * scale
    if (p.y > floorY && p.vy > 0) {
      p.y = floorY
      const rest = Math.max(0, Math.min(1.1, def.bounceRestitution ?? 0.55))
      p.vy = -p.vy * rest
      p.vx *= 0.85
    }
  }

  // 8. Rotation (Align to Velocity or Spin)
  if (def.alignToVelocity) {
    if (Math.abs(p.vx) > 0.01 || Math.abs(p.vy) > 0.01) {
      p.rotation = Math.atan2(p.vy, p.vx)
    }
  } else if (def.spinDeg !== undefined && def.spinDeg !== 0) {
    const dir = p.seed % 2 > 1 ? 1 : -1
    p.rotation += ((def.spinDeg * Math.PI) / 180) * dir * dt
  }

  // 9. Any custom extension behaviors
  for (const bDef of behaviors) {
    resolveParticleBehavior(bDef.kind)?.apply(p, dt, bDef.params, stepCtx)
  }
}
