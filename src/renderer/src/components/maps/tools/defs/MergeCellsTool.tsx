import { registerCanvasTool, type ToolFix, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { cellToolStatus, MERGE_CELLS, MergeCellsBar, mergePicked, type MergeOptions, CELL_TOOLS, cellsFix, cellsNotice } from '../cellTools'
import { MergeCellsLayer } from '../layers/MergeCellsLayer'
import { MapTool, type MapToolContext } from '../MapTool'

type Props = ToolProps<MapToolContext, MergeOptions>

/** Joins picked touching cells of the map into one. */
export class MergeCellsTool extends MapTool<MergeOptions> {
  readonly id = MERGE_CELLS.id
  readonly label = MERGE_CELLS.label
  readonly icon = MERGE_CELLS.icon
  readonly description = MERGE_CELLS.description
  readonly group = 'cells'
  readonly family = CELL_TOOLS
  readonly picture = MERGE_CELLS.picture
  readonly mode = 'armed' as const
  readonly shortcut = 'J'
  readonly order = 71
  readonly cellLook = 'cells' as const
  readonly optionsSlate: ToolSlate | null = { tag: 'CELLS', storage: 'active-tool', width: 320, corner: 'top-right' }
  readonly keys: readonly ToolKey<MergeOptions, MapToolContext>[] = [{ id: 'merge', key: 'Enter', label: 'Merge the picked cells', whileActive: true, run: ({ ctx, opts, setOpts }) => mergePicked(ctx, opts, setOpts) }]

  defaultOptions(): MergeOptions {
    return { picked: [] }
  }

  atCell(_props: Props, cell: string): MergeOptions {
    return { picked: [cell] }
  }

  canvas({ ctx, opts, setOpts }: Props) {
    return <MergeCellsLayer host={ctx} picked={opts.picked} onPick={(picked) => setOpts({ picked })} />
  }

  options({ ctx, opts, setOpts }: Props) {
    return <MergeCellsBar picked={opts.picked} onMerge={() => mergePicked(ctx, opts, setOpts)} onClear={() => setOpts({ picked: [] })} />
  }

  notice({ ctx }: Props): string | null {
    return cellsNotice(ctx)
  }

  fix({ ctx }: Props): ToolFix | null {
    return cellsFix(ctx)
  }

  status({ ctx }: Props): string {
    return cellToolStatus(ctx, MERGE_CELLS.status)
  }
}

registerCanvasTool(new MergeCellsTool())
