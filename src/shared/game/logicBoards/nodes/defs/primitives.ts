import {
  LogicNodeDef,
  dataIn,
  dataOut,
  registerLogicNode,
  type LogicNodeIO
} from '../../../../extensions/logicBoards/nodes'
import { compAt, numberValue, type GraphNodeResult, type GraphValue } from '../../../../graphTypes'

const numOf = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback

const strOf = (v: GraphValue | null, fallback = ''): string =>
  v?.kind === 'string' ? v.value : v?.kind === 'ref' ? v.id : fallback

class ValuePrimitiveNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly group = 'Values & Kinds'
  readonly subgroup: string
  readonly icon: string
  readonly tone: 'cyan' | 'accent' | 'ok' | 'default'
  readonly description: string
  readonly order: number
  readonly inputs
  readonly outputs

  constructor(cfg: {
    id: string
    label: string
    subgroup: string
    icon: string
    tone: 'cyan' | 'accent' | 'ok' | 'default'
    type: string
    defaultVal?: GraphValue
    span?: { min: number; max: number; step?: number }
    description: string
    order: number
  }) {
    super()
    this.id = cfg.id
    this.label = cfg.label
    this.subgroup = cfg.subgroup
    this.icon = cfg.icon
    this.tone = cfg.tone
    this.description = cfg.description
    this.order = cfg.order
    this.inputs = [
      dataIn('value', cfg.label, cfg.type, {
        ...(cfg.defaultVal ? { default: cfg.defaultVal } : {}),
        ...(cfg.span ? { span: cfg.span } : {})
      })
    ]
    this.outputs = [dataOut('value', cfg.label, cfg.type)]
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const val = io.input('value')
    return val ? { value: val } : {}
  }
}

class MakeDamageNode extends LogicNodeDef {
  readonly id = 'logic_make_damage'
  readonly label = 'Make Damage'
  readonly group = 'Values & Kinds'
  readonly subgroup = 'Gameplay Kinds'
  readonly icon = 'Flame'
  readonly tone = 'accent' as const
  readonly description = 'Combine a numeric amount and a Damage Type into a structured Damage packet.'
  readonly order = 115
  readonly inputs = [
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [10]), span: { min: 0, max: 999, step: 1 } }),
    dataIn('type', 'Damage Type', 'damageType', { default: { kind: 'ref', refType: 'damageType', id: 'physical' } })
  ]
  readonly outputs = [dataOut('damage', 'Damage', 'damage')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const amount = numOf(io.input('amount'), 10)
    const damageType = strOf(io.input('type'), 'physical') || 'physical'
    return { damage: { kind: 'damage', amount, damageType } }
  }
}

class BreakDamageNode extends LogicNodeDef {
  readonly id = 'logic_break_damage'
  readonly label = 'Break Damage'
  readonly group = 'Values & Kinds'
  readonly subgroup = 'Gameplay Kinds'
  readonly icon = 'Split'
  readonly tone = 'accent' as const
  readonly description = 'Split a Damage packet into its Amount (float) and Damage Type.'
  readonly order = 116
  readonly inputs = [dataIn('damage', 'Damage', 'damage')]
  readonly outputs = [
    dataOut('amount', 'Amount', 'float'),
    dataOut('type', 'Damage Type', 'damageType')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const d = io.input('damage')
    if (d?.kind === 'damage') {
      return {
        amount: numberValue('float', [d.amount]),
        type: { kind: 'ref', refType: 'damageType', id: d.damageType }
      }
    }
    return {
      amount: numberValue('float', [0]),
      type: { kind: 'ref', refType: 'damageType', id: 'physical' }
    }
  }
}

const PRIMITIVES: ConstructorParameters<typeof ValuePrimitiveNode>[0][] = [
  // Scalar & Vector Primitives
  { id: 'logic_float', label: 'Float', subgroup: 'Primitives', icon: 'Hash', tone: 'cyan', type: 'float', defaultVal: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 }, description: 'Constant decimal number.', order: 101 },
  { id: 'logic_int', label: 'Int', subgroup: 'Primitives', icon: 'Hash', tone: 'cyan', type: 'int', defaultVal: numberValue('int', [0]), span: { min: -1000, max: 1000, step: 1 }, description: 'Constant whole integer.', order: 102 },
  { id: 'logic_bool', label: 'Bool', subgroup: 'Primitives', icon: 'ToggleLeft', tone: 'cyan', type: 'bool', defaultVal: numberValue('bool', [1]), description: 'Constant true/false boolean.', order: 103 },
  { id: 'logic_string', label: 'Text', subgroup: 'Primitives', icon: 'Type', tone: 'cyan', type: 'string', defaultVal: { kind: 'string', value: '' }, description: 'Constant text string.', order: 104 },
  { id: 'logic_vec2', label: 'Vector2', subgroup: 'Primitives', icon: 'Move', tone: 'cyan', type: 'vec2', defaultVal: numberValue('vec2', [0, 0]), span: { min: -500, max: 500, step: 1 }, description: '2D coordinate or offset (X, Y).', order: 105 },
  { id: 'logic_vec3', label: 'Vector3', subgroup: 'Primitives', icon: 'Box', tone: 'cyan', type: 'vec3', defaultVal: numberValue('vec3', [0, 0, 0]), span: { min: -500, max: 500, step: 1 }, description: '3D vector (X, Y, Z).', order: 106 },

  // Gameplay Kinds
  { id: 'logic_damage_type', label: 'Damage Type', subgroup: 'Gameplay Kinds', icon: 'Flame', tone: 'accent', type: 'damageType', defaultVal: { kind: 'ref', refType: 'damageType', id: 'piercing' }, description: 'Reference a catalog Damage Type (fire, cold, piercing, etc.).', order: 110 },
  { id: 'logic_item_ref', label: 'Item', subgroup: 'Gameplay Kinds', icon: 'Package', tone: 'accent', type: 'item', description: 'Reference a catalog Item.', order: 111 },
  { id: 'logic_buff_ref', label: 'Buff', subgroup: 'Gameplay Kinds', icon: 'Shield', tone: 'accent', type: 'buff', description: 'Reference a catalog Buff / Status.', order: 112 },
  { id: 'logic_creature_ref', label: 'Creature', subgroup: 'Gameplay Kinds', icon: 'Skull', tone: 'accent', type: 'creature', description: 'Reference a Creature blueprint.', order: 113 },
  { id: 'logic_loot_table_ref', label: 'Loot Table', subgroup: 'Gameplay Kinds', icon: 'Award', tone: 'accent', type: 'lootTable', description: 'Reference a Loot Table.', order: 114 },

  // World, Map & Environment Kinds
  { id: 'logic_biome_ref', label: 'Biome', subgroup: 'World & Map Kinds', icon: 'Trees', tone: 'ok', type: 'biome', description: 'Reference a registered Map Generator Biome (tundra, desert, forest, etc.).', order: 120 },
  { id: 'logic_weather_ref', label: 'Weather', subgroup: 'World & Map Kinds', icon: 'CloudRain', tone: 'ok', type: 'weather', defaultVal: { kind: 'ref', refType: 'weather', id: 'snow' }, description: 'Reference a Weather state (clear, rain, storm, fog, snow, ash, petals, eclipse).', order: 121 },
  { id: 'logic_mood_ref', label: 'Mood Light', subgroup: 'World & Map Kinds', icon: 'Sun', tone: 'ok', type: 'mood', defaultVal: { kind: 'ref', refType: 'mood', id: 'frost' }, description: 'Reference an ambient Mood Light preset (hearth, sanctuary, blight, frost, crimson, arcane, dusk, storm).', order: 121.5 },
  { id: 'logic_map_ref', label: 'Map Reference', subgroup: 'World & Map Kinds', icon: 'Map', tone: 'ok', type: 'mapRef', description: 'Reference a specific World Map, Blueprint, or Active Map.', order: 122 },
  { id: 'logic_map_graph_ref', label: 'Map Graph', subgroup: 'World & Map Kinds', icon: 'Network', tone: 'ok', type: 'mapGraph', description: 'Reference a Map Generator graph recipe to run on a map.', order: 123 },
  { id: 'logic_faction_ref', label: 'Faction', subgroup: 'World & Map Kinds', icon: 'Crown', tone: 'ok', type: 'faction', description: 'Reference a World Faction.', order: 124 },
  { id: 'logic_place_ref', label: 'Place', subgroup: 'World & Map Kinds', icon: 'MapPin', tone: 'ok', type: 'place', description: 'Reference a World Place.', order: 125 },
  { id: 'logic_storyboard_ref', label: 'Storyboard', subgroup: 'World & Map Kinds', icon: 'Film', tone: 'ok', type: 'storyboardRef', description: 'Reference a Storyboard to invoke from a Logic Board.', order: 126 }
]

for (const cfg of PRIMITIVES) {
  registerLogicNode(new ValuePrimitiveNode(cfg), 'builtin')
}
registerLogicNode(new MakeDamageNode(), 'builtin')
registerLogicNode(new BreakDamageNode(), 'builtin')
