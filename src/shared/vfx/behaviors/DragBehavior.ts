import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class DragBehavior extends VfxBehaviorDef {
  readonly id = 'drag'
  readonly label = 'Air Drag'
  readonly group = 'Forces'
  readonly icon = 'Gauge'
  readonly description = 'Exponential per-axis velocity damping per frame (lower = heavier drag)'
  readonly order = 20
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'damping', label: 'Damping', labels: ['X', 'Y'], min: 0.5, max: 1, step: 0.01, default: [0.94, 0.94] }
  ]
  readonly defaultParams = { damping: [0.94, 0.94] }

  apply(p: ParticleState, dt: number, params: Record<string, unknown>): void {
    const raw = params.damping
    const legacy = typeof params.drag === 'number' ? params.drag : 0.94
    const dx = Math.max(0.5, Math.min(1, Array.isArray(raw) && typeof raw[0] === 'number' ? raw[0] : legacy))
    const dy = Math.max(0.5, Math.min(1, Array.isArray(raw) && typeof raw[1] === 'number' ? raw[1] : legacy))
    p.vx *= Math.pow(dx, dt * 60)
    p.vy *= Math.pow(dy, dt * 60)
  }
}

registerParticleBehavior(new DragBehavior(), 'builtin')
