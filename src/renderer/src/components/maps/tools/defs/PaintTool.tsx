import { TERRAIN_TOOLS } from '../toolFamilies'
import { PaintPicture } from '../toolPictures'
import { Paintbrush } from 'lucide-react'
import { registerCanvasTool, type ToolFix, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { TilesetTileThumb } from '../../TilesetTileThumb'
import { TerrainPaintLayer } from '../layers/TerrainPaintLayer'
import type { ActiveTerrainStamp } from '../MapStudioTool'
import { MapTool, type MapToolContext } from '../MapTool'
import type { ToolPaletteSection } from '../toolPalette'
import { TerrainBrushPanel } from '../TerrainBrushPanel'
import { PictureStrip } from '../../../canvasEditor/PictureGrid'
import { TERRAIN_BRUSH } from '../brushes/TerrainBrush'
import { BrushStatus } from '../brushes/BrushStatus'
import { BrushToolPanel } from '../brushes/BrushToolPanel'
import type { Tileset } from '@shared/maps'
import { findPaintMode, paintModeRegistry } from '../paintModes'
import { BRUSH_PAINT_MODE } from '../paintModes/defs/BrushPaintMode'
import { STAMP_PAINT_MODE } from '../paintModes/defs/StampPaintMode'
import { defaultTerrainBrush, inTileset, PAINT_TOOL_ID, pickEntry, type TerrainBrushOptions } from '../terrainBrush'

type Props = ToolProps<MapToolContext, TerrainBrushOptions>

export class PaintMapTool extends MapTool<TerrainBrushOptions> {
  readonly id: string = PAINT_TOOL_ID
  readonly label: string = 'Paint'
  readonly icon: string = 'Paintbrush'
  readonly group = 'terrain'
  readonly family = TERRAIN_TOOLS
  readonly picture = <PaintPicture />
  readonly mode = 'stroke' as const
  readonly shortcut: string | undefined = 'B'
  readonly description: string = 'Paint terrain tiles with modular brush shapes, falloff, noise, and Wang auto-tiling.'
  readonly order: number = 20
  readonly showsChunkGrid: boolean = true
  readonly optionsSlate: ToolSlate | null = { tag: 'TERRAIN', storage: 'brush-tool', width: 540, minWidth: 480, corner: 'top-right' }
  /** Whether this tool removes tiles instead of painting them. */
  readonly erase: boolean = false
  /** The tool doing the opposite, which the brush's Erase switch and eyedropper move to. */
  readonly otherToolId: string = 'erase'

  /** Each paint mode's key (modes installed when Paint is made). */
  readonly keys: readonly ToolKey<TerrainBrushOptions>[] = paintModeRegistry.list().flatMap((m) =>
    m.keybind ? [{ id: m.keybind.id, key: m.keybind.key, label: m.label, whileActive: true, overridesAny: m.keybind.overridesAny, opts: { mode: m.id } }] : []
  )

  get brush() {
    return TERRAIN_BRUSH
  }
  /** Tiles are numbered by the map's own tilesets, so what is painted with is remembered for each map. */
  readonly keepsHere: readonly (keyof TerrainBrushOptions)[] = ['gid', 'mix']
  readonly keeps: readonly (keyof TerrainBrushOptions)[] = ['mode', 'size', 'shape', 'falloff', 'density', 'wang', 'collar']

  get optionsKey(): string {
    return 'terrain-brush'
  }

  /** A held stamp is let go back to the brush; otherwise right-click leaves the tool and the brush keeps its terrain. */
  letGo(props: Props): Partial<TerrainBrushOptions> | null {
    return props.opts.stamp ? { stamp: null, mode: BRUSH_PAINT_MODE.id } : super.letGo(props)
  }

  notice({ ctx, opts }: Props): string | null {
    if (!findPaintMode(opts.mode)) return `Its ${opts.mode} mode is not installed`
    if (!ctx.activeTileLayer) return 'This map has no tile layer to paint on'
    return null
  }

  fix({ ctx, opts, setOpts }: Props): ToolFix | null {
    if (!findPaintMode(opts.mode)) return { label: `Use ${BRUSH_PAINT_MODE.label}`, run: () => setOpts({ mode: BRUSH_PAINT_MODE.id }) }
    if (!ctx.activeTileLayer) return { label: 'Add a tile layer', run: ctx.addTileLayer }
    return null
  }

  defaultOptions(): TerrainBrushOptions {
    return defaultTerrainBrush()
  }

  canvas(props: Props) {
    const mode = findPaintMode(props.opts.mode)
    return mode ? <TerrainPaintLayer props={props} mode={mode} erase={this.erase} /> : null
  }

  /** Its tiles on the left, the brush on the right, in its own Slate the moment it is picked, so nothing opens where you paint. */
  options(props: Props) {
    return <BrushToolPanel tool={this} brush={TERRAIN_BRUSH} props={props} />
  }

  /** Its keys are listed in full in its options; Erase has no list, so it names them here. */
  status(props: Props) {
    return <BrushStatus holding={TERRAIN_BRUSH.holding(props.ctx, props.opts)} what="a terrain" keys={this.erase} />
  }

  palette(props: Props): ToolPaletteSection | null {
    const { ctx, opts, setOpts } = props
    const { tileset, items } = ctx.terrain
    return {
      category: { id: 'terrain', label: 'Terrain', icon: <Paintbrush />, count: items.length, subFilters: [...new Set(items.map((tile) => tile.group))] },
      order: 10,
      controls: (
        <PictureStrip>
          <TerrainBrushPanel {...props} />
        </PictureStrip>
      ),
      items: items.map((tile) => ({
        id: `t-${tile.gid}`,
        label: tile.label,
        group: tile.tileset?.name,
        subFilter: tile.group,
        description: tile.description,
        active: ctx.isActive(this.id) && (opts.gid === tile.gid || opts.mix.some((m) => Number(m.value) === tile.gid)),
        art: <TilesetTileThumb tileset={tile.tileset ?? tileset} gid={tile.gid} fallbackClass={tile.fallbackClass} size={48} />,
        previewArt: <TilesetTileThumb tileset={tile.tileset ?? tileset} gid={tile.gid} fallbackClass={tile.fallbackClass} size={56} />,
        onPick: () => {
          pickEntry(ctx, setOpts, tile)
          ctx.pickTool(this.erase ? this.otherToolId : this.id)
        }
      }))
    }
  }

  tilesetPicked(tileset: Tileset, opts: TerrainBrushOptions): Partial<TerrainBrushOptions> | null {
    const kept = (opts.mix ?? []).filter((m) => inTileset(tileset, Number(m.value)))
    if (kept.length > 0) {
      const nextGid = Number(kept[0]!.value)
      return kept.length === (opts.mix?.length ?? 0) && opts.gid === nextGid ? null : { gid: nextGid, mix: kept }
    }
    return opts.gid !== null && inTileset(tileset, opts.gid)
      ? { mix: [{ value: String(opts.gid), share: 1 }] }
      : opts.gid === null && (opts.mix?.length ?? 0) === 0
        ? null
        : { gid: null, mix: [] }
  }

  armStamp(stamp: ActiveTerrainStamp): Partial<TerrainBrushOptions> | null {
    return { stamp, mode: STAMP_PAINT_MODE.id }
  }
}

registerCanvasTool(new PaintMapTool())
