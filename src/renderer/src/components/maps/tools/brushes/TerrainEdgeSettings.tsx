import { PictureSwitch } from '../../../canvasEditor/PictureGrid'
import type { TerrainBrushOptions } from '../terrainBrush'
import { BlendPicture, SandCoastPicture } from '../toolPictures'

/** How the terrain brush's paint meets what is around it: side by side for a `PictureStrip`. */
export function TerrainEdgeSettings({ opts, setOpts }: { opts: TerrainBrushOptions; setOpts: (patch: Partial<TerrainBrushOptions>) => void }) {
  return (
    <>
      <PictureSwitch picture={<BlendPicture on={opts.wang} />} label="Blend" hint="Blends each painted tile into its neighbours with the tileset's blend tiles" on={opts.wang} onChange={(wang) => setOpts({ wang })} />
      <PictureSwitch picture={<SandCoastPicture on={opts.collar} />} label="Sand coast" hint="Rings painted land with the tileset's coast where it meets water (set on the tileset picture)" on={opts.collar} onChange={(collar) => setOpts({ collar })} />
    </>
  )
}
