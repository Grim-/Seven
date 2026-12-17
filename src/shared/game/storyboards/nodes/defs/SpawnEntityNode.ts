import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { CREATURE_TEMPLATES } from '../../../templateKinds'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SpawnEntityNode extends StoryNodeDef {
  readonly id = 'spawn_entity'
  readonly label = 'Spawn Entity'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly badge = 'SPAWN'
  readonly description = 'Stamp a World NPC or Bestiary creature onto a Place or Map mid-scene.'
  readonly tone = 'alert'
  readonly icon = 'Skull'
  readonly order = 4019
  readonly defaultData = { monsterId: '', placeKey: '', count: 1 }
  readonly exports: ExportFields = { monsterId: CREATURE_TEMPLATES, factionId: 'faction' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'monsterId', label: 'Creature / NPC', kind: 'monster' },
    { key: 'placeKey', label: 'Spawn Place', kind: 'place' },
    { key: 'count', label: 'Count', kind: 'number' }
  ]
}

registerBoardNode(new SpawnEntityNode(), BUILTIN_BOARD_NODE_OWNER)
