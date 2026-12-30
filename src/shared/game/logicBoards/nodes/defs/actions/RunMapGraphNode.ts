import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, runPath, waitFor, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { mapRecipeRegistry } from '../../../../../extensions/mapGen/recipes'
import { inlineKey, numberValue, propertyInputs, type GraphValue, type MapInputSpec } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

/** The graph type Biome Override fills in. */
const BIOME = 'biome'

const mapPropPort = (property: string) => `set:${property}`

class RunMapGraphNode extends LogicNodeDef {
  readonly id = 'logic_run_map_graph'
  readonly label = 'Run Map Graph'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Map'
  readonly tone = 'ok' as const
  readonly description =
    'Runs any Map Generator or Map Mutator onto the wired Target Map (Current Map or a specific World Map), exposing that graph’s own Properties alongside Biome, Weather, and Seed overrides.'
  readonly order = 601
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { hint: 'Wire Current Map or pick a specific World Map' }),
    dataIn('graph', 'Map Graph', 'mapGraph', { hint: 'Which Map Generator or Map Mutator to run' }),
    dataIn('biomeOverride', 'Biome Override', BIOME, { optional: true, section: 'Overrides', hint: 'Given to every Biome property of the graph' }),
    dataIn('weatherOverride', 'Weather Override', 'weather', { optional: true, section: 'Overrides' }),
    dataIn('layer', 'Map Layer', 'string', { optional: true, section: 'Overrides', hint: 'Map layer generated into; left out, uses the map’s main layer' }),
    dataIn('seed', 'Seed', 'int', { optional: true, section: 'Overrides', default: numberValue('int', [0]), span: { min: 0, max: 99999, step: 1 } })
  ]
  readonly outputs = [
    execOut('done', 'Done'),
    execOut('failed', 'Failed')
  ]

  private graphPropertiesOf(id: unknown): MapInputSpec[] {
    const key = typeof id === 'string' ? id.trim() : ''
    if (!key) return []
    const recipe = mapRecipeRegistry.get(key)
    return recipe ? propertyInputs(recipe.graph) : []
  }

  inputsFor(params: Record<string, unknown>): readonly MapInputSpec[] {
    return this.graphPropertiesOf(params[inlineKey('graph')] ?? params.graph).map((p) => ({
      ...p,
      id: mapPropPort(p.id),
      section: p.section ?? 'Graph Properties'
    }))
  }

  *execute(io: LogicNodeIO): LogicSteps {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const graphId = strOf(io.input('graph'))
    const biome = io.input('biomeOverride')
    const weatherOverride = strOf(io.input('weatherOverride')) || undefined
    const seedVal = io.input('seed')
    const seed = seedVal ? Math.round(numOf(seedVal, 0)) : undefined
    const inputs: Record<string, GraphValue> = {}
    const properties = this.graphPropertiesOf(graphId)
    for (const p of properties) {
      const value = (p.type.type === BIOME && biome) || io.input(mapPropPort(p.id))
      if (value) inputs[p.id] = value
    }
    if (biome && !properties.some((p) => p.type.type === BIOME)) io.issue('Run Map Graph has a Biome Override, but its graph has no Biome property to take it')
    const res = yield* waitFor(io.env.services.runMapGraph({
      targetMap,
      layer: strOf(io.input('layer')),
      graphId,
      weatherOverride,
      seed,
      ...(Object.keys(inputs).length > 0 ? { inputs } : {})
    }))
    io.note(res.summary, res.ok ? 'pass' : 'fail')
    yield* runPath(res.ok ? 'done' : 'failed')
  }
}

registerLogicNode(new RunMapGraphNode(), 'builtin')
