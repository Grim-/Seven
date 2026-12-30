import { CONDITIONS, type EffectGroup } from '../../effectGroups'
import { entryLink, registerComponent, type TooltipRow } from '../../core'
import { ActionPiece, type ActionEvent, type UseContext } from '../Action'
import { BUFF_KIND } from '../../templateKinds'
import { Buffs } from '../Buffs'
import type { Invertible } from '../../interfaces/Invertible'
import { RemoveBuff } from './RemoveBuff'

export class ApplyBuff extends ActionPiece implements Invertible {
  static readonly type: string = 'action.applyBuff'
  static readonly DESCRIPTION: string = 'Puts a buff on the target, from its template.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    buff: { kind: 'template' as const, templateKind: 'game_buff', default: '', description: 'Which buff.' },
    stacks: { kind: 'number' as const, default: 1, min: 1, description: 'How many stacks to put on, up to what the buff allows.' },
    seconds: { kind: 'duration' as const, default: 0, min: 0, description: 'How long it lasts. 0: as long as the buff itself says.' }
  }
  static readonly SENTENCE: string = 'Apply[ {stacks}×] {buff} to the {who}[ for {seconds}]'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'Sparkles'

  tooltipRows(): TooltipRow[] {
    const id = String(this.params.buff)
    const def = id ? this.entity?.catalog.template(ApplyBuff.PARAMS.buff.templateKind, id) : null
    return id ? [{ label: 'Applies', value: String(def?.label || id) }] : []
  }

  inverse(): { label: string; undo: { type: string; buff: string; count: number } } | null {
    const id = String(this.params.buff || '')
    if (!id) return null
    const def = this.entity?.catalog.template(ApplyBuff.PARAMS.buff.templateKind, id)
    return { label: String(def?.label || id), undo: { type: RemoveBuff.type, buff: id, count: 1 } }
  }

  handle(event: ActionEvent): void {
    const name = event.target?.named ?? 'No one'
    const buffs = event.target?.comp(Buffs)
    const def = event.user.catalog.template(ApplyBuff.PARAMS.buff.templateKind, String(this.params.buff))
    if (!def) return this.report(event, {}, 'There is no such buff to apply.')
    const label = entryLink(BUFF_KIND, String(this.params.buff))
    if (!buffs) return this.report(event, { buff: String(this.params.buff) }, `${name} cannot gain ${label}.`)
    const seconds = Number(this.params.seconds)
    const lasting = seconds > 0 ? { ...def, duration: seconds } : def
    let applied: ReturnType<Buffs['apply']> = null
    for (let i = 0; i < Math.max(1, Math.floor(Number(this.params.stacks) || 1)); i++) applied = buffs.apply(lasting, event.user, null, event.upheld ?? null)
    if (!applied) return this.report(event, { buff: String(this.params.buff) }, `${label} did not take on ${name}.`)
    this.report(event, { buff: String(this.params.buff) }, `${name} is now affected by ${label}.`)
    this.next(event)
  }

  score(ctx: UseContext): number {
    const buffs = ctx.target?.comp(Buffs)
    const id = String(this.params.buff)
    const def = id ? ctx.user.catalog.template(ApplyBuff.PARAMS.buff.templateKind, id) : null
    if (!buffs || !def) return 0
    const maxStacks = Math.max(1, Number(def.maxStacks ?? 1))
    const current = buffs.held.filter((b) => b.id === id).reduce((s, b) => Math.max(s, b.stacks), 0)
    return current >= maxStacks ? 0 : Math.max(1, Number(def.potency ?? 1))
  }
}

registerComponent(ApplyBuff)
