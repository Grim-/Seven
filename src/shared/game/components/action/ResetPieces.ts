import { WORLD, type EffectGroup } from '../../effectGroups'
import { pieceName, registerComponent, type Component, type GameEntity } from '../../core'
import { isResettable } from '../../interfaces/Resettable'
import { ActionPiece, type ActionEvent } from '../Action'

/** Whether a piece keeps any state of its own (timers included). */
function holdsState(piece: Component): boolean {
  const { intervals, ...own } = piece.toJSON().state
  return Object.keys(own).length > 0 || Object.keys((intervals ?? {}) as object).length > 0
}

/** Puts every piece under `holder` that can go back to how it started back, and names the ones that hold state but cannot. */
export function resetPieces(holder: Component | GameEntity): { reset: string[]; kept: string[] } {
  const reset = new Set<string>()
  const kept = new Set<string>()
  for (const piece of holder.comps) {
    if (isResettable(piece)) {
      piece.reset()
      reset.add(pieceName(piece.type))
    } else if (holdsState(piece)) kept.add(pieceName(piece.type))
    const below = resetPieces(piece)
    for (const name of below.reset) reset.add(name)
    for (const name of below.kept) kept.add(name)
  }
  return { reset: [...reset], kept: [...kept] }
}

export class ResetPieces extends ActionPiece {
  static readonly type: string = 'action.resetPieces'
  static readonly DESCRIPTION: string = 'Puts the target back to how it started: full health, locks as authored, containers emptied to fill again, trait uses back. Pieces that cannot be reset are named and left as they are.'
  static readonly PARAMS = { ...ActionPiece.PARAMS_BASE }
  static readonly SENTENCE: string = 'Reset the {who}'
  static readonly GROUP: EffectGroup | null = WORLD
  static readonly ICON: string = 'RotateCcw'

  handle(event: ActionEvent): void {
    const target = event.target
    if (!target) return this.report(event, {}, 'There is nothing to reset.')
    const { reset, kept } = resetPieces(target)
    const lines = [reset.length ? `${target.named}: ${reset.join(', ')} reset.` : `${target.named} has nothing to reset.`, kept.length ? `${kept.join(', ')} cannot be reset.` : '']
    this.report(event, { reset: reset.length, kept: kept.length }, lines.filter(Boolean).join(' '))
    this.next(event)
  }
}

registerComponent(ResetPieces)
