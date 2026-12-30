import { registerComponent, type GameEntity } from '../core'
import { Action, type EffectLane } from './Action'

/** Internal-only runner wrapper for standalone effect piece lists; never attachable to objects or characters. */
export class Effects extends Action {
  static readonly type: string = 'effects'
  static readonly LABEL: string = 'Effects'
  static readonly ICON: string = 'Zap'
  static readonly DESCRIPTION: string = 'Internal runner host for standalone effect piece lists.'
  static readonly PARAMS = { id: { kind: 'text' as const, default: 'effects', description: 'Names the run for its dice seeds.' } }
  static readonly LANES: EffectLane[] = [{ event: 'OnUse', label: 'When it happens' }]

  private running = false

  canApply(): true | string {
    return this.running || 'Internal runner host only'
  }

  /** Puts this run on whoever it comes from, the only way it is ever held; `entity.remove` takes it off again. */
  runOn(entity: GameEntity): void {
    this.running = true
    if (!entity.add(this)) throw new Error(`${entity.named} cannot run effects.`)
  }
}

registerComponent(Effects)
