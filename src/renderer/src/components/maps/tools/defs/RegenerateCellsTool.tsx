import { registerCanvasTool, type ToolFix, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { REGENERATE_CELLS, RegenerateCellsBar, regenerateStatus, type RegenerateOptions, CELL_TOOLS, cellsFix, cellsNotice } from '../cellTools'
import { RegenerateCellsLayer } from '../layers/RegenerateCellsLayer'
import { MapTool, type MapToolContext } from '../MapTool'

type Props = ToolProps<MapToolContext, RegenerateOptions>

/** Remakes the cells of a dragged area of the map, or all of them, after showing what goes with the old ones. */
export class RegenerateCellsTool extends MapTool<RegenerateOptions> {
  readonly id = REGENERATE_CELLS.id
  readonly label = REGENERATE_CELLS.label
  readonly icon = REGENERATE_CELLS.icon
  readonly description = REGENERATE_CELLS.description
  readonly group = 'cells'
  readonly family = CELL_TOOLS
  readonly picture = REGENERATE_CELLS.picture
  readonly mode = 'armed' as const
  readonly shortcut = 'N'
  readonly order = 73
  readonly cellLook = 'cells' as const
  readonly optionsSlate: ToolSlate | null = { tag: 'CELLS', storage: 'active-tool', width: 360, corner: 'top-right' }

  defaultOptions(): RegenerateOptions {
    return { preview: null }
  }

  canvas({ ctx, opts, setOpts }: Props) {
    return <RegenerateCellsLayer host={ctx} opts={opts} setOpts={setOpts} />
  }

  options({ ctx, opts, setOpts }: Props) {
    return <RegenerateCellsBar host={ctx} opts={opts} setOpts={setOpts} />
  }

  notice({ ctx }: Props): string | null {
    return cellsNotice(ctx)
  }

  fix({ ctx }: Props): ToolFix | null {
    return cellsFix(ctx)
  }

  status({ ctx }: Props): string {
    return regenerateStatus(ctx)
  }
}

registerCanvasTool(new RegenerateCellsTool())
