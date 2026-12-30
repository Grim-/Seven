import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { LogicRuntimeServices } from '../src/shared/extensions/logicBoards/nodes'
import type { LogicEvalOptions } from '../src/shared/game/logicBoards/evaluate'
import type { GraphProperty, GraphValue } from '../src/shared/graphTypes'

// Loaded after the glob hook: Logic Board nodes and ports load their folders, and value nodes (Creature, Buff…) are made from the definitions.
const { defTypes } = await import('../src/shared/game/defs')
const { logicRecipeRegistry } = await import('../src/shared/extensions/logicBoards/recipes')
await import('../src/shared/game/logicBoards/recipes')
await import('../src/shared/mapGen')
await import('../src/shared/vfx/recipes')
const { mapRecipeRegistry } = await import('../src/shared/extensions/mapGen/recipes')
const { vfxRecipeRegistry } = await import('../src/shared/extensions/vfx/recipes')
const { BUILTIN_WEATHER_DEFS } = await import('../src/shared/game/weather')
const { graphTypeRegistry, idWords, numberValue, propertyText } = await import('../src/shared/graphTypes')
const { createMockLogicServices, evaluateLogicBoard } = await import('../src/shared/game/logicBoards/evaluate')
const { storyboardToLogicGraphDoc } = await import('../src/shared/game/logicBoards/graphDoc')

const recipes = logicRecipeRegistry
  .list()
  .filter((r) => logicRecipeRegistry.ownerOf(r.id) === 'builtin' && r.id !== 'blank_logic')
  .map((r) => {
    const board = r.build('w1')
    // A map's own layers and spawners are picked on the node, never by a setting.
    const onNode = Object.entries({ logic_toggle_map_layer: { 'inline:layerId': 'cellar' }, logic_control_spawner: { 'inline:spawnerId': 'den' } })
    const made = storyboardToLogicGraphDoc(board)
    const doc = { ...made, nodes: made.nodes.map((n) => ({ ...n, params: { ...n.params, ...onNode.find(([kind]) => kind === n.kind)?.[1] } })) }
    return { id: r.id, board, doc, shown: (doc.properties ?? []).filter((p) => p.exposed) }
  })
type Recipe = (typeof recipes)[number]

const isEmpty = (p: GraphProperty) => p.value === undefined || p.value === ''
/** An empty setting says whether it has to be filled in ("Pick …") or what leaving it empty does ("… empty: …"). */
const mustPick = (p: GraphProperty) => isEmpty(p) && /^Pick /.test(p.hint ?? '')

const typed = (p: GraphProperty, raw: unknown): GraphValue => {
  const value = graphTypeRegistry.get(p.type)?.inline?.(raw) ?? null
  assert.ok(value, `${p.type} takes ${JSON.stringify(raw)}`)
  return value
}

/** Other values to try for a setting: far enough from its own to show. */
function others(p: GraphProperty): unknown[] {
  if (p.type === 'bool') return [!p.value]
  if (p.type === 'dice') return ['97']
  if (p.type === 'stance') return ['wary']
  if (p.type === 'destination') return [{ type: 'map', map: 'world:w1:elsewhere' }]
  if (p.span) return [p.span.min, p.span.max].filter((v) => v !== p.value)
  // Close to its own, so one read as a list or a path still counts as one.
  return [`${typeof p.value === 'string' ? p.value : ''}zz_other`]
}

/** What the World is like while a recipe runs: every mix of checks, belongings and conditions, over stances and parts of the day. */
const situations = Array.from({ length: 16 }, (_, i) => ({
  check: Boolean(i & 1),
  has: Boolean(i & 2),
  met: Boolean(i & 4),
  stance: ['hostile', 'allied', 'neutral', 'friendly'][(i + (i >> 2)) % 4],
  dayPhase: ['dawn', 'day', 'dusk', 'night'][(i + (i >> 3)) % 4],
  flags: (i & 8 ? { met_the_stranger: true } : {}) as Record<string, boolean>,
  party: i % 3 ? ['hero', 'cook'] : ['hero', 'cook', 'bard', 'monk', 'scout'],
  payloads: i & 1 ? ['red', 'blue', 'green', 'red', 'green', 'blue', 'red', 'blue'] : ['red', 'green', 'blue', 'red', 'blue', 'green', 'red', 'red'],
  seed: 1 + i * 104729
}))

/** Runs a recipe eight times over in one situation: everything it asked for and did, and what went wrong. */
function play({ board, doc }: Recipe, at: (typeof situations)[number], boardInputs: Record<string, GraphValue>) {
  const did: string[] = []
  let minutes = 0
  const { services: mock } = createMockLogicServices({
    passChecks: at.check,
    partyIds: at.party,
    flags: at.flags,
    minutes: () => minutes,
    entities: { hero: { name: 'Hero', position: [5, 5] }, ghoul: { name: 'Ghoul', position: [7, 5], tags: ['undead'] }, cook: { name: 'Cook', position: [5, 8] } }
  })
  const world: LogicRuntimeServices = {
    ...mock,
    hasItem: () => at.has,
    testCondition: (def, target) => ({ ...mock.testCondition(def, target), passed: at.met }),
    // As in play: nobody to ask about, or nobody to join, is refused.
    getFactionStanding: (faction) => {
      if (!faction) throw new Error('No faction is chosen.')
      return { power: 10, stance: at.stance }
    },
    runPieces: (asked) => {
      if (asked.defs.some((d) => d.type === 'world.recruit' && !d.sheet)) throw new Error('Pick who joins.')
      return mock.runPieces(asked)
    },
    getWorldTime: (map) => ({ ...mock.getWorldTime(map), dayPhase: at.dayPhase }),
    // Chances are really rolled, by the run's seed.
    simulatedCheck: () => undefined
  }
  const services = new Proxy(world, {
    get: (all, name: keyof LogicRuntimeServices) => {
      const call = all[name] as (...args: unknown[]) => unknown
      return (...args: unknown[]) => {
        did.push(`${name} ${JSON.stringify(args)}`)
        return call(...args)
      }
    }
  })
  const issues = new Set<string>()
  const go = (seed: number, more: Partial<LogicEvalOptions> = {}) => {
    try {
      const run = evaluateLogicBoard(doc, {
        triggererId: 'hero',
        worldId: 'w1',
        activeMapRef: 'world:w1:town',
        position: [5, 5],
        boardId: board.id,
        boardInputs,
        services,
        seed,
        ...more
      })
      if (run.stoppedReason !== 'completed') issues.add(`stopped: ${run.stoppedReason}`)
      for (const issue of run.issues) issues.add(`${issue.nodeId}: ${issue.message}`)
    } catch (err) {
      issues.add(`stopped: ${(err as Error).message}`)
    }
  }
  for (const [i, payload] of at.payloads.entries()) {
    go(at.seed + i * 7919, { payload })
    minutes += 25
  }
  // A battle ends later: the board goes on from there.
  const fight = doc.nodes.find((n) => n.kind === 'logic_start_arena_battle')
  if (fight) for (const port of ['onVictory', 'onDefeat']) go(at.seed, { resumeFrom: { nodeId: fight.id, port, outputs: { floorOut: numberValue('int', [3]) } } })
  return { did: did.join('\n'), issues: [...issues] }
}

const picked = (r: Recipe, which: (p: GraphProperty) => boolean) =>
  Object.fromEntries(r.shown.filter(which).map((p) => [p.id, typed(p, p.type === 'destination' ? { type: 'map', map: 'world:w1:far' } : 'something')]))

test('every recipe has settings, each named, in a section, explained, with a range and a wire', () => {
  const wrong: string[] = []
  for (const { id, doc, shown } of recipes) {
    if (shown.length < 3) wrong.push(`${id}: ${shown.length} settings`)
    for (const p of doc.properties ?? []) {
      const nodes = doc.nodes.filter((n) => (n.params as Record<string, unknown>).$property === p.id)
      if (!p.exposed) wrong.push(`${id} ${p.id}: not shown`)
      if (!p.name || !p.section || !p.hint) wrong.push(`${id} ${p.id}: no name, section or hint`)
      if (['float', 'int', 'vec2'].includes(p.type) && !p.span) wrong.push(`${id} ${p.id}: no range`)
      if (isEmpty(p) && !mustPick(p) && !p.hint?.includes('empty:')) wrong.push(`${id} ${p.id}: empty, and does not say what that does`)
      if (nodes.length !== 1 || !doc.edges.some((e) => e.fromNodeId === nodes[0].id)) wrong.push(`${id} ${p.id}: goes nowhere`)
    }
  }
  assert.deepEqual(wrong, [])
})

test('a gallery reads what each setting starts as: named where it can be, in words where not, nothing when empty', () => {
  const trap = logicRecipeRegistry.get('trap')!.properties()
  const says = (id: string, nameOf?: (id: string) => string | undefined) => propertyText(trap.find((p) => p.id === id)!, nameOf)
  assert.deepEqual(['damage', 'debuff_chance', 'damage_type', 'effect'].map((id) => says(id)), ['2d6', '35', 'Piercing', 'Slash Arc'])
  assert.equal(says('debuff', (id) => (id === 'poisoned' ? 'Poisoned!' : undefined)), 'Poisoned!')
  assert.equal(idWords('builtin:mutate:cold-front'), 'Cold Front')
  for (const { id, shown } of recipes) for (const p of shown) assert.equal(propertyText(p) === '', isEmpty(p), `${id} ${p.id}`)
})

test('what a setting starts as comes with Seven', () => {
  const ids = (list: readonly { id: string }[]) => new Set(list.map((x) => x.id))
  const known = new Map<string, Set<string>>([
    ['weather', ids(BUILTIN_WEATHER_DEFS)],
    ['mapGraph', ids(mapRecipeRegistry.list())],
    ['vfxPrefab', ids(vfxRecipeRegistry.list())]
  ])
  for (const def of defTypes() as unknown as { port?: { type: string }; starter?: { id: string }[] | (() => { id: string }[]) }[]) {
    const starter = typeof def.starter === 'function' ? def.starter() : def.starter
    if (def.port) known.set(def.port.type, ids(starter ?? []))
  }
  const wrong: string[] = []
  for (const { id, shown } of recipes)
    for (const p of shown) {
      const there = known.get(p.type)
      if (there && !isEmpty(p) && !there.has(String(p.value))) wrong.push(`${id} ${p.id}: no ${p.type} "${String(p.value)}"`)
    }
  assert.deepEqual(wrong, [])
})

test('every recipe runs with nothing going wrong once what it asks for is picked, whether the rest is filled in or not', () => {
  const wrong: string[] = []
  for (const r of recipes)
    for (const [which, inputs] of [['only what it needs', picked(r, mustPick)], ['everything', picked(r, isEmpty)]] as const)
      for (const at of situations) for (const issue of play(r, at, inputs).issues) wrong.push(`${r.id} with ${which}: ${issue}`)
  assert.deepEqual([...new Set(wrong)], [])
})

test('a recipe says so when something it asks for is not picked', () => {
  const quiet = recipes.flatMap((r) =>
    r.shown.filter(mustPick).flatMap((p) => {
      const inputs = picked(r, (q) => mustPick(q) && q.id !== p.id)
      return situations.some((at) => play(r, at, inputs).issues.length) ? [] : [`${r.id} ${p.id}`]
    })
  )
  assert.deepEqual(quiet, [])
})

test('every setting of every recipe changes what it does', () => {
  const wrong: string[] = []
  for (const r of recipes) {
    // Some settings only count with a switch turned over, or with another left empty, so each is tried those ways too.
    const flipped = Object.fromEntries(r.shown.filter((p) => p.type === 'bool').map((p) => [p.id, typed(p, !p.value)]))
    const full = picked(r, isEmpty)
    const starts: Record<string, GraphValue>[] = [full, { ...full, ...flipped }, picked(r, mustPick)]
    const tries = starts.flatMap((start) => situations.map((at) => ({ at, start, plain: play(r, at, start).did })))
    for (const p of r.shown) {
      const shows = others(p).some((value) => tries.some(({ at, start, plain }) => play(r, at, { ...start, [p.id]: typed(p, p.type === 'bool' && start[p.id] ? p.value : value) }).did !== plain))
      if (!shows) wrong.push(`${r.id} ${p.id}: changes nothing`)
    }
  }
  assert.deepEqual(wrong, [])
})
