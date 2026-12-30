import { ErasePicture } from '../toolPictures'
import { registerCanvasTool, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { PictureStrip } from '../../../canvasEditor/PictureGrid'
import { TERRAIN_BRUSH } from '../brushes/TerrainBrush'
import type { MapToolContext } from '../MapTool'
import type { TerrainBrushOptions } from '../terrainBrush'
import type { ToolPaletteSection } from '../toolPalette'
import { PaintMapTool } from './PaintTool'

/** Paint's brush, removing tiles instead of painting them. */
export class EraseMapTool extends PaintMapTool {
  readonly id = 'erase'
  readonly label = 'Erase'
  readonly icon = 'Eraser'
  readonly picture = <ErasePicture />
  readonly shortcut = undefined
  readonly description = 'Erase tiles using the active brush shape and size.'
  readonly order = 30
  readonly optionsSlate: ToolSlate | null = { tag: 'ERASE', storage: 'active-tool', width: 360, corner: 'top-right' }
  readonly erase = true
  readonly otherToolId = 'paint'
  /** Erasing needs nothing held, so right-click has nothing to let go of. */
  readonly keys: readonly ToolKey<TerrainBrushOptions>[] = []

  palette(): ToolPaletteSection | null {
    return null
  }

  /** Erasing holds no terrain: only the brush's settings. */
  options(props: ToolProps<MapToolContext, TerrainBrushOptions>) {
    return <PictureStrip grid={this.optionsSlate !== null}>{TERRAIN_BRUSH.settings(props)}</PictureStrip>
  }

  armStamp(): null {
    return null
  }
}

registerCanvasTool(new EraseMapTool())
