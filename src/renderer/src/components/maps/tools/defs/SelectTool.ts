import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

export class SelectMapTool extends CanvasTool {
  readonly id = 'select'
  readonly domain = 'map-blueprint' as const
  readonly label = 'Select'
  readonly icon = 'Compass'
  readonly group = 'nav'
  readonly mode = 'modal' as const
  readonly shortcut = 'V'
  readonly description = 'Select, move, scale, and rotate props, image layers, and spawners.'
  readonly order = 10
}

registerCanvasTool(new SelectMapTool())
