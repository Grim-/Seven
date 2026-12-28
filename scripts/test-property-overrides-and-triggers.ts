import assert from 'node:assert/strict'
import test from 'node:test'
import './support/viteGlob'

// Load game definitions + Logic Board ports & nodes after viteGlob hook
await import('../src/shared/game/defs')
await import('../src/shared/game/logicBoards/ports')
await import('../src/shared/game/logicBoards/nodes')
await import('../src/shared/game/components/world/TriggerZone')

const {
  cleanPropertyOverrides,
  mergePropertyOverrides,
  propertyOverridesToGraphInputs,
  resolveWire,
  convertWire,
  parseDiceFormula,
  rollDiceFormula,
  diceRangeLabel,
  graphTypeRegistry,
  valueNodeFor
} = await import('../src/shared/graphTypes')
const { logicNodeRegistry } = await import('../src/shared/game/logicBoards/nodes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')
const { objectAttachedTriggers, TriggerZone } = await import('../src/shared/game/components/world/TriggerZone')
const { cleanTrigger } = await import('../src/shared/game/triggers')

test('dice primitive parses, rolls within bounds, and converts cleanly to Number and Text', () => {
  assert.ok(graphTypeRegistry.get('dice'), 'dice type must be registered')
  const parsed = parseDiceFormula('2d6+3')
  assert.ok(parsed)
  assert.equal(parsed.min, 5)
  assert.equal(parsed.max, 15)
  assert.equal(parsed.normalized, '2d6+3')
  assert.equal(diceRangeLabel('2d6+3'), '5–15')

  for (let i = 0; i < 20; i++) {
    const { total } = rollDiceFormula('2d6+3', () => (i % 10) / 10)
    assert.ok(total >= 5 && total <= 15, `roll ${total} out of [5, 15]`)
  }

  const wire = resolveWire({ type: 'dice' }, { type: 'float' })
  assert.equal(wire.fit, 'converted')

  const rolled = convertWire({ kind: 'dice', formula: '10' }, { type: 'float' }, { width: 1, height: 1, map: null, ramp: null, issues: [] })
  assert.ok('value' in rolled && rolled.value.kind === 'number')
  assert.equal(rolled.value.lanes[0], 10)
})

test('propertyOverrides cascade cleanly (instance -> template -> graph default) without duplicating the board', () => {
  const diceNodeId = valueNodeFor(logicNodeRegistry.list(), 'dice')?.id
  const dmgTypeNodeId = valueNodeFor(logicNodeRegistry.list(), 'damageType')?.id
  assert.ok(diceNodeId && dmgTypeNodeId, 'dice and damageType value nodes must be registered')

  const spikeTrapBoard = {
    id: 'spike_trap',
    worldId: '',
    title: 'Reusable Spike Trap',
    description: '',
    boardKind: 'logic' as const,
    presentation: 'inline' as const,
    trigger: { on: 'manual' as const },
    updatedAt: 0,
    entryNodeId: 'n_root',
    properties: [
      { id: 'damage', name: 'Damage', type: 'dice', value: '2d6', exposed: true },
      { id: 'damage_type', name: 'Damage Type', type: 'damageType', value: 'piercing', exposed: true }
    ],
    nodes: [
      { id: 'n_root', kind: 'logic_root' as never, title: 'When Triggered', x: 0, y: 0, data: {} },
      { id: 'n_dmg_val', kind: diceNodeId as never, title: 'Damage', x: 0, y: 120, data: { $property: 'damage' } as never },
      { id: 'n_type_val', kind: dmgTypeNodeId as never, title: 'Damage Type', x: 0, y: 220, data: { $property: 'damage_type' } as never },
      { id: 'n_deal', kind: 'logic_deal_damage' as never, title: 'Deal Damage', x: 300, y: 0, data: {} }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'n_root', fromPort: 'exec', toNodeId: 'n_deal', toPort: 'exec' },
      { id: 'e2', fromNodeId: 'n_root', fromPort: 'triggerer', toNodeId: 'n_deal', toPort: 'target' },
      { id: 'e3', fromNodeId: 'n_dmg_val', fromPort: 'value', toNodeId: 'n_deal', toPort: 'amount' },
      { id: 'e4', fromNodeId: 'n_type_val', fromPort: 'value', toNodeId: 'n_deal', toPort: 'type' }
    ]
  }

  const doc = storyboardToLogicGraphDoc(spikeTrapBoard)

  // 1. No overrides -> uses graph defaults (2d6, piercing)
  const defaultDeals: { amount: number; type: string }[] = []
  const defaultMock = createMockLogicServices()
  const origDeal = defaultMock.services.dealDamage.bind(defaultMock.services)
  defaultMock.services.dealDamage = (id, amount, type) => {
    defaultDeals.push({ amount, type })
    return origDeal(id, amount, type)
  }
  evaluateLogicBoard(doc, {
    triggererId: 'npc_goblin',
    services: defaultMock.services
  })
  assert.equal(defaultDeals.length, 1)
  assert.ok(defaultDeals[0].amount >= 2 && defaultDeals[0].amount <= 12)
  assert.equal(defaultDeals[0].type, 'piercing')

  // 2. Template overrides damage_type to 'poison', instance overrides damage to flat '18' -> uses 18 + poison
  const merged = mergePropertyOverrides(
    cleanPropertyOverrides({ damage_type: 'poison' }),
    cleanPropertyOverrides({ damage: '18' })
  )
  const inputs = propertyOverridesToGraphInputs(doc.properties, merged)
  const customDeals: { amount: number; type: string }[] = []
  const customMock = createMockLogicServices()
  customMock.services.dealDamage = (id, amount, type) => {
    customDeals.push({ amount, type })
    return origDeal(id, amount, type)
  }
  evaluateLogicBoard(doc, {
    triggererId: 'npc_goblin',
    boardInputs: inputs,
    services: customMock.services
  })
  assert.equal(customDeals.length, 1)
  assert.equal(customDeals[0].amount, 18)
  assert.equal(customDeals[0].type, 'poison')
})

test('TriggerZone ECS component on a Map Object synthesizes spatial trigger with direct board + overrides + optional signal', () => {
  const triggers = objectAttachedTriggers([
    {
      id: 'obj_spike_9',
      name: 'Spike Trap #9',
      x: 100,
      y: 200,
      w: 32,
      h: 32,
      templateComps: [
        {
          type: TriggerZone.type,
          params: {
            fires: 'enter',
            once: false,
            padding: 8,
            storyboardId: 'reusable_spike_trap',
            propertyOverrides: { damage: '2d6', damage_type: 'piercing' },
            signal: 'TrapTriggered'
          }
        }
      ],
      comps: [
        {
          type: TriggerZone.type,
          params: {
            propertyOverrides: { damage: '4d6', damage_type: 'poison' }
          }
        }
      ]
    }
  ])

  assert.equal(triggers.length, 1)
  const tz = triggers[0]
  assert.equal(tz.fires, 'enter')
  assert.deepEqual(tz.shape, { kind: 'box', x: 92, y: 192, w: 48, h: 48 })
  assert.equal(tz.targets.length, 2)
  assert.equal(tz.targets[0].kind, 'board')
  if (tz.targets[0].kind === 'board') {
    assert.equal(tz.targets[0].boardId, 'reusable_spike_trap')
    assert.deepEqual(tz.targets[0].propertyOverrides, { damage: '4d6', damage_type: 'poison' })
  }
  assert.equal(tz.targets[1].kind, 'signal')
  if (tz.targets[1].kind === 'signal') {
    assert.equal(tz.targets[1].signal, 'TrapTriggered')
  }
})

test('cleanTrigger preserves typed propertyOverrides and private inlineBoard without polluting libraries', () => {
  const cleaned = cleanTrigger(
    {
      id: 'tz_1',
      name: 'Boss Door Trap',
      fires: 'enter',
      once: true,
      conditions: [],
      targets: [
        {
          id: 't1',
          kind: 'board',
          boardId: 'reusable_spike_trap',
          boardKind: 'logic',
          propertyOverrides: { damage: '3d8', damage_type: 'fire' }
        },
        {
          id: 't2',
          kind: 'board',
          boardId: 'inline_boss',
          boardKind: 'logic',
          inlineBoard: {
            id: 'inline_boss',
            worldId: '',
            title: 'One-Off Boss Trap',
            boardKind: 'logic',
            entryNodeId: 'n_root',
            nodes: [{ id: 'n_root', kind: 'logic_root', title: 'When Triggered', x: 0, y: 0, data: {} }],
            edges: []
          }
        }
      ]
    },
    { kind: 'box', x: 0, y: 0, w: 64, h: 64 }
  )

  assert.ok(cleaned)
  assert.equal(cleaned.targets.length, 2)
  assert.equal(cleaned.targets[0].kind, 'board')
  if (cleaned.targets[0].kind === 'board') {
    assert.deepEqual(cleaned.targets[0].propertyOverrides, { damage: '3d8', damage_type: 'fire' })
  }
  assert.equal(cleaned.targets[1].kind, 'board')
  if (cleaned.targets[1].kind === 'board') {
    assert.ok(cleaned.targets[1].inlineBoard)
    assert.equal(cleaned.targets[1].inlineBoard?.title, 'One-Off Boss Trap')
  }
})

test('Effects internal runner wrapper is never offered as a user-attachable piece', async () => {
  const { componentsFor, ENTITY_HOST } = await import('../src/shared/game/core/fits')
  const { Effects } = await import('../src/shared/game/components/Effects')
  const entityPieces = componentsFor(ENTITY_HOST)
  assert.equal(
    entityPieces.some((c) => c.type === Effects.type),
    false,
    'Effects must not appear in entity/object piece pickers'
  )
  assert.ok(componentsFor(Effects.type).length > 0, 'Effects host still lists effect pieces internally')
})
