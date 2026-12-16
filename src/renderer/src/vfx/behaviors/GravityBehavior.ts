import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class GravityBehavior extends VfxBehaviorDef {
  readonly id = 'gravity'
  readonly label = 'Gravity'
  readonly group = 'Forces'
  readonly icon = 'ArrowDown'
  readonly description = 'Constant directional acceleration (px/s²)'
  readonly order = 10
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'vec2',
      id: 'force',
      label: 'Gravity Force',
      keys: ['gx', 'gy'],
      labels: ['X', 'Y'],
      min: -800,
      max: 800,
      step: 10,
      unit: 'px/s²',
      linkable: false,
      default: [0, 180]
    }
  ]
  readonly defaultParams = { gx: 0, gy: 180 }

  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const gx = typeof params.gx === 'number' ? params.gx : 0
    const gy = typeof params.gy === 'number' ? params.gy : 180
    p.vx += gx * dt
    p.vy += gy * dt
  }
}

registerParticleBehavior(new GravityBehavior(), 'builtin')
