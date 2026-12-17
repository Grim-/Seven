import type { BoardTone } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** A single-child wrapper or modifier. */
export abstract class DecoratorNodeDef extends StoryNodeDef {
  readonly category: StoryNodeCategory = 'decorator'
  readonly tone: BoardTone = 'default'
}
