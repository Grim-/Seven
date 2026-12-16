import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

export class EraseMapTool extends CanvasTool {
  readonly id = 'erase'
  readonly domain = 'map-blueprint' as const
  readonly label = 'Erase'
  readonly icon = 'Eraser'
  readonly group = 'terrain'
  readonly mode = 'stroke' as const
  readonly shortcut = 'E'
  readonly description = 'Erase tiles using the active brush shape and size.'
  readonly order = 30
}

registerCanvasTool(new EraseMapTool())
