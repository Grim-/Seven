import { PictureSwitch } from '../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../canvasEditor/toolRegistry'
import { BlendPicture, SandCoastPicture } from './toolPictures'
import type { MapStudioToolContext } from './MapStudioTool'
import { PAINT_TOOL_ID, type TerrainBrushOptions } from './terrainBrush'
import { PaintBrushSettings } from './brushes/PaintBrushSettings'
import { useTerrainTarget } from './layers/useTerrainTarget'

/**
 * The terrain brush's own settings, shared by Paint and Erase, side by side for a `PictureStrip`: how it paints
 * (`PaintBrushSettings`), then the edge switches (its terrain is picked in its palette).
 */
export function TerrainBrushPanel(props: ToolProps<MapStudioToolContext, TerrainBrushOptions>) {
  const { opts, setOpts } = props
  const target = useTerrainTarget(props)
  return (
    <>
      <PaintBrushSettings toolId={PAINT_TOOL_ID} target={target} opts={opts} setOpts={setOpts} />
      <PictureSwitch picture={<BlendPicture on={opts.wang} />} label="Blend" hint="Blends each painted tile into its neighbours with the tileset's blend tiles" on={opts.wang} onChange={(wang) => setOpts({ wang })} />
      <PictureSwitch picture={<SandCoastPicture on={opts.collar} />} label="Sand coast" hint="Rings painted land with the tileset's coast where it meets water (set on the tileset picture)" on={opts.collar} onChange={(collar) => setOpts({ collar })} />
    </>
  )
}
