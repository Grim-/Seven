import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class SpinBehavior extends VfxBehaviorDef {
  readonly id = 'spin'
  readonly label = 'Spin'
  readonly group = 'Rotation'
  readonly icon = 'RotateCw'
  readonly description = 'Continuous angular rotation (random clockwise/counter-clockwise)'
  readonly order = 50
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'speedDeg', label: 'Speed', min: 0, max: 720, step: 10, unit: '°/s', default: 90 }
  ]
  readonly defaultParams = { speedDeg: 90 }

  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const deg = typeof params.speedDeg === 'number' ? params.speedDeg : 90
    const dir = p.seed % 2 > 1 ? 1 : -1
    p.rotation += ((deg * Math.PI) / 180) * dir * dt
  }
}

registerParticleBehavior(new SpinBehavior(), 'builtin')
