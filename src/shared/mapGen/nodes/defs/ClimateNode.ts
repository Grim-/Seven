import { CLIMATE_DEFAULTS, CLIMATE_FIELDS, climateOver, climateReach, landPeak } from 'agent_map_gen'
import { cloneMap, grownArea, partOfIo, rederiveTiles, type AreaInputs, type GraphNodeIO, type GraphNodeLook, type GraphNodePasses, type GridArea, type MapInputSpec, type MapOutputSpec, type MapValue } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { archetypeNodeConfig, archetypeNodeFields, type NodeFieldSet } from '@shared/extensions/mapGen/archetypeFields'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { PassGrid } from '../chunkEdges'
import { numIn } from '../io'
import { mapShape } from '../passKit'
import { mapInPort, mapOutPort } from '../ports'
import { gatherWaterEdges, waterDistanceIn, type WaterEdges } from '../waterDistance'

const CLIMATE: NodeFieldSet = { fields: CLIMATE_FIELDS, defaultConfig: CLIMATE_DEFAULTS }
const fields = archetypeNodeFields(CLIMATE)

/** The map wired in over an area, read with `read`. */
async function mapIn(read: AreaInputs, area: GridArea): Promise<MapValue | null> {
  const value = (await read(area)).input('in')
  return value?.kind === 'map' ? value.map : null
}

/** Where a map is water: off its land, or where its water channel is set. */
async function waterIn(read: AreaInputs, area: GridArea): Promise<Uint8Array> {
  const map = await mapIn(read, area)
  const land = map ? mapShape(map) : null
  const water = map?.channels.water
  return Uint8Array.from({ length: area.columns * area.rows }, (_, i) => (!land || land[i] < 0.5 || (water !== undefined && water[i] > 0) ? 1 : 0))
}

/** What Climate gathers from all of the map: the highest ground on land, and the distance to water along every chunk's edges. */
interface ClimateGathered {
  peak: number
  water: WaterEdges | null
}

export class ClimateNode extends MapPassesNodeDef {
  readonly id = 'climate'
  readonly label = 'Climate'
  readonly group = 'Terrain & Hydrology'
  readonly order = 125
  readonly seeded = true
  readonly description =
    'Gives a map its temperature and moisture: colder toward the cold side and on high ground, wetter near water and drier in the rain shadow of high ground. Reads the map’s land, height and water, so wire it after those.'
  readonly inputs: readonly MapInputSpec[] = [mapInPort(), ...fields.inputs]
  readonly params: readonly ExtensionParamField[] = fields.params
  readonly outputs: readonly MapOutputSpec[] = [mapOutPort()]
  readonly look: GraphNodeLook = { picture: 'out' }

  private config(io: GraphNodeIO): Record<string, unknown> {
    const settings = Object.fromEntries(fields.params.map((p) => [p.id, io.param(p.id)]))
    return archetypeNodeConfig(CLIMATE, settings, (id, lane) => (io.input(id) ? numIn(io, id, 0, lane) : null))
  }

  /**
   * Climate follows the highest ground and the distance to water over all of the map, gathered a chunk at a time; the
   * rain shadow reads its reach upwind around the part.
   */
  readonly passes: GraphNodePasses<GraphNodeIO, ClimateGathered | null> = {
    gather: async (io, read) => {
      const src = io.input('in')
      if (src?.kind !== 'map' || !mapShape(src.map)) return null
      const grid = new PassGrid(io.extent.width, io.extent.height)
      let peak = 0
      for (const area of grid.all()) {
        const map = await mapIn(read, area)
        const land = map ? mapShape(map) : null
        if (map && land) peak = Math.max(peak, landPeak(map.channels.height, land))
      }
      const config = { ...CLIMATE_DEFAULTS, ...this.config(io) }
      return { peak, water: config.moiston ? await gatherWaterEdges(read, grid, waterIn) : null }
    },
    give: async (io, gathered, read) => {
      const src = io.input('in')
      if (src?.kind !== 'map') return {}
      if (!gathered || !mapShape(src.map)) {
        io.issue('The map has no shape channel (land, floor or mask)')
        return {}
      }
      const { width, height } = io.extent
      const config = this.config(io)
      const area = partOfIo(io)
      const around = grownArea(area, climateReach(config), width, height)
      const wider = around.columns === area.columns && around.rows === area.rows ? src.map : await mapIn(read, around)
      const land = wider ? mapShape(wider) : null
      if (!wider || !land) return {}
      const grid = new PassGrid(width, height)
      const dist = gathered.water ? await waterDistanceIn(read, grid, gathered.water, waterIn, area) : new Float32Array(area.columns * area.rows)
      const climate = climateOver({ width, height, area, around, seed: io.seed, land, heightField: wider.channels.height, peak: gathered.peak, dist, config })
      const out = cloneMap(src.map)
      if (climate.temperature) out.channels.temperature = climate.temperature
      if (climate.moisture) out.channels.moisture = climate.moisture
      return { out: { kind: 'map', map: rederiveTiles(out) } }
    }
  }
}

registerMapNode(new ClimateNode())
