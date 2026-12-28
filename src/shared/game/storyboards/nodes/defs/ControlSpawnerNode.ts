import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class ControlSpawnerNode extends StoryNodeDef {
  readonly id = 'control_spawner'
  readonly label = 'Control Map Spawner'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'SPAWNER'
  readonly description = 'Enable, disable, trigger, or reset a Map Spawner.'
  readonly tone = 'alert'
  readonly icon = 'Skull'
  readonly order = 4012
  readonly defaultData = { mapId: '', spawnerId: '', spawnerAction: 'trigger' }
}

registerBoardNode(new ControlSpawnerNode(), BUILTIN_BOARD_NODE_OWNER)

const MODES = { enable: 'activate', disable: 'disable', trigger: 'spawnNow', reset: 'reset' } as const

/** The Control Spawner piece this node runs. */
export function controlSpawnerPiece(data: { mapId?: string; spawnerId?: string; spawnerAction?: keyof typeof MODES }): { type: string; spawner: string; mode: string } {
  const map = data.mapId?.trim() ?? ''
  const spawner = data.spawnerId?.trim() ?? ''
  return { type: 'world.controlSpawner', spawner: map ? `${map}:${spawner}` : spawner, mode: MODES[data.spawnerAction ?? 'trigger'] }
}
