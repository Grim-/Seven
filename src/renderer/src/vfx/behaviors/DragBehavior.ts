import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class DragBehavior extends VfxBehaviorDef {
  readonly id = 'drag'
  readonly label = 'Air Drag'
  readonly group = 'Forces'
  readonly icon = 'Gauge'
  readonly description = 'Exponential velocity damping per frame (lower = heavier drag)'
  readonly order = 20
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'drag', label: 'Damping', min: 0.5, max: 1, step: 0.01, default: 0.94 }
  ]
  readonly defaultParams = { drag: 0.94 }

  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void {
    const drag = typeof params.drag === 'number' ? Math.max(0.5, Math.min(1, params.drag)) : 0.94
    const factor = Math.pow(drag, dt * 60)
    p.vx *= factor
    p.vy *= factor
  }
}

registerParticleBehavior(new DragBehavior(), 'builtin')
