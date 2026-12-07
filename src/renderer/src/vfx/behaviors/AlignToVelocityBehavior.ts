import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class AlignToVelocityBehavior implements ParticleBehavior {
  readonly kind = 'align_velocity'
  apply(p: SimParticle): void {
    if (Math.abs(p.vx) > 0.01 || Math.abs(p.vy) > 0.01) {
      p.rotation = Math.atan2(p.vy, p.vx)
    }
  }
}

registerParticleBehavior(new AlignToVelocityBehavior())
