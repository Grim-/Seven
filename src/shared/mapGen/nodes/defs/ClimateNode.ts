import { CLIMATE_DEFAULTS, CLIMATE_FIELDS, computeClimate } from 'agent_map_gen'
import { cloneMap, rederiveTiles, type GraphInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { archetypeNodeConfig, archetypeNodeFields, type NodeFieldSet } from '@shared/extensions/mapGen/archetypeFields'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_TYPE, numIn } from '../io'

const CLIMATE: NodeFieldSet = { fields: CLIMATE_FIELDS, defaultConfig: CLIMATE_DEFAULTS }
const fields = archetypeNodeFields(CLIMATE)

export class ClimateNode extends MapNodeDef {
  readonly id = 'climate'
  readonly label = 'Climate'
  readonly group = 'Modifiers'
  readonly order = 125
  readonly seeded = true
  readonly description =
    'Gives a map its temperature and moisture: colder toward the cold side and on high ground, wetter near water and drier in the rain shadow of high ground. Reads the map’s land, height and water, so wire it after those.'
  readonly inputs: readonly GraphInputSpec[] = [{ id: 'in', label: 'Map', hint: 'The map to give a climate.', type: MAP_TYPE }, ...fields.inputs]
  readonly params: readonly ExtensionParamField[] = fields.params
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Map', hint: 'The map with temperature and moisture.', type: MAP_TYPE }]
  readonly look: GraphNodeLook = { picture: 'out' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    if (src?.kind !== 'map') return {}
    const { width, height, channels } = src.map
    if (!channels.land) {
      io.issue('The map has no land channel')
      return {}
    }
    const settings = Object.fromEntries(fields.params.map((p) => [p.id, io.param(p.id)]))
    const config = archetypeNodeConfig(CLIMATE, settings, (id, lane) => (io.input(id) ? numIn(io, id, 0, lane) : null))
    const climate = computeClimate({ width, height, seed: io.seed, land: channels.land, heightField: channels.height, water: channels.water, config })
    const out = cloneMap(src.map)
    if (climate.temperature) out.channels.temperature = climate.temperature
    if (climate.moisture) out.channels.moisture = climate.moisture
    return { out: { kind: 'map', map: rederiveTiles(out) } }
  }
}

registerMapNode(new ClimateNode())
