import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef, type BehaviorStepContext } from './registry'

export class VortexAttractorBehavior extends VfxBehaviorDef {
  readonly id = 'vortex_attractor'
  readonly label = 'Vortex / Attractor'
  readonly group = 'Forces'
  readonly icon = 'Orbit'
  readonly description = 'Radial pull/repel and tangential swirl around the origin (portals, charge-ups, whirlpools, shockwaves).'
  readonly order = 35
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'offset', label: 'Center Offset', labels: ['X', 'Y'], min: -400, max: 400, step: 4, unit: 'px', default: [0, 0] },
    {
      kind: 'number',
      id: 'pull',
      label: 'Radial Pull',
      min: -900,
      max: 900,
      step: 15,
      unit: 'px/s²',
      default: 260,
      hint: 'Positive pulls inward (implosion/charge-up); negative pushes outward (repel/shockwave).'
    },
    {
      kind: 'number',
      id: 'swirl',
      label: 'Swirl Force',
      min: -900,
      max: 900,
      step: 15,
      unit: 'px/s²',
      default: 220
    },
    {
      kind: 'number',
      id: 'radius',
      label: 'Field Radius',
      min: 20,
      max: 600,
      step: 10,
      unit: 'px',
      default: 220
    },
    {
      kind: 'number',
      id: 'killRadius',
      label: 'Core Absorb Radius',
      min: 0,
      max: 64,
      step: 2,
      unit: 'px',
      default: 8
    }
  ]
  readonly defaultParams = { offset: [0, 0], pull: 260, swirl: 220, radius: 220, killRadius: 8 }

  apply(p: ParticleState, dt: number, params: Record<string, unknown>, ctx?: BehaviorStepContext): void {
    const scale = ctx?.scale ?? 1
    const off = Array.isArray(params.offset) ? params.offset : [0, 0]
    const ox = (ctx?.origin.x ?? 0) + (typeof off[0] === 'number' ? off[0] : 0) * scale
    const oy = (ctx?.origin.y ?? 0) + (typeof off[1] === 'number' ? off[1] : 0) * scale
    const dx = ox - p.x
    const dy = oy - p.y
    const dist = Math.hypot(dx, dy)
    if (dist < 0.001) return

    const killR = (typeof params.killRadius === 'number' ? params.killRadius : 8) * scale
    if (killR > 0 && dist <= killR) {
      p.ageMs = p.maxLifeMs
      return
    }

    const maxR = Math.max(10, (typeof params.radius === 'number' ? params.radius : 220) * scale)
    if (dist > maxR) return

    const falloff = 1 - dist / maxR
    const nx = dx / dist
    const ny = dy / dist
    const tx = -ny
    const ty = nx

    const pull = (typeof params.pull === 'number' ? params.pull : 260) * scale * falloff
    const swirl = (typeof params.swirl === 'number' ? params.swirl : 220) * scale * falloff

    p.vx += (nx * pull + tx * swirl) * dt
    p.vy += (ny * pull + ty * swirl) * dt
  }
}

registerParticleBehavior(new VortexAttractorBehavior(), 'builtin')
