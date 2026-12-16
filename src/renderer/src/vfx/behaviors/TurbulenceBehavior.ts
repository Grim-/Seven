import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class TurbulenceBehavior extends VfxBehaviorDef {
  readonly id = 'turbulence'
  readonly label = 'Turbulence'
  readonly group = 'Organic'
  readonly icon = 'Waves'
  readonly description = 'Chaotic swirl noise added to particle velocity'
  readonly order = 40
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'strength', label: 'Strength', min: 0, max: 400, step: 5, unit: 'px/s²', default: 65 }
  ]
  readonly defaultParams = { strength: 65 }

  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const strength = typeof params.strength === 'number' ? params.strength : 65
    const t = p.ageMs * 0.003 + p.seed
    p.vx += Math.cos(t * 2.3) * strength * dt
    p.vy += Math.sin(t * 1.9) * strength * dt
  }
}

registerParticleBehavior(new TurbulenceBehavior(), 'builtin')
