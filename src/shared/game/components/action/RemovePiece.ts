import { CONDITIONS, type EffectGroup } from '../../effectGroups'
import { cleanComponents, ENTITY_HOST, pieceName, registerComponent, type ComponentDef, type TooltipRow } from '../../core'
import { ActionPiece, type ActionEvent } from '../Action'

export class RemovePiece extends ActionPiece {
  static readonly type: string = 'action.removePiece'
  static readonly DESCRIPTION: string = 'Takes pieces off the target by kind (its Mind, its Lock…), with everything they held. Kinds it does not have are skipped.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    pieces: { kind: 'components' as const, host: ENTITY_HOST, default: [], description: 'The kinds of piece to take off; their settings are not used.' }
  }
  static readonly SENTENCE: string = 'Take pieces off the {who}'
  static readonly GROUP: EffectGroup | null = CONDITIONS
  static readonly ICON: string = 'PackageMinus'

  get pieces(): ComponentDef[] {
    return cleanComponents(this.params.pieces)
  }

  tooltipRows(): TooltipRow[] {
    return this.pieces.length ? [{ label: 'Takes', value: this.pieces.map((p) => pieceName(p.type)).join(', ') }] : []
  }

  handle(event: ActionEvent): void {
    const target = event.target
    if (!target) return this.report(event, {}, 'There is no one to take pieces from.')
    const taken: string[] = []
    for (const def of this.pieces) {
      const found = target.comps.find((c) => c.type === def.type)
      if (found && target.remove(found)) taken.push(pieceName(def.type))
    }
    this.report(event, { taken: taken.length }, taken.length ? `${target.named} loses ${taken.join(', ')}.` : `${target.named} has none of those pieces.`)
    this.next(event)
  }
}

registerComponent(RemovePiece)
