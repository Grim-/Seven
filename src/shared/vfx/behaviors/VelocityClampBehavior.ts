import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

/** Clamps particle speed between minSpeed and maxSpeed (terminal velocity). */
export class VelocityClampBehavior extends VfxBehaviorDef {
  readonly id = 'velocity_clamp'
  readonly label = 'Velocity Clamp'
  readonly group = 'Forces'
  readonly icon = 'Gauge'
  readonly description = 'Clamps particle speed between minimum and terminal velocity (px/s)'
  readonly order = 22
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'minSpeed', label: 'Min Speed', min: 0, max: 1500, step: 10, unit: 'px/s', default: 0 },
    { kind: 'number', id: 'maxSpeed', label: 'Max Speed', min: 10, max: 2500, step: 10, unit: 'px/s', default: 320 }
  ]
  readonly defaultParams = { minSpeed: 0, maxSpeed: 320 }

  apply(p: ParticleState, _dt: number, params: Record<string, unknown>): void {
    const minS = typeof params.minSpeed === 'number' ? Math.max(0, params.minSpeed) : 0
    const maxS = typeof params.maxSpeed === 'number' ? Math.max(minS, params.maxSpeed) : 320
    const speed = Math.hypot(p.vx, p.vy)
    if (speed < 0.0001) return
    if (speed > maxS) {
      const k = maxS / speed
      p.vx *= k
      p.vy *= k
    } else if (minS > 0 && speed < minS) {
      const k = minS / speed
      p.vx *= k
      p.vy *= k
    }
  }
}

registerParticleBehavior(new VelocityClampBehavior(), 'builtin')
