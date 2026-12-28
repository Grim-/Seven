import { grownArea, sharedArea, type AreaInputs, type GraphNodeIO, type GridArea, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { dropletsOver, hydraulicReach, hydraulicTile, type ErodedArea, type HydraulicErosionOptions } from '../../erosion'
import { ErosionNodeDef, spreadHeightIn, type ErosionScale } from '../kinds/ErosionNodeDef'
import { numIn } from '../io'
import { keptToMap, passChunksOver } from '../passes'
import { FloatPort, IntPort, heightOrMapPort } from '../ports'

/** A tile's droplets worked out, by the tile's top-left cell: kept while the areas next to it are eroded. */
type TileRuns = Map<string, { over: GridArea; eroded: ErodedArea }>

export class HydraulicErosionNode extends ErosionNodeDef<TileRuns> {
  readonly id = 'erosion_hydraulic'
  readonly label = 'Hydraulic Erosion'
  readonly order = 133
  readonly seeded = true
  readonly description =
    'Simulates rain droplets carving gullies and depositing alluvial sediment fans across any Height field or Map. Outputs sculpted Height plus Erosion and Sediment masks for material/biome blending.'
  readonly inputs: readonly MapInputSpec[] = [
    heightOrMapPort(),
    new IntPort('droplets', 'Droplets', { default: 12000, span: { min: 500, max: 100000, step: 500 }, hint: 'Simulated rain droplets (auto-scaled for Draft resolution).' }),
    new FloatPort('rain', 'Rain', { default: 1, span: { min: 0.1, max: 3, step: 0.1 }, section: 'Erosion' }),
    new FloatPort('erodeSpeed', 'Erode Speed', { default: 0.3, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Erosion' }),
    new FloatPort('depositSpeed', 'Deposit Speed', { default: 0.3, span: { min: 0.05, max: 1, step: 0.05 }, section: 'Erosion' }),
    new FloatPort('evaporate', 'Evaporation', { default: 0.02, span: { min: 0.005, max: 0.2, step: 0.005 }, section: 'Erosion' }),
    new IntPort('radius', 'Brush Radius', { default: 3, span: { min: 1, max: 6, step: 1 }, section: 'Erosion' })
  ]
  readonly takenPort: MapOutputSpec = new FloatPort('erosion', 'Erosion (Gullies)', { hint: 'Normalized 0–1 mask of carved channels and steep cuts.' })
  readonly laidPort: MapOutputSpec = new FloatPort('sediment', 'Sediment (Fans)', { hint: 'Normalized 0–1 mask of alluvial deposition fans.' })

  keep(): TileRuns {
    return new Map()
  }

  /**
   * Droplets fall tile by tile (the map's pass chunks), each tile's on their own; an area is its ground plus what every
   * tile whose droplets reach it changed. Tiles worked out stay in `kept` until the areas go past them.
   */
  async erode(io: GraphNodeIO, read: AreaInputs, area: GridArea, scale: ErosionScale, kept: TileRuns): Promise<ErodedArea> {
    const { width, height } = io.extent
    const opts: HydraulicErosionOptions = {
      droplets: Math.round(numIn(io, 'droplets', 12000)),
      rain: numIn(io, 'rain', 1),
      erodeSpeed: numIn(io, 'erodeSpeed', 0.3),
      depositSpeed: numIn(io, 'depositSpeed', 0.3),
      evaporate: numIn(io, 'evaporate', 0.02),
      radius: Math.round(numIn(io, 'radius', 3))
    }
    const reach = hydraulicReach(opts.radius)
    const total = dropletsOver(width, height, opts.droplets)
    const out = await spreadHeightIn(read, area, scale)
    const eroded = new Float32Array(out.length)
    const deposited = new Float32Array(out.length)
    const tiles = [...passChunksOver(grownArea(area, reach, width, height))].map((t) => keptToMap(t, width, height))
    for (const [key, run] of kept) if (run.over.row + run.over.rows <= area.row - reach) kept.delete(key)
    for (const tile of tiles) {
      const key = `${tile.column},${tile.row}`
      let run = kept.get(key)
      if (!run) {
        const over = grownArea(tile, reach, width, height)
        run = { over, eroded: hydraulicTile(await spreadHeightIn(read, over, scale), over, tile, io.extent, io.seed, total, opts) }
        kept.set(key, run)
      }
      const both = sharedArea(area, run.over)
      if (!both) continue
      for (let r = both.row; r < both.row + both.rows; r++) {
        for (let c = both.column; c < both.column + both.columns; c++) {
          const o = (r - area.row) * area.columns + c - area.column
          const i = (r - run.over.row) * run.over.columns + c - run.over.column
          out[o] += run.eroded.height[i]
          eroded[o] += run.eroded.eroded[i]
          deposited[o] += run.eroded.deposited[i]
        }
      }
    }
    return { height: out, eroded, deposited }
  }
}

registerMapNode(new HydraulicErosionNode())
