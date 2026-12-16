import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

export class PropMapTool extends CanvasTool {
  readonly id = 'object'
  readonly domain = 'map-blueprint' as const
  readonly label = 'Prop'
  readonly icon = 'Box'
  readonly group = 'place'
  readonly mode = 'armed' as const
  readonly shortcut = 'O'
  readonly description = 'Armed placement: left-click to place (or drag-scatter) props; right-click or Esc disarms.'
  readonly order = 40
}

registerCanvasTool(new PropMapTool())
