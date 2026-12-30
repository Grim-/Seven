import type { ToolProps } from '../../canvasEditor/toolRegistry'
import type { MapStudioToolContext } from './MapStudioTool'
import type { TerrainBrushOptions } from './terrainBrush'
import { TERRAIN_BRUSH } from './brushes/TerrainBrush'

/** The terrain brush's own settings, side by side for a `PictureStrip` (its terrain is picked in its palette). */
export function TerrainBrushPanel(props: ToolProps<MapStudioToolContext, TerrainBrushOptions>) {
  return <>{TERRAIN_BRUSH.settings(props)}</>
}
