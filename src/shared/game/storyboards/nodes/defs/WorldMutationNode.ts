import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { MUTATIONS_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class WorldMutationNode extends StoryNodeDef {
  readonly id = 'world_mutation'
  readonly label = 'Batch World Mutations'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'MUTATE'
  readonly description = 'Atomically mutate flags, places, NPCs, map layers, or factions in one step.'
  readonly tone = 'ok'
  readonly icon = 'WandSparkles'
  readonly order = 4000
  readonly defaultData = { mutations: [] }
  readonly exports: ExportFields = { mutations: MUTATIONS_EXPORTS }
}

registerBoardNode(new WorldMutationNode(), BUILTIN_BOARD_NODE_OWNER)
