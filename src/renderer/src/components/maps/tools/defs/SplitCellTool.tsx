import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { cellToolStatus, SPLIT_CELL, CELL_TOOLS, cellsNotice } from '../cellTools'
import { SplitCellLayer } from '../layers/SplitCellLayer'
import { MapTool, type MapToolContext } from '../MapTool'

type Props = ToolProps<MapToolContext, Record<string, never>>

/** Cuts a cell of the map in two along a dragged line. */
export class SplitCellTool extends MapTool {
  readonly id = SPLIT_CELL.id
  readonly label = SPLIT_CELL.label
  readonly icon = SPLIT_CELL.icon
  readonly description = SPLIT_CELL.description
  readonly group = 'cells'
  readonly family = CELL_TOOLS
  readonly picture = SPLIT_CELL.picture
  readonly mode = 'armed' as const
  readonly shortcut = 'X'
  readonly order = 70
  readonly cellLook = 'cells' as const

  defaultOptions(): Record<string, never> {
    return {}
  }

  atCell(): Record<string, never> {
    return {}
  }

  canvas({ ctx }: Props) {
    return <SplitCellLayer host={ctx} />
  }

  notice({ ctx }: Props): string | null {
    return cellsNotice(ctx)
  }

  status({ ctx }: Props): string {
    return cellToolStatus(ctx, SPLIT_CELL.status)
  }
}

registerCanvasTool(new SplitCellTool())
