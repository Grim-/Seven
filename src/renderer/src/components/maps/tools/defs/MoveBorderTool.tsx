import { registerCanvasTool, type ToolFix, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { cellToolStatus, MOVE_BORDER, CELL_TOOLS, cellsFix, cellsNotice } from '../cellTools'
import { MoveBorderLayer } from '../layers/MoveBorderLayer'
import { MapTool, type MapToolContext } from '../MapTool'

type Props = ToolProps<MapToolContext, Record<string, never>>

/** Drags a corner or border edge between cells of the map. */
export class MoveBorderTool extends MapTool {
  readonly id = MOVE_BORDER.id
  readonly label = MOVE_BORDER.label
  readonly icon = MOVE_BORDER.icon
  readonly description = MOVE_BORDER.description
  readonly group = 'cells'
  readonly family = CELL_TOOLS
  readonly picture = MOVE_BORDER.picture
  readonly mode = 'armed' as const
  readonly shortcut = 'K'
  readonly order = 72
  readonly cellLook = 'cells' as const

  defaultOptions(): Record<string, never> {
    return {}
  }

  atCell(): Record<string, never> {
    return {}
  }

  canvas({ ctx }: Props) {
    return <MoveBorderLayer host={ctx} />
  }

  notice({ ctx }: Props): string | null {
    return cellsNotice(ctx)
  }

  fix({ ctx }: Props): ToolFix | null {
    return cellsFix(ctx)
  }

  status({ ctx }: Props): string {
    return cellToolStatus(ctx, MOVE_BORDER.status)
  }
}

registerCanvasTool(new MoveBorderTool())
