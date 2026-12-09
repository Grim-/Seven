import { Component, registerComponent, test, type ConditionDef, type GameEntity, type TooltipRow, type Verb } from '../core'
import { ItemHolder } from './Inventory'
import { Stats } from './Stats'

export class Mind extends Component {
  static readonly type: string = 'mind'
  static readonly LABEL: string = 'Mind'
  static readonly ICON: string = 'Brain'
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
    for (let at = this.parent; at; at = at.parent) if (at instanceof ItemHolder) return true
    return false
  }

  get awake(): boolean {
    return String(this.params.aware) !== 'whenHeld' || this.held
  }

  get secret(): boolean {
    return ((this.params.revealWhen as ConditionDef[]) ?? []).length > 0
  }

  revealed(viewer: GameEntity | null = this.entity): boolean {
    const rules = (this.params.revealWhen as ConditionDef[]) ?? []
    if (!rules.length) return true
    if (!viewer) return false
    const ctx = { self: viewer, payload: {}, seed: `${viewer.uid}:${this.uid}`, scope: viewer.scope ?? undefined, stat: (who: GameEntity, id: string) => who.comp(Stats)?.value(id) ?? 0 }
    return rules.every((rule) => test(rule, ctx))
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
