import {
  LogicNodeDef,
  dataIn,
  dataOut,
  registerLogicNode,
  type LogicNodeIO
} from '../../../../extensions/logicBoards/nodes'
import { compAt, numberValue, type GraphNodeResult, type GraphValue } from '../../../../graphTypes'

const entityIdOf = (v: GraphValue | null): string => (v?.kind === 'entity' ? v.id : '')
const strOf = (v: GraphValue | null, fallback = ''): string =>
  v?.kind === 'string' ? v.value : v?.kind === 'ref' ? v.id : fallback
const numOf = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback

class GetPlayerNode extends LogicNodeDef {
  readonly id = 'logic_get_player'
  readonly label = 'Get Player'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entities'
  readonly icon = 'User'
  readonly tone = 'accent' as const
  readonly description = 'Explicitly outputs the active Player entity (use only when you specifically want the Player instead of Root.Triggerer).'
  readonly order = 301
  readonly outputs = [dataOut('entity', 'Player', 'entity')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { entity: io.env.services.getPlayer() }
  }
}

class GetPartyNode extends LogicNodeDef {
  readonly id = 'logic_get_party'
  readonly label = 'Get Party'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entities'
  readonly icon = 'Users'
  readonly tone = 'accent' as const
  readonly description = 'Outputs all characters currently in the active party as an Entity List.'
  readonly order = 302
  readonly outputs = [dataOut('entities', 'Party', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { entities: io.env.services.getParty() }
  }
}

class GetEntitiesInRadiusNode extends LogicNodeDef {
  readonly id = 'logic_get_entities_radius'
  readonly label = 'Entities In Radius'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entities'
  readonly icon = 'Radar'
  readonly tone = 'accent' as const
  readonly description = 'Find all entities on a map within Radius tiles of Center (great for AoE traps & auras).'
  readonly order = 303
  readonly inputs = [
    dataIn('map', 'Map', 'mapRef', { optional: true }),
    dataIn('center', 'Center', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('radius', 'Radius', 'float', { default: numberValue('float', [3]), span: { min: 0.5, max: 50, step: 0.5 } })
  ]
  readonly outputs = [dataOut('entities', 'Entities', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const mapRef = strOf(io.input('map'), io.env.activeMapRef)
    const c = io.input('center')
    const center: [number, number] = [numOf(c, io.env.position[0], 0), numOf(c, io.env.position[1], 1)]
    const radius = numOf(io.input('radius'), 3)
    return { entities: io.env.services.getEntitiesInRadius(mapRef, center, radius) }
  }
}

class GetEntityInfoNode extends LogicNodeDef {
  readonly id = 'logic_get_entity_info'
  readonly label = 'Entity Info'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entities'
  readonly icon = 'Info'
  readonly tone = 'accent' as const
  readonly description = 'Inspect an entity to read its Name, Position, HP, and Max HP.'
  readonly order = 304
  readonly inputs = [dataIn('target', 'Entity', 'entity', { wireOnly: true })]
  readonly outputs = [
    dataOut('name', 'Name', 'string'),
    dataOut('position', 'Position', 'vec2'),
    dataOut('hp', 'HP', 'float'),
    dataOut('maxHp', 'Max HP', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const info = io.env.services.getEntityInfo(id)
    return {
      name: { kind: 'string', value: info.name },
      position: numberValue('vec2', [info.position[0], info.position[1]]),
      hp: numberValue('float', [info.hp]),
      maxHp: numberValue('float', [info.maxHp])
    }
  }
}

class HasComponentNode extends LogicNodeDef {
  readonly id = 'logic_has_component'
  readonly label = 'Has Component'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entity Checks'
  readonly icon = 'Boxes'
  readonly tone = 'accent' as const
  readonly description = 'Pure ECS check: true when the Target entity (or its carried items) has the named Component.'
  readonly order = 310
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('component', 'Component', 'string', { default: { kind: 'string', value: 'Key' } })
  ]
  readonly outputs = [dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const comp = strOf(io.input('component'))
    return { has: numberValue('bool', [id && comp && io.env.services.hasComponent(id, comp) ? 1 : 0]) }
  }
}

class HasItemNode extends LogicNodeDef {
  readonly id = 'logic_has_item'
  readonly label = 'Has Item'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entity Checks'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'True when the Target entity carries the specified catalog Item.'
  readonly order = 311
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('item', 'Item', 'item')
  ]
  readonly outputs = [dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const item = strOf(io.input('item'))
    return { has: numberValue('bool', [id && item && io.env.services.hasItem(id, item) ? 1 : 0]) }
  }
}

class GetStatNode extends LogicNodeDef {
  readonly id = 'logic_get_stat'
  readonly label = 'Get Stat'
  readonly group = 'Context & Queries'
  readonly subgroup = 'Entity Checks'
  readonly icon = 'Gauge'
  readonly tone = 'accent' as const
  readonly description = 'Read a numeric stat or skill value from any Target entity.'
  readonly order = 312
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('stat', 'Stat Key', 'string', { default: { kind: 'string', value: 'strength' } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const stat = strOf(io.input('stat'))
    return { value: numberValue('float', [id && stat ? io.env.services.getStat(id, stat) : 0]) }
  }
}

class GetActiveMapNode extends LogicNodeDef {
  readonly id = 'logic_get_active_map'
  readonly label = 'Get Active Map'
  readonly group = 'Context & Queries'
  readonly subgroup = 'World & Maps'
  readonly icon = 'Map'
  readonly tone = 'ok' as const
  readonly description = 'Outputs a MapRef to the currently active live map.'
  readonly order = 320
  readonly outputs = [dataOut('map', 'Active Map', 'mapRef')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { map: { kind: 'ref', refType: 'mapRef', id: io.env.activeMapRef } }
  }
}

class GetFlagNode extends LogicNodeDef {
  readonly id = 'logic_get_flag'
  readonly label = 'Get Flag / Var'
  readonly group = 'Context & Queries'
  readonly subgroup = 'World & Maps'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description = 'Read a saved world flag or variable as text, number, and isSet bool.'
  readonly order = 321
  readonly inputs = [dataIn('key', 'Key', 'string', { default: { kind: 'string', value: '' }, hint: 'flag_name' })]
  readonly outputs = [
    dataOut('isSet', 'Is Set', 'bool'),
    dataOut('text', 'Text', 'string'),
    dataOut('number', 'Number', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const key = strOf(io.input('key')).trim()
    const raw = key ? io.env.services.getFlag(key) : undefined
    const isSet = Boolean(raw)
    const num = typeof raw === 'number' ? raw : Number(raw) || 0
    return {
      isSet: numberValue('bool', [isSet ? 1 : 0]),
      text: { kind: 'string', value: raw === undefined ? '' : String(raw) },
      number: numberValue('float', [num])
    }
  }
}

class GetFactionStandingNode extends LogicNodeDef {
  readonly id = 'logic_get_faction'
  readonly label = 'Faction Standing'
  readonly group = 'Context & Queries'
  readonly subgroup = 'World & Maps'
  readonly icon = 'Crown'
  readonly tone = 'ok' as const
  readonly description = 'Read a Faction power score and diplomatic stance.'
  readonly order = 322
  readonly inputs = [dataIn('faction', 'Faction', 'faction')]
  readonly outputs = [
    dataOut('power', 'Power', 'float'),
    dataOut('stance', 'Stance', 'string')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const f = strOf(io.input('faction'))
    const standing = io.env.services.getFactionStanding(f)
    return {
      power: numberValue('float', [standing.power]),
      stance: { kind: 'string', value: standing.stance }
    }
  }
}

class GetWorldTimeNode extends LogicNodeDef {
  readonly id = 'logic_get_world_time'
  readonly label = 'World Time & Weather'
  readonly group = 'Context & Queries'
  readonly subgroup = 'World & Maps'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'Outputs current day phase (dawn/day/dusk/night), weather, and total minutes.'
  readonly order = 323
  readonly outputs = [
    dataOut('dayPhase', 'Day Phase', 'string'),
    dataOut('weather', 'Weather', 'weather'),
    dataOut('minutes', 'Minutes', 'int')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const t = io.env.services.getWorldTime()
    return {
      dayPhase: { kind: 'string', value: t.dayPhase },
      weather: { kind: 'ref', refType: 'weather', id: t.weather },
      minutes: numberValue('int', [t.minutes])
    }
  }
}

registerLogicNode(new GetPlayerNode(), 'builtin')
registerLogicNode(new GetPartyNode(), 'builtin')
registerLogicNode(new GetEntitiesInRadiusNode(), 'builtin')
registerLogicNode(new GetEntityInfoNode(), 'builtin')
registerLogicNode(new HasComponentNode(), 'builtin')
registerLogicNode(new HasItemNode(), 'builtin')
registerLogicNode(new GetStatNode(), 'builtin')
registerLogicNode(new GetActiveMapNode(), 'builtin')
registerLogicNode(new GetFlagNode(), 'builtin')
registerLogicNode(new GetFactionStandingNode(), 'builtin')
registerLogicNode(new GetWorldTimeNode(), 'builtin')
