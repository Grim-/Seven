import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { TilesetTileThumb } from '../../TilesetTileThumb'
import type { MapStudioToolContext } from '../MapStudioTool'
import { BRUSH_MAX_SIZE, inTileset, PAINT_TOOL_ID, type TerrainBrushOptions } from '../terrainBrush'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushGesture, type BrushMixEntry, type BrushSettingGroup } from './MapBrush'
import { PaintFootprintSettings, PaintModeSettings, usesFootprint } from './PaintBrushSettings'
import { TerrainBrushSample } from './TerrainBrushSample'
import { TerrainEdgeSettings } from './TerrainEdgeSettings'

type Props = ToolProps<MapStudioToolContext, TerrainBrushOptions>

/** The options holding `mix`, its first entry the main terrain. */
const holding = (mix: readonly BrushMixEntry[]): Pick<TerrainBrushOptions, 'gid' | 'mix'> => ({ gid: mix[0] ? Number(mix[0].value) : null, mix: [...mix] })

/** Paints terrain tiles: a single terrain or a Ctrl-picked multi-terrain weighted mix blended seamlessly via Wang auto-tiling. */
export class TerrainBrush extends MapBrush<MapStudioToolContext, TerrainBrushOptions> {
  readonly id = 'terrain'
  override readonly mixes = true

  choices(ctx: MapStudioToolContext): LibraryChoice[] {
    const { tileset, items } = ctx.terrain
    return items.map((item) => ({
      value: String(item.gid),
      label: item.label,
      group: item.tileset?.name ?? item.group,
      tags: [item.group],
      hint: item.description,
      picture: <TilesetTileThumb tileset={item.tileset ?? tileset} gid={item.gid} fallbackClass={item.fallbackClass} size={40} />
    }))
  }

  mix(opts: TerrainBrushOptions): readonly BrushMixEntry[] {
    if (opts.mix && opts.mix.length > 0) return opts.mix
    return opts.gid === null ? [] : [{ value: String(opts.gid), share: 1 }]
  }

  /**
   * Picking a terrain from another tileset switches to that tileset and filters the mix to terrains in that tileset
   * so Wang auto-blending always shares one coherent blend table.
   */
  withMix(ctx: MapStudioToolContext, _opts: TerrainBrushOptions, mix: readonly BrushMixEntry[]): Partial<TerrainBrushOptions> {
    if (mix.length === 0) return { gid: null, mix: [] }
    const newestGid = Number(mix[mix.length - 1]!.value)
    const newestItem = ctx.terrain.items.find((t) => t.gid === newestGid)
    const targetTileset = newestItem?.tileset ?? ctx.activeTileset
    if (targetTileset && targetTileset.id !== ctx.activeTileset?.id) {
      ctx.pickTileset(targetTileset.id)
    }
    return holding(targetTileset ? mix.filter((m) => inTileset(targetTileset, Number(m.value))) : mix)
  }

  /** A tile is there while one of the map's tilesets has it (any of its tiles can be picked off the map); without tilesets, the plain terrains are. */
  has({ map, terrain }: MapStudioToolContext, value: string): boolean {
    const gid = Number(value)
    return map.tilesets.some((set) => inTileset(set, gid)) || terrain.items.some((item) => item.gid === gid)
  }

  /** Leaves the active tileset as it is, unlike picking a mix. */
  override fitted(ctx: MapStudioToolContext, opts: TerrainBrushOptions): Partial<TerrainBrushOptions> | null {
    const mix = this.mix(opts)
    const there = mix.filter((m) => this.has(ctx, m.value))
    return there.length === mix.length ? null : holding(there)
  }

  adjusts(): readonly BrushAdjust<TerrainBrushOptions>[] {
    return [sizeAdjust<TerrainBrushOptions>(BRUSH_MAX_SIZE)]
  }

  override settingGroups({ ctx, opts, setOpts }: Props): readonly BrushSettingGroup[] {
    const target = ctx.activeTileLayer ? { stamp: opts.stamp, openStamps: ctx.openGenerator } : null
    return [
      { id: 'mode', body: <PaintModeSettings toolId={PAINT_TOOL_ID} target={target} opts={opts} setOpts={setOpts} /> },
      ...(usesFootprint(opts) ? [{ id: 'brush', body: <PaintFootprintSettings opts={opts} setOpts={setOpts} /> }] : []),
      { id: 'edges', body: <TerrainEdgeSettings opts={opts} setOpts={setOpts} /> }
    ]
  }

  override sample(props: Props) {
    return <TerrainBrushSample {...props} />
  }

  override gestures(): readonly BrushGesture[] {
    return [
      { keys: 'Shift+Drag', label: 'Erase' },
      { keys: 'Ctrl+Shift+Drag', label: 'Erase held' },
      { keys: 'Alt+Click', label: 'Pick tile' },
      { keys: 'Right-click', label: 'Leave' }
    ]
  }
}

export const TERRAIN_BRUSH = new TerrainBrush()
