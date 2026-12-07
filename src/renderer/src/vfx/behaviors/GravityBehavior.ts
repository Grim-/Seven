import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class GravityBehavior implements ParticleBehavior {
  readonly kind = 'gravity'
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const gx = typeof params.gx === 'number' ? params.gx : 0
    const gy = typeof params.gy === 'number' ? params.gy : 180
    p.vx += gx * dt
    p.vy += gy * dt
  }
}

registerParticleBehavior(new GravityBehavior())
