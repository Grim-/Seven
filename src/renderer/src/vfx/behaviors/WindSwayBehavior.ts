import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class WindSwayBehavior implements ParticleBehavior {
  readonly kind = 'wind_sway'
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const amp = typeof params.amplitude === 'number' ? params.amplitude : 28
    const freq = typeof params.frequency === 'number' ? params.frequency : 1.6
    const t = p.ageMs * 0.001
    p.x += Math.sin(t * freq + p.seed) * amp * dt
  }
}

registerParticleBehavior(new WindSwayBehavior())
