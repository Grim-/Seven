import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class SpinBehavior implements ParticleBehavior {
  readonly kind = 'spin'
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const deg = typeof params.speedDeg === 'number' ? params.speedDeg : 90
    const dir = p.seed % 2 > 1 ? 1 : -1
    p.rotation += ((deg * Math.PI) / 180) * dir * dt
  }
}

registerParticleBehavior(new SpinBehavior())
