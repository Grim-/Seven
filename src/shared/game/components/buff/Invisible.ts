import { CONDITIONS, type EffectGroup } from '../../effectGroups'
import { registerComponent, type TooltipRow } from '../../core'
import { BuffPiece } from '../Buffs'

export class Invisible extends BuffPiece {
  static readonly type: string = 'buff.invisible'
  static readonly DESCRIPTION: string = 'Makes this entity or map object hidden from visibility checks while active.'
  static readonly PARAMS = {
    note: { kind: 'text' as const, default: '', description: 'What the invisibility is, told to agents and shown on the buff.' }
  }
  static readonly SENTENCE: string = 'Turn invisible'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'EyeOff'

  isInvisible(): boolean {
    return this.isHostActive
  }

  tooltipRows(): TooltipRow[] {
    const note = String(this.params.note ?? '').trim()
    return note ? [{ label: 'Note', value: note }] : []
  }
}

registerComponent(Invisible)
