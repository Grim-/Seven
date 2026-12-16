import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class WindSwayBehavior extends VfxBehaviorDef {
  readonly id = 'wind_sway'
  readonly label = 'Wind Sway'
  readonly group = 'Organic'
  readonly icon = 'Wind'
  readonly description = 'Sinusoidal horizontal drift (petals, snow, embers)'
  readonly order = 30
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'amplitude', label: 'Amplitude', min: 0, max: 200, step: 2, unit: 'px/s', default: 28 },
    { kind: 'number', id: 'frequency', label: 'Frequency', min: 0.1, max: 10, step: 0.1, unit: 'Hz', default: 1.6 }
  ]
  readonly defaultParams = { amplitude: 28, frequency: 1.6 }

  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const amp = typeof params.amplitude === 'number' ? params.amplitude : 28
    const freq = typeof params.frequency === 'number' ? params.frequency : 1.6
    const t = p.ageMs * 0.001
    p.x += Math.sin(t * freq + p.seed) * amp * dt
  }
}

registerParticleBehavior(new WindSwayBehavior(), 'builtin')
