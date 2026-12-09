import type { Storyboard } from '@shared/game/storyboards'
import { storyboards } from '../worlds/storyboards'

/** A stored board by id: the world's own first, then the global ones. */
export function loadBoard(world: string, id: string): Storyboard | null {
  return (world ? storyboards.get(world, id) : null) ?? storyboards.get('', id)
}
