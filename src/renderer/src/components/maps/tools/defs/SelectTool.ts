import { registerCanvasTool } from '../../../canvasEditor/toolRegistry'
import { MapTool } from '../MapTool'

/** Selecting, moving, scaling and turning what's on the map; the canvas handles it with no tool layer. */
export class SelectTool extends MapTool {
  readonly id = 'select'
  readonly label = 'Select'
  readonly icon = 'MousePointer2'
  readonly group = 'nav'
  readonly mode = 'modal' as const
  readonly shortcut = 'V'
  readonly description = 'Click to select, Ctrl-click to add or remove, drag an empty spot to box-select. Drag a picked thing to move the whole group; Delete removes it.'
  readonly order = 10
  readonly cellLook = 'clear' as const
  readonly dragSelects = true

  defaultOptions(): Record<string, never> {
    return {}
  }
}

registerCanvasTool(new SelectTool())
