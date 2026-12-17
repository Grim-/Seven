import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class CardSwapNode extends StoryNodeDef {
  readonly id = 'card_swap'
  readonly label = 'Card Swap (Give / Take)'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly badge = 'SWAP'
  readonly description = 'Give or take cards from the active deck/hand and record the change in Chronicle.'
  readonly tone = 'ok'
  readonly icon = 'Shuffle'
  readonly order = 3012
  readonly defaultData = { cardSwap: { give: [], take: [] }, caption: '' }
}

registerBoardNode(new CardSwapNode(), BUILTIN_BOARD_NODE_OWNER)
