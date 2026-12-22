import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class RunMapGraphNode extends LogicNodeDef {
  readonly id = 'logic_run_map_graph'
  readonly label = 'Run Map Graph'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Map'
  readonly tone = 'ok' as const
  readonly description =
    'Runs any assigned Map Generator graph onto the wired Target Map (Active Map or specific World Map), passing optional Biome, Weather, and Seed overrides.'
  readonly order = 601
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { hint: 'Wire Root.Active Map or a specific World MapRef' }),
    dataIn('graph', 'Map Graph', 'mapGraph'),
    dataIn('biomeOverride', 'Biome Override', 'biome', { optional: true }),
    dataIn('weatherOverride', 'Weather Override', 'weather', { optional: true }),
    dataIn('seed', 'Seed', 'int', { optional: true, default: numberValue('int', [0]), span: { min: 0, max: 99999, step: 1 } })
  ]
  readonly outputs = [
    execOut('done', 'Done'),
    execOut('failed', 'Failed')
  ]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const graphId = strOf(io.input('graph'))
    const biomeOverride = strOf(io.input('biomeOverride')) || undefined
    const weatherOverride = strOf(io.input('weatherOverride')) || undefined
    const seedVal = io.input('seed')
    const seed = seedVal ? Math.round(numOf(seedVal, 0)) : undefined
    const res = io.env.services.runMapGraph({ targetMap, graphId, biomeOverride, weatherOverride, seed })
    io.note(res.summary, res.ok ? 'pass' : 'fail')
    io.fire(res.ok ? 'done' : 'failed')
  }
}

registerLogicNode(new RunMapGraphNode(), 'builtin')
