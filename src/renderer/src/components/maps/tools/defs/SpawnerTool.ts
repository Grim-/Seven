import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

export class SpawnerMapTool extends CanvasTool {
  readonly id = 'spawner'
  readonly domain = 'map-blueprint' as const
  readonly label = 'Spawner'
  readonly icon = 'Skull'
  readonly group = 'place'
  readonly mode = 'armed' as const
  readonly shortcut = 'M'
  readonly description = 'Armed placement: left-click to drop spawner markers; right-click or Esc disarms.'
  readonly order = 50
}

registerCanvasTool(new SpawnerMapTool())
