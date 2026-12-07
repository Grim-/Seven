import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, type ParticleBehavior } from './registry'

export class DragBehavior implements ParticleBehavior {
  readonly kind = 'drag'
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const drag = typeof params.drag === 'number' ? Math.max(0.5, Math.min(1, params.drag)) : 0.94
    const factor = Math.pow(drag, dt * 60)
    p.vx *= factor
    p.vy *= factor
  }
}

registerParticleBehavior(new DragBehavior())
