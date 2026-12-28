import type { Storyboard } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'

/** A new board id. */
export const newBoardId = () => `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

/** Saves a copy of a board (a Storyboard or Logic Board) beside it as "<title> Copy"; resolves to the copy, or null when saving failed. */
export function saveBoardCopy(b: Storyboard): Promise<Storyboard | null> {
  return engine('storyboards.save', { world: b.worldId || '', storyboard: { ...structuredClone(b), id: newBoardId(), title: `${b.title} Copy`, updatedAt: Date.now() } })
    .then((saved) => {
      toast.success('Saved a copy', `Saved "${saved.title}"`)
      return saved
    })
    .catch((err: unknown) => {
      failed(`Could not save a copy of "${b.title}"`)(err)
      return null
    })
}
