import { Component, registerComponent, type ConditionDef, type GameEntity, type TooltipRow, type Verb } from '../core'
import { PART_IDENTITY } from '../partGroups'
import { conditionsHold } from '../rules/conditions'
import { isCarried } from './Inventory'

export class Mind extends Component {
  static readonly type: string = 'mind'
  static readonly LABEL: string = 'Mind'
  static readonly ICON: string = 'Brain'
  static readonly GROUP = PART_IDENTITY
  static readonly DESCRIPTION: string = 'Makes this thing someone you can talk to: an item, map object, creature or bonded spirit, voiced by a character sheet.'
  static readonly PARAMS = {
    persona: { kind: 'entry' as const, entryKind: 'sheet', default: '', description: 'The character sheet that speaks for it (its voice, memories and agent).' },
    aware: { kind: 'choice' as const, default: 'always', choices: ['always', 'whenHeld'], labels: { always: 'Always', whenHeld: 'Only when carried or worn' }, description: 'When it can talk.' },
    revealWhen: { kind: 'conditions' as const, default: [], description: 'Keep it secret until these hold (for example Knows, or a Story Flag). Empty means it is known.', section: 'Conditions' }
  }

  canApply(): true {
    return true
  }

  get persona(): string {
    return String(this.params.persona || '').trim()
  }

  get held(): boolean {
    return isCarried(this)
  }

  get awake(): boolean {
    return String(this.params.aware) !== 'whenHeld' || this.held
  }

  get secret(): boolean {
    return ((this.params.revealWhen as ConditionDef[]) ?? []).length > 0
  }

  revealed(viewer: GameEntity | null = this.entity): boolean {
    return conditionsHold((this.params.revealWhen as ConditionDef[]) ?? [], viewer, `${viewer?.uid}:${this.uid}`)
  }

  affordances(): Verb[] {
    if (!this.persona || !this.awake || !this.revealed()) return []
    return [{ id: 'talk', label: 'Talk to {name}', rank: 5 }]
  }

  tooltipRows(): TooltipRow[] {
    if (!this.revealed()) return []
    return [{ label: 'Mind', value: this.awake ? 'can talk' : 'dormant' }]
  }
}

registerComponent(Mind)
