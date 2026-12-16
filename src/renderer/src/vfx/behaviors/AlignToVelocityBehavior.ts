import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class AlignToVelocityBehavior extends VfxBehaviorDef {
  readonly id = 'align_velocity'
  readonly label = 'Align to Velocity'
  readonly group = 'Rotation'
  readonly icon = 'Navigation'
  readonly description = 'Orients each particle sprite along its travel direction'
  readonly order = 60
  readonly params = []
  readonly defaultParams = {}

  apply(p: SimParticle): void {
    if (Math.abs(p.vx) > 0.01 || Math.abs(p.vy) > 0.01) {
      p.rotation = Math.atan2(p.vy, p.vx)
    }
  }
}

registerParticleBehavior(new AlignToVelocityBehavior(), 'builtin')
