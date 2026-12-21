import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class TurbulenceBehavior extends VfxBehaviorDef {
  readonly id = 'turbulence'
  readonly label = 'Turbulence'
  readonly group = 'Organic'
  readonly icon = 'Waves'
  readonly description = 'Chaotic 2D swirl noise added to particle velocity'
  readonly order = 40
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'strength', label: 'Strength', labels: ['X', 'Y'], min: 0, max: 400, step: 5, unit: 'px/s²', default: [65, 65] },
    { kind: 'number', id: 'frequency', label: 'Frequency', min: 0.1, max: 12, step: 0.1, unit: 'Hz', default: 2.2 }
  ]
  readonly defaultParams = { strength: [65, 65], frequency: 2.2 }

  apply(p: ParticleState, dt: number, params: Record<string, unknown>): void {
    const rawS = params.strength
    const sx = Array.isArray(rawS) && typeof rawS[0] === 'number' ? rawS[0] : typeof rawS === 'number' ? rawS : 65
    const sy = Array.isArray(rawS) && typeof rawS[1] === 'number' ? rawS[1] : typeof rawS === 'number' ? rawS : 65
    const freq = typeof params.frequency === 'number' ? params.frequency : 2.2
    const t = p.ageMs * 0.001 * freq + p.seed
    p.vx += Math.cos(t * 2.3) * sx * dt
    p.vy += Math.sin(t * 1.9) * sy * dt
  }
}

registerParticleBehavior(new TurbulenceBehavior(), 'builtin')
