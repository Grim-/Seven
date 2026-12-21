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

const entityIdOf = (v: GraphValue | null): string => (v?.kind === 'entity' ? v.id : '')
const numOf = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback
const strOf = (v: GraphValue | null, fallback = ''): string =>
  v?.kind === 'string' ? v.value : v?.kind === 'ref' ? v.id : fallback

class DealDamageNode extends LogicNodeDef {
  readonly id = 'logic_deal_damage'
  readonly label = 'Deal Damage'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Health & Status'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Deal a Damage packet (or numeric amount) to the wired Target entity. Wire Root.Triggerer for reusable traps.'
  readonly order = 501
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true, hint: 'Wire Root.Triggerer, ForEach.Entity, or Get Player' }),
    dataIn('damage', 'Damage', 'damage', { default: { kind: 'damage', amount: 10, damageType: 'piercing' } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('dealt', 'Dealt', 'float')
  ]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Deal Damage requires a wired Target entity')
      io.note('Skipped Deal Damage: Target is unwired', 'fail')
      io.fire('next', { dealt: numberValue('float', [0]) })
      return
    }
    const dmgVal = io.input('damage')
    const amount = dmgVal?.kind === 'damage' ? dmgVal.amount : numOf(dmgVal, 10)
    const damageType = dmgVal?.kind === 'damage' ? dmgVal.damageType : 'physical'
    const res = io.env.services.dealDamage(targetId, amount, damageType)
    io.note(res.summary, 'pass')
    io.fire('next', { dealt: numberValue('float', [res.dealt]) })
  }
}

class HealNode extends LogicNodeDef {
  readonly id = 'logic_heal'
  readonly label = 'Heal Entity'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Health & Status'
  readonly icon = 'Heart'
  readonly tone = 'accent' as const
  readonly description = 'Restore HP to the wired Target entity.'
  readonly order = 502
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [15]), span: { min: 0, max: 999, step: 1 } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('healed', 'Healed', 'float')
  ]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Heal Entity requires a wired Target entity')
      io.note('Skipped Heal: Target is unwired', 'fail')
      io.fire('next', { healed: numberValue('float', [0]) })
      return
    }
    const res = io.env.services.heal(targetId, numOf(io.input('amount'), 15))
    io.note(res.summary, 'pass')
    io.fire('next', { healed: numberValue('float', [res.healed]) })
  }
}

class ModifyBuffNode extends LogicNodeDef {
  readonly id = 'logic_modify_buff'
  readonly label = 'Modify Buff'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Health & Status'
  readonly icon = 'Shield'
  readonly tone = 'accent' as const
  readonly description = 'Apply or remove a catalog Buff on the wired Target entity.'
  readonly order = 503
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('buff', 'Buff', 'buff'),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'apply' },
      choices: [
        { value: 'apply', label: 'Apply' },
        { value: 'remove', label: 'Remove' }
      ]
    }),
    dataIn('stacks', 'Stacks', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 99, step: 1 } }),
    dataIn('rounds', 'Rounds', 'int', { default: numberValue('int', [3]), span: { min: 0, max: 99, step: 1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Modify Buff requires a wired Target entity')
      io.note('Skipped Modify Buff: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    const buffId = strOf(io.input('buff'))
    const action = strOf(io.input('action'), 'apply')
    const stacks = Math.round(numOf(io.input('stacks'), 1))
    const rounds = Math.round(numOf(io.input('rounds'), 3))
    io.note(io.env.services.modifyBuff(targetId, buffId, action, stacks, rounds), 'pass')
    io.fire('next')
  }
}

class ModifyInventoryNode extends LogicNodeDef {
  readonly id = 'logic_modify_inventory'
  readonly label = 'Give / Take Item'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Inventory & Loot'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'Add or remove Count of a catalog Item on the wired Target entity.'
  readonly order = 510
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('item', 'Item', 'item'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 } }),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'give' },
      choices: [
        { value: 'give', label: 'Give' },
        { value: 'take', label: 'Take' }
      ]
    })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Give / Take Item requires a wired Target entity')
      io.note('Skipped Inventory: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(
      io.env.services.modifyInventory(
        targetId,
        strOf(io.input('item')),
        Math.round(numOf(io.input('count'), 1)),
        strOf(io.input('action'), 'give')
      ),
      'pass'
    )
    io.fire('next')
  }
}

class RollLootNode extends LogicNodeDef {
  readonly id = 'logic_roll_loot'
  readonly label = 'Roll Loot Table'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Inventory & Loot'
  readonly icon = 'Award'
  readonly tone = 'accent' as const
  readonly description = 'Roll a Loot Table and award results to the wired Target entity.'
  readonly order = 511
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('table', 'Loot Table', 'lootTable')
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Roll Loot requires a wired Target entity')
      io.note('Skipped Roll Loot: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(io.env.services.rollLoot(targetId, strOf(io.input('table'))), 'pass')
    io.fire('next')
  }
}

class MoveEntityNode extends LogicNodeDef {
  readonly id = 'logic_move_entity'
  readonly label = 'Move / Warp Entity'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Movement & Combat'
  readonly icon = 'Navigation'
  readonly tone = 'accent' as const
  readonly description = 'Move or teleport the wired Target entity to a Map and Vector2 position.'
  readonly order = 520
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('map', 'Target Map', 'mapRef', { optional: true }),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Move Entity requires a wired Target entity')
      io.note('Skipped Move Entity: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    const mapRef = strOf(io.input('map'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, 0, 0), numOf(pos, 0, 1)]
    io.note(io.env.services.moveEntity(targetId, mapRef, pt), 'pass')
    io.fire('next')
  }
}

class StartCombatNode extends LogicNodeDef {
  readonly id = 'logic_start_combat'
  readonly label = 'Start Combat'
  readonly group = 'Entity Actions'
  readonly subgroup = 'Movement & Combat'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Initiate combat involving Target against Creature.'
  readonly order = 521
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('creature', 'Creature', 'creature')
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Start Combat requires a wired Target entity')
      io.note('Skipped Start Combat: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(io.env.services.startCombat(targetId, strOf(io.input('creature'))), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new DealDamageNode(), 'builtin')
registerLogicNode(new HealNode(), 'builtin')
registerLogicNode(new ModifyBuffNode(), 'builtin')
registerLogicNode(new ModifyInventoryNode(), 'builtin')
registerLogicNode(new RollLootNode(), 'builtin')
registerLogicNode(new MoveEntityNode(), 'builtin')
registerLogicNode(new StartCombatNode(), 'builtin')
