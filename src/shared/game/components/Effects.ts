import { registerComponent } from '../core'
import { Action, type EffectLane } from './Action'

/** Internal-only runner wrapper for standalone effect piece lists; never attachable to objects or characters. */
export class Effects extends Action {
  static readonly type: string = 'effects'
  static readonly LABEL: string = 'Effects'
  static readonly ICON: string = 'Zap'
  static readonly DESCRIPTION: string = 'Internal runner host for standalone effect piece lists.'
  static readonly PARAMS = { id: { kind: 'text' as const, default: 'effects', description: 'Names the run for its dice seeds.' } }
  static readonly LANES: EffectLane[] = [{ event: 'OnUse', label: 'When it happens' }]

  canApply(): string {
    return 'Internal runner host only'
  }
}

registerComponent(Effects)
