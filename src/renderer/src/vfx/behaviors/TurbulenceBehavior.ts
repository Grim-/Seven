import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class TurbulenceBehavior implements ParticleBehavior {
  readonly kind = 'turbulence'
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const strength = typeof params.strength === 'number' ? params.strength : 65
    const t = p.ageMs * 0.003 + p.seed
    p.vx += Math.cos(t * 2.3) * strength * dt
    p.vy += Math.sin(t * 1.9) * strength * dt
  }
}

registerParticleBehavior(new TurbulenceBehavior())
