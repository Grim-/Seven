import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { TilesetTileThumb } from '../../TilesetTileThumb'
import type { MapStudioToolContext } from '../MapStudioTool'
import { TerrainBrushPanel } from '../TerrainBrushPanel'
import { BRUSH_MAX_SIZE, type TerrainBrushOptions } from '../terrainBrush'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushMixEntry } from './MapBrush'

/** Paints terrain tiles: one terrain at a time, with the brush's mode, shape and edges. */
export class TerrainBrush extends MapBrush<MapStudioToolContext, TerrainBrushOptions> {
  readonly id = 'terrain'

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
    return opts.gid === null ? [] : [{ value: String(opts.gid), share: 1 }]
  }

  /** Picking a terrain of another tileset makes that tileset the active one, so the brush blends with its data. */
  withMix(ctx: MapStudioToolContext, _opts: TerrainBrushOptions, mix: readonly BrushMixEntry[]): Partial<TerrainBrushOptions> {
    const gid = mix[0] ? Number(mix[0].value) : null
    const item = ctx.terrain.items.find((t) => t.gid === gid)
    if (item?.tileset && item.tileset.id !== ctx.activeTileset?.id) ctx.pickTileset(item.tileset.id)
    return { gid }
  }

  adjusts(): readonly BrushAdjust<TerrainBrushOptions>[] {
    return [sizeAdjust<TerrainBrushOptions>(BRUSH_MAX_SIZE)]
  }

  settings(props: ToolProps<MapStudioToolContext, TerrainBrushOptions>) {
    return <TerrainBrushPanel {...props} />
  }
}

export const TERRAIN_BRUSH = new TerrainBrush()
