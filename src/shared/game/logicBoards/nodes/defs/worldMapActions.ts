import {
  LogicNodeDef,
  dataIn,
  dataOut,
  execIn,
  execOut,
  registerLogicNode,
  type LogicNodeIO
} from '../../../../extensions/logicBoards/nodes'
import { compAt, numberValue, type GraphValue } from '../../../../graphTypes'

const numOf = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback
const boolOf = (v: GraphValue | null, fallback = false): boolean =>
  v?.kind === 'number' && v.lanes[0] !== undefined ? compAt(v.lanes[0], 0, 1) > 0 : fallback
const strOf = (v: GraphValue | null, fallback = ''): string => {
  if (!v) return fallback
  if (v.kind === 'string') return v.value
  if (v.kind === 'ref') return v.id
  if (v.kind === 'biome') return String(Math.round(compAt(v.id, 0, 1)))
  return fallback
}

class RunMapGraphNode extends LogicNodeDef {
  readonly id = 'logic_run_map_graph'
  readonly label = 'Run Map Graph'
  readonly group = 'World & Map'
  readonly subgroup = 'Map Mutation'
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

class SetMapWeatherNode extends LogicNodeDef {
  readonly id = 'logic_set_map_weather'
  readonly label = 'Set Map Weather'
  readonly group = 'World & Map'
  readonly subgroup = 'Map Mutation'
  readonly icon = 'CloudSnow'
  readonly tone = 'ok' as const
  readonly description = 'Mutates the weather and atmosphere on the wired Target Map (e.g. turn the Active Map freezing cold / blizzard).'
  readonly order = 602
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('weather', 'Weather', 'weather', { default: { kind: 'ref', refType: 'weather', id: 'blizzard' } }),
    dataIn('mood', 'Mood', 'string', { optional: true, default: { kind: 'string', value: '' } }),
    dataIn('intensity', 'Intensity', 'float', { default: numberValue('float', [1]), span: { min: 0, max: 2, step: 0.1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const weather = strOf(io.input('weather'), 'clear')
    const mood = strOf(io.input('mood'))
    const intensity = numOf(io.input('intensity'), 1)
    io.note(io.env.services.setMapWeather(targetMap, weather, mood, intensity), 'pass')
    io.fire('next')
  }
}

class ToggleMapLayerNode extends LogicNodeDef {
  readonly id = 'logic_toggle_map_layer'
  readonly label = 'Toggle Map Layer'
  readonly group = 'World & Map'
  readonly subgroup = 'Map Mutation'
  readonly icon = 'Layers'
  readonly tone = 'ok' as const
  readonly description = 'Show or hide a named layer (secret door, bridge, fog) on the wired Target Map.'
  readonly order = 603
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('layerId', 'Layer ID', 'string', { default: { kind: 'string', value: 'secret_door' } }),
    dataIn('visible', 'Visible', 'bool', { default: numberValue('bool', [1]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const layerId = strOf(io.input('layerId'))
    const visible = boolOf(io.input('visible'), true)
    io.note(io.env.services.toggleMapLayer(targetMap, layerId, visible), 'pass')
    io.fire('next')
  }
}

class SpawnEntityNode extends LogicNodeDef {
  readonly id = 'logic_spawn_entity'
  readonly label = 'Spawn Entities'
  readonly group = 'World & Map'
  readonly subgroup = 'Spawning & VFX'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Spawn Count creatures at Position on Target Map and output the spawned Entity List.'
  readonly order = 610
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('creature', 'Creature', 'creature'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 32, step: 1 } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('spawned', 'Spawned', 'entityList')
  ]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)]
    const creature = strOf(io.input('creature'))
    const count = Math.max(1, Math.min(32, Math.round(numOf(io.input('count'), 1))))
    const res = io.env.services.spawnEntity(targetMap, pt, creature, count)
    io.note(res.summary, 'pass')
    io.fire('next', { spawned: { kind: 'entityList', ids: res.ids } })
  }
}

class ControlSpawnerNode extends LogicNodeDef {
  readonly id = 'logic_control_spawner'
  readonly label = 'Control Spawner'
  readonly group = 'World & Map'
  readonly subgroup = 'Spawning & VFX'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Trigger, enable, disable, or reset a named Map Spawner on Target Map.'
  readonly order = 611
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('spawnerId', 'Spawner ID', 'string', { default: { kind: 'string', value: '' } }),
    dataIn('action', 'Action', 'string', { default: { kind: 'string', value: 'trigger' }, hint: 'trigger / enable / disable' })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    io.note(io.env.services.controlSpawner(targetMap, strOf(io.input('spawnerId')), strOf(io.input('action'), 'trigger')), 'pass')
    io.fire('next')
  }
}

class PlayVfxCueNode extends LogicNodeDef {
  readonly id = 'logic_play_vfx'
  readonly label = 'Play VFX Cue'
  readonly group = 'World & Map'
  readonly subgroup = 'Spawning & VFX'
  readonly icon = 'Sparkles'
  readonly tone = 'ok' as const
  readonly description = 'Spawn a VFX Studio prefab at Position on Target Map.'
  readonly order = 612
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('prefab', 'VFX Prefab', 'string', { default: { kind: 'string', value: '' } }),
    dataIn('intensity', 'Intensity', 'float', { default: numberValue('float', [1]), span: { min: 0.1, max: 3, step: 0.1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)]
    io.note(io.env.services.playVfx(targetMap, pt, strOf(io.input('prefab')), numOf(io.input('intensity'), 1)), 'pass')
    io.fire('next')
  }
}

class SetFlagNode extends LogicNodeDef {
  readonly id = 'logic_set_flag'
  readonly label = 'Set Flag / Var'
  readonly group = 'World & Map'
  readonly subgroup = 'World State'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description = 'Persist a flag or variable on the active World Save.'
  readonly order = 620
  readonly inputs = [
    execIn(),
    dataIn('key', 'Key', 'string', { default: { kind: 'string', value: '' } }),
    dataIn('value', 'Value', 'string', { default: { kind: 'string', value: 'true' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim()
    const val = strOf(io.input('value'), 'true')
    if (key) {
      io.env.services.setFlag(key, val === 'true' ? true : val === 'false' ? false : val)
      io.note(`Set "${key}" = ${val}`, 'pass')
    } else {
      io.issue('Set Flag has an empty Key')
      io.note('Skipped Set Flag: empty key', 'fail')
    }
    io.fire('next')
  }
}

class FactionShiftNode extends LogicNodeDef {
  readonly id = 'logic_faction_shift'
  readonly label = 'Faction Shift'
  readonly group = 'World & Map'
  readonly subgroup = 'World State'
  readonly icon = 'Crown'
  readonly tone = 'ok' as const
  readonly description = 'Adjust Faction power, diplomatic stance, or post a notice to the World Board.'
  readonly order = 621
  readonly inputs = [
    execIn(),
    dataIn('faction', 'Faction', 'faction'),
    dataIn('powerDelta', 'Power Delta', 'float', { default: numberValue('float', [5]), span: { min: -100, max: 100, step: 1 } }),
    dataIn('stance', 'Stance', 'string', { optional: true, default: { kind: 'string', value: '' } }),
    dataIn('notice', 'Board Notice', 'string', { optional: true, default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    io.note(
      io.env.services.factionShift(
        strOf(io.input('faction')),
        numOf(io.input('powerDelta'), 0),
        strOf(io.input('stance')),
        strOf(io.input('notice'))
      ),
      'pass'
    )
    io.fire('next')
  }
}

class AdvanceClockNode extends LogicNodeDef {
  readonly id = 'logic_advance_clock'
  readonly label = 'Advance Clock'
  readonly group = 'World & Map'
  readonly subgroup = 'World State'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'Advance the World Almanac clock by Minutes.'
  readonly order = 622
  readonly inputs = [
    execIn(),
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    io.note(io.env.services.advanceClock(Math.round(numOf(io.input('minutes'), 60))), 'pass')
    io.fire('next')
  }
}

class LogAlmanacNode extends LogicNodeDef {
  readonly id = 'logic_log_almanac'
  readonly label = 'Log Almanac'
  readonly group = 'World & Map'
  readonly subgroup = 'World State'
  readonly icon = 'BookOpen'
  readonly tone = 'ok' as const
  readonly description = 'Record a permanent entry in the World Almanac & Chronicle.'
  readonly order = 623
  readonly inputs = [
    execIn(),
    dataIn('text', 'Entry Text', 'string', { default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    io.note(io.env.services.logAlmanac(strOf(io.input('text'))), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new RunMapGraphNode(), 'builtin')
registerLogicNode(new SetMapWeatherNode(), 'builtin')
registerLogicNode(new ToggleMapLayerNode(), 'builtin')
registerLogicNode(new SpawnEntityNode(), 'builtin')
registerLogicNode(new ControlSpawnerNode(), 'builtin')
registerLogicNode(new PlayVfxCueNode(), 'builtin')
registerLogicNode(new SetFlagNode(), 'builtin')
registerLogicNode(new FactionShiftNode(), 'builtin')
registerLogicNode(new AdvanceClockNode(), 'builtin')
registerLogicNode(new LogAlmanacNode(), 'builtin')
