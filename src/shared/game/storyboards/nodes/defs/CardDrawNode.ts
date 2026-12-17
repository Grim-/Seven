import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class CardDrawNode extends StoryNodeDef {
  readonly id = 'card_draw'
  readonly label = 'Card / Repo Draw'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly stage = true
  readonly badge = 'DRAW'
  readonly description = 'Draw 1–5 live cards from any Seven Repo or Card Deck and reveal on stage.'
  readonly tone = 'accent'
  readonly icon = 'Sparkles'
  readonly order = 3011
  readonly defaultData = { deckKind: 'repo', sourceId: '', drawCount: 1, varName: 'drawn_card', caption: 'Fate deals a card…' }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, sourceId: { kindFrom: 'deckKind' } }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'sourceId', label: 'Repo / Card Deck', kind: 'repo_or_deck' },
    { key: 'drawCount', label: 'Draw Count', kind: 'number' },
    { key: 'varName', label: 'Store Variable', kind: 'flag' },
    { key: 'caption', label: 'Reveal Caption', kind: 'text' }
  ]
}

registerBoardNode(new CardDrawNode(), BUILTIN_BOARD_NODE_OWNER)
