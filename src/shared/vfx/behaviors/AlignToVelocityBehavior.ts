import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

export class AlignToVelocityBehavior extends VfxBehaviorDef {
  readonly id = 'align_velocity'
  readonly label = 'Align to Velocity'
  readonly group = 'Rotation'
  readonly icon = 'Navigation'
  readonly description = 'Orients each particle sprite along its travel direction'
  readonly order = 60
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'offsetDeg', label: 'Angle Offset', min: -180, max: 180, step: 5, unit: '°', default: 0 }
  ]
  readonly defaultParams = { offsetDeg: 0 }

  apply(p: ParticleState, _dt: number, params: Record<string, unknown>): void {
    if (Math.abs(p.vx) > 0.01 || Math.abs(p.vy) > 0.01) {
      const off = typeof params.offsetDeg === 'number' ? (params.offsetDeg * Math.PI) / 180 : 0
      p.rotation = Math.atan2(p.vy, p.vx) + off
    }
  }
}

registerParticleBehavior(new AlignToVelocityBehavior(), 'builtin')
