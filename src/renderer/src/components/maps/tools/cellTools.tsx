import { useEffect, useState } from 'react'
import type { CellChange } from '@shared/game/cellEdits'
import type { CellLoss } from '@shared/game/cellLosses'
import { mergeMapCells, type MapCellEdit } from '@shared/game/cells/mapCellEdits'
import { makeMissingCells, missingCellAreas } from '@shared/game/cells/missingCells'
import { regenerateMapCells } from '@shared/mapBake'
import type { TerrainSource } from '@shared/game/mapTerrain'
import { requireTerrain } from '../useTerrainSource'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { MapCells, type CellArea } from '@shared/game/cells/MapCells'
import { collisionLayersIn } from '@shared/mapLayers'
import type { MapSpace } from '@shared/maps'
import type { Point } from '@shared/shapes'
import type { ToolFix, ToolProps } from '../../canvasEditor/toolRegistry'
import { Button, NamedIcon, type MenuItem } from '../../ui'
import type { HeldSpace } from '../useHeldDraft'
import { LossChip } from './LossChip'
import type { ToolSurfaceHost } from './ToolSurface'
import type { ToolFamily } from '../../canvasEditor/toolRegistry'
import { MergeCellsPicture, MoveBorderPicture, RegenerateCellsPicture, SplitCellPicture } from './cellToolPictures'

/** What an editor gives the cell tools: a surface over its map and a way to apply a cell edit. */
export interface CellEditHost extends ToolSurfaceHost {
  /**
   * Applies a cell edit as one undo step. The editor carries over anything it keys by cell id (a world's regions).
   * Throws if the edit can't be applied.
   */
  applyCellEdit(edit: MapCellEdit, label: string): void
  /** Each region that loses cells to a change of the editor's map (`cellLosses`). */
  lossesOf(change: CellChange): Promise<CellLoss[]>
  /** When what's listed by `lossesOf` goes (now, or when worlds update from this map). */
  lossNote: string
  /** Where the tiles' terrain types come from, for making cells; null until it loads. */
  terrainSource: TerrainSource | null
  /** Loads the parts of the map under `area` (all of the map when null) and gives it with them in; they stay loaded until `release`. */
  holdMap(area: CellArea | null): Promise<HeldSpace>
}

/** The cell tools share one toolbar button in every editor. */
export const CELL_TOOLS: ToolFamily = { id: 'cells', label: 'Cells' }

/** What the cell tools say about themselves, the same in every editor. */
export const SPLIT_CELL = {
  id: 'split-cell',
  label: 'Split cell',
  icon: 'Scissors',
  description: 'Drag a line across a cell to cut it in two.',
  status: 'Drag across a cell to cut it',
  picture: <SplitCellPicture />
} as const
export const MERGE_CELLS = {
  id: 'merge-cells',
  label: 'Merge cells',
  icon: 'Combine',
  description: 'Click touching cells to pick them, then Enter to make them one cell.',
  status: 'Click cells to pick them, Enter merges',
  picture: <MergeCellsPicture />
} as const
export const REGENERATE_CELLS = {
  id: 'regenerate-cells',
  label: 'Regenerate cells',
  icon: 'RefreshCcw',
  description: 'Make cells for ground that has none, or remake those of a dragged area or the whole map; regions stay in place.',
  status: 'Drag an area to remake its cells',
  picture: <RegenerateCellsPicture />
} as const
export const MOVE_BORDER = {
  id: 'move-border',
  label: 'Move border',
  icon: 'Spline',
  description: 'Drag a corner of the border between cells; the cells keep their ids.',
  status: 'Drag a corner between cells',
  picture: <MoveBorderPicture />
} as const

/** True when loaded ground on `host.map` has painted tiles with no Voronoi cells yet. */
export function hasBareGroundWithoutCells(host: CellEditHost): boolean {
  if (!MapCells.of(host.map).any) return true
  if (!host.terrainSource) return false
  return missingCellAreas(host.map, host.terrainSource).length > 0
}

/** Makes cells for any ground that has none, keeping 100% of existing cell IDs and regions intact. */
export async function applyMissingCellsNow(host: CellEditHost): Promise<void> {
  const terrain = requireTerrain(host.terrainSource)
  const { map, release } = await host.holdMap(null)
  try {
    const edit = makeMissingCells(map, terrain)
    if (!edit) {
      toast.info('All of the ground already has cells')
      return
    }
    host.applyCellEdit(edit, 'Make cells')
  } finally {
    release()
  }
}

/** The cell tools' notice: flags maps with no cells yet, or newly painted ground that has no cells yet. */
export function cellsNotice(host: CellEditHost): string | null {
  if (!MapCells.of(host.map).any) return 'This map has no cells yet'
  if (host.terrainSource && missingCellAreas(host.map, host.terrainSource).length > 0) {
    return 'Newly painted ground has no cells yet'
  }
  return null
}

/** One-click fix for `cellsNotice`: runs `makeMissingCells` without touching existing cell IDs. */
export function cellsFix(host: CellEditHost): ToolFix | null {
  if (!host.terrainSource || !hasBareGroundWithoutCells(host)) return null
  return {
    label: 'Make cells',
    run: () => void applyMissingCellsNow(host).catch(failed('Could not make the cells'))
  }
}

/** A cell tool's status line, or that the map has no cells to work on. */
export function cellToolStatus(host: CellEditHost, status: string): string {
  return MapCells.of(host.map).any ? status : 'This map has no cells'
}

/** The regenerate tool's status line; a map with no cells is offered Make cells to make them. */
export function regenerateStatus(host: CellEditHost): string {
  return MapCells.of(host.map).any ? REGENERATE_CELLS.status : 'This map has no cells: pick Make cells to make them'
}

/** A tool that can be started from a cell's right-click menu. */
export interface CellMenuTool<Ctx, Opts> {
  id: string
  label: string
  icon: string
  /** Options to pick the tool with when started from the right-click menu of `cell`, or null if it isn't offered there. */
  atCell(props: ToolProps<Ctx, Opts>, cell: string): Partial<Opts> | null
}

/**
 * The right-click menu entries of the cell at `at` (after a separator): every tool that offers itself there, started
 * on that cell.
 */
export function cellMenuItems<Ctx, Opts, T extends CellMenuTool<Ctx, Opts>>(
  map: MapSpace,
  tools: { tools: readonly T[]; propsOf(tool: T): ToolProps<Ctx, Opts>; selectTool(id: string, patch?: Partial<Opts>): void },
  at: Point
): MenuItem[] {
  const cell = MapCells.of(map).at(at)
  if (!cell) return []
  const items: MenuItem[] = tools.tools.flatMap((tool) => {
    const patch = tool.atCell(tools.propsOf(tool), cell.id)
    return patch ? [{ label: tool.label, icon: <NamedIcon name={tool.icon} />, onSelect: () => tools.selectTool(tool.id, patch) }] : []
  })
  return items.length ? [{ separator: true, label: '' }, ...items] : []
}

export interface MergeOptions {
  picked: string[]
}

/** Merges the picked cells as one undo step, then clears the picks; a refused merge goes to Problems. */
export function mergePicked(host: CellEditHost, { picked }: MergeOptions, setOpts: (patch: Partial<MergeOptions>) => void) {
  if (picked.length < 2) return
  try {
    host.applyCellEdit(mergeMapCells(host.map, picked), 'Merge cells')
    setOpts({ picked: [] })
  } catch (err) {
    failed('Could not merge the cells')(err)
  }
}

export interface RegeneratePreview {
  /** What applying it is called, in undo. */
  label: string
  area: CellArea | null
  edit: MapCellEdit
  /** Lets go of the parts of the map loaded for it. */
  release(): void
  /** Each complete map's cells it was worked out from; once they change, the preview no longer applies. */
  basis: readonly unknown[]
}

export interface RegenerateOptions {
  /** The cells the regenerate would make, shown on the map until applied or dropped. */
  preview: RegeneratePreview | null
}

/** Each complete map's cells, as they stand. */
function cellsBasis(map: MapSpace): unknown[] {
  return collisionLayersIn(map.layers).map((l) => l.cells)
}

/** The preview, while the map's cells are still the ones it was worked out from. */
export function livePreview(host: CellEditHost, opts: RegenerateOptions): RegeneratePreview | null {
  if (!opts.preview) return null
  const now = cellsBasis(host.map)
  const { basis } = opts.preview
  return basis.length === now.length && basis.every((cells, i) => cells === now[i]) ? opts.preview : null
}

type SetRegenerate = (patch: Partial<RegenerateOptions>) => void

/** Works out an edit of the cells of `area` (all of the map when null) from the map loaded there, and shows it; the map's cells are untouched until applied. */
async function previewCells(host: CellEditHost, label: string, area: CellArea | null, setOpts: SetRegenerate, work: (map: MapSpace, terrain: TerrainSource) => Promise<MapCellEdit> | MapCellEdit | null): Promise<void> {
  const terrain = requireTerrain(host.terrainSource)
  const { map, release } = await host.holdMap(area)
  let edit: MapCellEdit | null = null
  try {
    edit = await work(map, terrain)
  } finally {
    if (!edit) release()
  }
  if (edit) setOpts({ preview: { label, area, edit, release, basis: cellsBasis(map) } })
  else toast.info('All of the ground has cells')
}

/** Shows remaking the cells of `area` (or the whole map). */
export function previewRegenerate(host: CellEditHost, area: CellArea | null, setOpts: SetRegenerate): void {
  previewCells(host, 'Regenerate cells', area, setOpts, (map, terrain) => regenerateMapCells(map, terrain, area)).catch(failed('Could not regenerate the cells'))
}

/** Shows making cells for the ground that has none; every other cell stays as it is. */
export function previewMissing(host: CellEditHost, setOpts: SetRegenerate): void {
  previewCells(host, 'Make cells', null, setOpts, makeMissingCells).catch(failed('Could not make the cells'))
}

/** When a map template's old cells go from the worlds using it. */
export const TEMPLATE_LOSS_NOTE = 'These regions lose the cells when their world next updates from this map.'

/** When a world's own map loses cells: its regions lose them as soon as the change is applied. */
export const WORLD_LOSS_NOTE = 'These regions lose the cells when you apply.'

/** What goes with replaced cells: "Checking…" while unknown, a plain note when nothing does, else a chip listing each region. */
export function CellLossesChip({ losses, note }: { losses: CellLoss[] | null; note: string }) {
  if (losses === null) return <span className="font-data text-[11px] text-faint">Checking…</span>
  if (!losses.length) return <span className="font-data text-[11px] text-dim">Nothing goes with the old cells</span>
  return (
    <LossChip label={`${losses.length} ${losses.length === 1 ? 'region loses' : 'regions lose'} cells`} title="Goes with the old cells" note={note}>
      {losses.map((loss) => (
        <span key={`${loss.world}:${loss.region}`} className="flex justify-between gap-2">
          <span className="text-ink">{loss.regionName}</span>
          <span className="text-dim">
            {loss.worldName} · {loss.cells.length}
          </span>
        </span>
      ))}
    </LossChip>
  )
}

/** The regenerate tool's controls: Make cells, Whole map, and while a preview shows, what goes with the old cells, Apply and Drop. */
export function RegenerateCellsBar({ host, opts, setOpts }: { host: CellEditHost; opts: RegenerateOptions; setOpts(patch: Partial<RegenerateOptions>): void }) {
  const preview = livePreview(host, opts)
  const edit = preview?.edit ?? null
  const [losses, setLosses] = useState<{ edit: MapCellEdit; list: CellLoss[] } | null>(null)
  useEffect(() => {
    if (!edit) return
    let live = true
    host.lossesOf(edit).then((list) => {
      if (live) setLosses({ edit, list })
    }, failed('Could not check what goes with the old cells'))
    return () => {
      live = false
    }
  }, [edit])
  const shown = losses && losses.edit === edit ? losses.list : null
  const apply = () => {
    if (!preview) return
    try {
      host.applyCellEdit(preview.edit, preview.label)
      setOpts({ preview: null })
    } catch (err) {
      failed(`Could not apply ${preview.label}`)(err)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 p-2">
      <Button size="sm" variant="secondary" onClick={() => previewMissing(host, setOpts)} title="Make cells only for ground that has none; the others stay as they are">
        Make cells
      </Button>
      <Button size="sm" variant="secondary" onClick={() => previewRegenerate(host, null, setOpts)} title="Remake every cell of the map">
        Whole map
      </Button>
      {edit && (
        <>
          <span className="font-data text-[11px] text-dim">
            {edit.removed.length} → {edit.made.length} cells
          </span>
          <CellLossesChip losses={shown} note={host.lossNote} />
          <Button size="sm" variant="primary" disabled={shown === null} onClick={apply} title="Put these cells on the map">
            Apply
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpts({ preview: null })}>
            Drop
          </Button>
        </>
      )}
    </div>
  )
}

/** The merge tool's controls: how many cells are picked, Merge and Clear. */
export function MergeCellsBar({ picked, onMerge, onClear }: { picked: string[]; onMerge(): void; onClear(): void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 p-2">
      <span className="font-data text-[11px] text-dim">{picked.length} picked</span>
      <Button size="sm" variant="primary" disabled={picked.length < 2} onClick={onMerge} title="Merge the picked cells (Enter)">
        Merge
      </Button>
      <Button size="sm" variant="ghost" disabled={!picked.length} onClick={onClear}>
        Clear
      </Button>
    </div>
  )
}
