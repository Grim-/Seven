import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

export class PaintMapTool extends CanvasTool {
  readonly id = 'paint'
  readonly domain = 'map-blueprint' as const
  readonly label = 'Paint'
  readonly icon = 'Paintbrush'
  readonly group = 'terrain'
  readonly mode = 'stroke' as const
  readonly shortcut = 'B'
  readonly description = 'Paint terrain tiles with modular brush shapes, falloff, noise, and Wang auto-tiling.'
  readonly order = 20
}

registerCanvasTool(new PaintMapTool())
