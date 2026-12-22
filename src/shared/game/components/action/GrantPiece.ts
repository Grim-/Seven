import { CONDITIONS, type EffectGroup } from '../../effectGroups'
import { cleanComponents, createComponent, ENTITY_HOST, pieceName, registerComponent, type ComponentDef, type TooltipRow } from '../../core'
import type { Invertible } from '../../interfaces/Invertible'
import { ActionPiece, type ActionEvent } from '../Action'

export class GrantPiece extends ActionPiece implements Invertible {
  static readonly type: string = 'action.grantPiece'
  static readonly DESCRIPTION: string =
    'Gives the target pieces (a Mind, a Body, a Lock…), each with its own settings. A piece the target cannot take, because it does not fit or the target already has one, is refused.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    pieces: { kind: 'components' as const, host: ENTITY_HOST, default: [], description: 'The pieces to give.' }
  }
  static readonly SENTENCE: string = 'Give pieces to the {who}'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'PackagePlus'

  get pieces(): ComponentDef[] {
    return cleanComponents(this.params.pieces)
  }

  tooltipRows(): TooltipRow[] {
    return this.pieces.length ? [{ label: 'Gives', value: this.pieces.map((p) => pieceName(p.type)).join(', ') }] : []
  }

  inverse(): { label: string; undo: ComponentDef } | null {
    const pieces = this.pieces
    return pieces.length ? { label: pieces.map((p) => pieceName(p.type)).join(', '), undo: { type: 'action.removePiece', pieces: pieces.map((p) => ({ type: p.type })) } } : null
  }

  handle(event: ActionEvent): void {
    const target = event.target
    if (!target) return this.report(event, {}, 'There is no one to give pieces to.')
    const given: string[] = []
    const refused: string[] = []
    for (const def of this.pieces) {
      const made = createComponent(def)
      const fits = made ? made.canApply(target) : 'there is no such piece'
      if (made && fits === true && target.add(made)) given.push(pieceName(def.type))
      else refused.push(`${pieceName(def.type)} (${fits === true ? 'refused' : fits})`)
    }
    const lines = [given.length ? `${target.named} gains ${given.join(', ')}.` : '', refused.length ? `${target.named} cannot take ${refused.join(', ')}.` : '']
    this.report(event, { given: given.length, refused: refused.length }, lines.filter(Boolean).join(' '))
    this.next(event)
  }
}

registerComponent(GrantPiece)
