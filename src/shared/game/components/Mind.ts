import type { Speaker } from '../interfaces/Speaker'
import { Component, registerComponent, type ConditionDef, type GameEntity, type TooltipRow, type Verb } from '../core'
import { conditionsHold } from '../rules/conditions'
import { isCarried } from './Inventory'

export class Mind extends Component implements Speaker {
  static readonly type: string = 'mind'
  static readonly LABEL: string = 'Mind'
  static readonly ICON: string = 'Brain'
  static readonly DESCRIPTION: string = 'Makes this thing someone you can talk to: an item, map object, creature or bonded spirit. With a character sheet the sheet speaks for it; without one it speaks as itself, from what it is.'
  static readonly PARAMS = {
    persona: { kind: 'entry' as const, entryKind: 'sheet', default: '', description: 'Optional: the character sheet that speaks for it (its voice, memories and agent). Empty: it speaks as itself.' },
    aware: { kind: 'choice' as const, default: 'always', choices: ['always', 'whenHeld'], labels: { always: 'Always', whenHeld: 'Only when carried or worn' }, description: 'When it can talk.' },
    revealWhen: { kind: 'conditions' as const, default: [], description: 'Keep it secret until these hold (for example Knows, or a Story Flag). Empty means it is known.', section: 'Conditions' }
  }

  canApply(host: Component | GameEntity): true | string {
    return host.comps.some((c) => c instanceof Mind) ? 'it already has a mind' : true
  }

  get persona(): string {
    return String(this.params.persona || '').trim()
  }

  /** Hands its voice to a character sheet from now on. */
  speakThrough(sheet: string): void {
    this.params.persona = sheet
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
    if (!this.awake || !this.revealed()) return []
    return [{ id: 'talk', label: 'Talk to {name}', rank: 5 }, ...(this.persona ? [] : [{ id: 'uplift', label: 'Make {name} a character', rank: 90 }])]
  }

  tooltipRows(): TooltipRow[] {
    if (!this.revealed()) return []
    return [{ label: 'Mind', value: this.awake ? 'can talk' : 'dormant' }]
  }
}

registerComponent(Mind)
