import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

/** Constant 2D force vector applied to particle velocity every frame. */
export class AccelerationBehavior extends VfxBehaviorDef {
  readonly id = 'acceleration'
  readonly label = 'Constant Force'
  readonly group = 'Forces'
  readonly icon = 'MoveRight'
  readonly description = 'Applies a constant 2D acceleration vector (px/s²) to particles'
  readonly order = 12
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'force', label: 'Force', labels: ['X', 'Y'], min: -1200, max: 1200, step: 10, unit: 'px/s²', default: [120, 0] }
  ]
  readonly defaultParams = { force: [120, 0] }

  apply(p: ParticleState, dt: number, params: Record<string, unknown>): void {
    const f = Array.isArray(params.force) ? params.force : [120, 0]
    const fx = typeof f[0] === 'number' ? f[0] : 0
    const fy = typeof f[1] === 'number' ? f[1] : 0
    p.vx += fx * dt
    p.vy += fy * dt
  }
}

registerParticleBehavior(new AccelerationBehavior(), 'builtin')
