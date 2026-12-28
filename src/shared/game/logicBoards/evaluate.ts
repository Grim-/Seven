import {
  logicNodesAmong,
  type LogicBoardFinder,
  type LogicGraphEnv,
  type LogicNodeIO,
  type LogicRuntimeServices
} from '../../extensions/logicBoards/nodes'
import './nodes'
import { destinationClass } from '../crossing'
import {
  convertWire,
  graphTypeRegistry,
  inlineKey,
  nodeInputs,
  propertyValue,
  splitPort,
  valuePart,
  type GraphEdgeDoc,
  type GraphNodeResult,
  type GraphValue,
  type PlacedGraphDoc,
  type PlacedNodeDoc
} from '../../graphTypes'

export interface LogicEvalStep {
  nodeId: string
  kind: string
  title: string
  status: 'pass' | 'fail' | 'info'
  summary: string
  outPort?: string
}

export interface LogicEvalIssue {
  nodeId: string
  message: string
}

export interface LogicEvalResult {
  steps: LogicEvalStep[]
  visitedNodes: string[]
  visitedEdges: string[]
  issues: LogicEvalIssue[]
  stoppedReason: 'completed' | 'step-limit' | 'empty'
}

export interface LogicEvalOptions {
  worldId?: string
  activeMapRef?: string
  triggererId?: string
  sourceId?: string
  position?: [number, number]
  signal?: string
  /** What whatever runs the board gives it: its exposed properties and its inputs, by id. */
  boardInputs?: Record<string, GraphValue>
  /** Finds the boards this one can call. */
  boards?: LogicBoardFinder
  seed?: number
  maxSteps?: number
  services: LogicRuntimeServices
  /** Optional async continuation: resume firing from a specific node's exec output port (e.g. `onVictory` / `onDefeat`). */
  resumeFrom?: {
    nodeId: string
    port: string
    outputs?: GraphNodeResult
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Pure push-exec + lazy pull-data evaluator for typed Logic Boards.
 *
 * - Starts at `logic_root` (`isEntry = true`).
 * - Data inputs are pulled lazily through wires (supporting sub-port unfolding like `damage.amount`
 *   and automatic `convertWire` conversions), memoized per exec step.
 * - Loop nodes (`For Each Entity`, `Repeat`) advance the step epoch on every iteration so random/dice
 *   nodes re-roll cleanly per iteration while fan-out within a single step stays consistent.
 */
export function evaluateLogicBoard(
  graph: PlacedGraphDoc<PlacedNodeDoc>,
  opts: LogicEvalOptions
): LogicEvalResult {
  const maxSteps = Math.max(1, opts.maxSteps ?? 128)
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]))
  const nodeDefs = logicNodesAmong(opts.boards ?? (() => null))
  const root = graph.nodes.find((n) => nodeDefs.get(n.kind)?.isEntry) ?? graph.nodes[0]

  if (!root) {
    return { steps: [], visitedNodes: [], visitedEdges: [], issues: [], stoppedReason: 'empty' }
  }

  const edgesByTarget = new Map<string, GraphEdgeDoc>()
  const edgesBySource = new Map<string, GraphEdgeDoc[]>()
  for (const e of graph.edges) {
    edgesByTarget.set(`${e.toNodeId}:${e.toPort ?? 'exec'}`, e)
    const key = `${e.fromNodeId}:${e.fromPort}`
    const list = edgesBySource.get(key) ?? []
    list.push(e)
    edgesBySource.set(key, list)
  }

  const rand = mulberry32(opts.seed ?? 1337)
  const env: LogicGraphEnv = {
    seed: opts.seed ?? 1337,
    worldId: opts.worldId ?? '',
    activeMapRef: opts.activeMapRef ?? '@active',
    triggererId: opts.triggererId ?? '',
    sourceId: opts.sourceId ?? '',
    position: opts.position ?? [0, 0],
    signal: opts.signal ?? '',
    boardInputs: opts.boardInputs ?? {},
    services: opts.services,
    random: rand
  }

  const steps: LogicEvalStep[] = []
  const visitedNodes: string[] = []
  const visitedEdges: string[] = []
  const issues: LogicEvalIssue[] = []

  // Memoized outputs per node for the current exec epoch, plus active exec outputs (e.g. loop item/index, root outputs)
  let dataCache = new Map<string, GraphNodeResult>()
  const activeOutputs = new Map<string, GraphNodeResult>()
  const pullStack = new Set<string>()

  let stepCount = 0
  let stoppedReason: LogicEvalResult['stoppedReason'] = 'completed'

  const convertIssues: string[] = []
  const convertCtx = {
    width: 1,
    height: 1,
    map: null,
    ramp: null,
    issues: convertIssues
  }

  const makeIO = (node: PlacedNodeDoc, onFire: (portId: string, extra?: GraphNodeResult) => void): LogicNodeIO => {
    const def = nodeDefs.get(node.kind)
    const inputs = def ? nodeInputs(def, node.params) : []
    const specById = new Map(inputs.map((i) => [i.id, i]))

    return {
      nodeId: node.id,
      seed: opts.seed ?? 1337,
      env,
      param: (key) => node.params[key],
      property: (id) => {
        const p = graph.properties?.find((q) => q.id === id)
        return p ? propertyValue(p, env.boardInputs[id]) : null
      },
      issue: (message) => issues.push({ nodeId: node.id, message }),
      note: (summary, status = 'info') => {
        steps.push({
          nodeId: node.id,
          kind: node.kind,
          title: (typeof node.params.label === 'string' && node.params.label) || def?.label || node.kind,
          status,
          summary
        })
      },
      fire: onFire,
      input: (portId) => resolveInput(node, portId, specById.get(portId))
    }
  }

  const pullNodeData = (nodeId: string): GraphNodeResult => {
    const pushed = activeOutputs.get(nodeId)
    if (pushed) return pushed
    const cached = dataCache.get(nodeId)
    if (cached) return cached
    if (pullStack.has(nodeId)) return {}

    const node = nodesById.get(nodeId)
    if (!node) return {}
    const def = nodeDefs.get(node.kind)
    if (!def?.evaluateData) return {}

    pullStack.add(nodeId)
    try {
      const io = makeIO(node, () => undefined)
      const res = def.evaluateData(io)
      dataCache.set(nodeId, res)
      return res
    } finally {
      pullStack.delete(nodeId)
    }
  }

  const resolveInput = (
    node: PlacedNodeDoc,
    portId: string,
    spec: ReturnType<typeof nodeInputs>[number] | undefined
  ): GraphValue | null => {
    const edge = edgesByTarget.get(`${node.id}:${portId}`)
    if (edge) {
      const [basePort, subPart] = splitPort(edge.fromPort)
      const outputs = pullNodeData(edge.fromNodeId)
      let raw: GraphValue | null = outputs[edge.fromPort] ?? outputs[basePort] ?? null
      if (raw && subPart && outputs[edge.fromPort] === undefined) {
        raw = valuePart(raw, subPart)
      }
      if (raw && spec) {
        const converted = convertWire(raw, spec.type, convertCtx)
        if ('value' in converted) return converted.value
        issues.push({ nodeId: node.id, message: `Wire into "${spec.label}": ${converted.reason}` })
        return null
      }
      return raw
    }

    // Inline unwired value stored in params (`in:<portId>` or bare `<portId>`)
    const stored = node.params[inlineKey(portId)] ?? node.params[portId]
    if (stored !== undefined && spec) {
      const typeDef = graphTypeRegistry.get(spec.type.type)
      const parsed = typeDef?.inline?.(stored) ?? null
      if (parsed) return parsed
    }

    return spec?.default ?? null
  }

  const runExecNode = (nodeId: string, inPort: string): void => {
    if (stepCount >= maxSteps) {
      stoppedReason = 'step-limit'
      return
    }
    const node = nodesById.get(nodeId)
    if (!node) return
    const def = nodeDefs.get(node.kind)
    if (!def?.execute) return

    stepCount++
    visitedNodes.push(node.id)
    // Fresh pull-data memoization epoch for each exec step
    dataCache = new Map()

    const io = makeIO(node, (outPort, extraOutputs) => {
      if (extraOutputs) {
        activeOutputs.set(node.id, extraOutputs)
      }
      const outgoing = edgesBySource.get(`${node.id}:${outPort}`) ?? []
      for (const edge of outgoing) {
        if (stepCount >= maxSteps) {
          stoppedReason = 'step-limit'
          break
        }
        visitedEdges.push(edge.id)
        runExecNode(edge.toNodeId, edge.toPort ?? 'exec')
      }
    })

    def.execute(io, inPort)
  }

  if (opts.resumeFrom) {
    const rootDef = nodeDefs.get(root.kind)
    if (rootDef?.execute) {
      const rootIo = makeIO(root, (_port, extra) => {
        if (extra) activeOutputs.set(root.id, extra)
      })
      rootDef.execute(rootIo, 'exec')
    }
    const { nodeId, port, outputs } = opts.resumeFrom
    if (outputs) activeOutputs.set(nodeId, outputs)
    visitedNodes.push(nodeId)
    const outgoing = edgesBySource.get(`${nodeId}:${port}`) ?? []
    for (const edge of outgoing) {
      if (stepCount >= maxSteps) {
        stoppedReason = 'step-limit'
        break
      }
      visitedEdges.push(edge.id)
      runExecNode(edge.toNodeId, edge.toPort ?? 'exec')
    }
  } else {
    runExecNode(root.id, 'exec')
  }

  return { steps, visitedNodes, visitedEdges, issues, stoppedReason }
}

/** Side-effect-free mock runtime services for the Dry-Run Test Bench and automated unit tests. */
export function createMockLogicServices(opts?: {
  flags?: Record<string, string | number | boolean>
  playerId?: string
  partyIds?: string[]
  passChecks?: boolean
  entities?: Record<string, { name?: string; position?: [number, number]; hp?: number; maxHp?: number; components?: string[]; items?: string[]; stats?: Record<string, number>; tags?: string[] }>
  /** Tags of referenced things, keyed `<port type>:<id>` (`item:silver_dagger`). */
  tags?: Record<string, string[]>
}): { services: LogicRuntimeServices; flags: Record<string, string | number | boolean>; log: string[] } {
  const flags: Record<string, string | number | boolean> = { ...(opts?.flags ?? {}) }
  const log: string[] = []
  const playerId = opts?.playerId ?? 'player_hero'
  const partyIds = opts?.partyIds ?? [playerId, 'companion_lyra']
  const passChecks = opts?.passChecks !== false
  const entities = opts?.entities ?? {}

  const record = (msg: string) => {
    log.push(msg)
    return msg
  }

  const services: LogicRuntimeServices = {
    getPlayer: () => ({ kind: 'entity', id: playerId, name: entities[playerId]?.name ?? 'Player', hp: entities[playerId]?.hp ?? 40, maxHp: entities[playerId]?.maxHp ?? 40 }),
    getParty: () => ({ kind: 'entityList', ids: [...partyIds] }),
    getEntitiesInRadius: (_mapRef, _layer, _center, _radius) => ({ kind: 'entityList', ids: Object.keys(entities).length ? Object.keys(entities) : [playerId] }),
    getEntityInfo: (id) => ({
      id,
      name: entities[id]?.name ?? (id || 'Unknown'),
      position: entities[id]?.position ?? [0, 0],
      hp: entities[id]?.hp ?? 30,
      maxHp: entities[id]?.maxHp ?? 30
    }),
    hasComponent: (id, comp) => Boolean(entities[id]?.components?.includes(comp) ?? passChecks),
    hasItem: (id, itemId) => Boolean(entities[id]?.items?.includes(itemId) ?? passChecks),
    tagsOf: (thing) =>
      thing.kind === 'entity' ? (entities[thing.id]?.tags ?? []) : thing.kind === 'ref' ? (opts?.tags?.[`${thing.refType}:${thing.id}`] ?? []) : null,
    getStat: (id, stat) => entities[id]?.stats?.[stat] ?? 12,
    getFlag: (key) => flags[key],
    setFlag: (key, value) => {
      if (value === undefined) delete flags[key]
      else flags[key] = value
    },
    getFactionStanding: () => ({ power: passChecks ? 25 : 5, stance: passChecks ? 'friendly' : 'neutral' }),
    getWorldTime: () => ({ dayPhase: passChecks ? 'night' : 'day', weather: 'clear', minutes: 1200 }),
    dealDamage: (targetId, amount, damageType) => ({
      dealt: amount,
      summary: record(`Dealt ${amount} ${damageType} damage to ${targetId}`)
    }),
    heal: (targetId, amount) => ({
      healed: amount,
      summary: record(`Healed ${targetId} for ${amount} HP`)
    }),
    modifyBuff: (targetId, buffId, action, stacks, rounds) =>
      record(`${action} buff "${buffId || 'status'}" (x${stacks}, ${rounds}r) on ${targetId}`),
    modifyInventory: (targetId, itemId, count, action) =>
      record(`${action} ${count}x "${itemId || 'item'}" (${targetId})`),
    rollLoot: (targetId, tableId) => record(`Rolled loot table "${tableId || 'default'}" for ${targetId}`),
    moveEntity: (targetId, mapRef, layer, pos) => ({ ok: true, summary: record(`Moved ${targetId} to ${mapRef}${layer ? ` (map layer ${layer})` : ''} (${pos[0]}, ${pos[1]})`) }),
    sendTo: (targetId, to) => ({ ok: true, summary: record(`Sent ${targetId}: ${destinationClass(to.type)?.LABEL ?? to.type}`) }),
    startCombat: (targetId, creatureId) => record(`Started combat: ${targetId} vs ${creatureId || 'enemy'}`),
    startArenaBattle: ({ enemies, creatureId, count, arenaRecipe, floor, title }) => ({
      ok: true,
      dryRun: true,
      summary: record(
        `Started Arena Battle${floor ? ` (Floor ${floor})` : ''}: ${enemies?.length ? `${enemies.length} enemy(s)` : `${count}x "${creatureId || 'challenger'}"`} in ${arenaRecipe || 'arena'}${title ? ` — ${title}` : ''}`
      )
    }),
    runMapGraph: ({ targetMap, layer, graphId, biomeOverride, weatherOverride, seed }) => ({
      ok: true,
      summary: record(
        `Ran Map Graph "${graphId || 'assigned'}" on ${targetMap}` +
          (layer ? ` (map layer ${layer})` : '') +
          (biomeOverride ? ` [biome=${biomeOverride}]` : '') +
          (weatherOverride ? ` [weather=${weatherOverride}]` : '') +
          (seed !== undefined ? ` [seed=${seed}]` : '')
      )
    }),
    setMapWeather: (targetMap, weather, mood, intensity) =>
      record(`Set weather="${weather}"${mood ? ` mood="${mood}"` : ''} (x${intensity}) on ${targetMap}`),
    toggleMapLayer: (targetMap, layerId, visible) =>
      record(`Layer "${layerId}" on ${targetMap} → ${visible ? 'visible' : 'hidden'}`),
    controlSpawner: (targetMap, spawnerId, action) =>
      record(`Spawner "${spawnerId || 'spawner'}" on ${targetMap} → ${action}`),
    spawnEntity: (targetMap, pos, creatureId, count) => {
      const ids = Array.from({ length: count }, (_, i) => `${creatureId || 'creature'}_${i + 1}`)
      return {
        ids,
        summary: record(`Spawned ${count}x "${creatureId || 'creature'}" on ${targetMap} at (${pos[0]}, ${pos[1]})`)
      }
    },
    factionShift: (factionId, powerDelta, stance) =>
      record(`Faction "${factionId || 'faction'}" power ${powerDelta >= 0 ? '+' : ''}${powerDelta}${stance ? ` (${stance})` : ''}`),
    advanceClock: (minutes) => record(`Advanced world clock by ${minutes}m`),
    logAlmanac: (text) => record(`Almanac: ${text || '(entry)'}`),
    playVfx: (targetMap, pos, prefab, intensity) =>
      record(`Played VFX "${prefab || 'fx'}" (x${intensity}) on ${targetMap} at (${pos[0]}, ${pos[1]})`),
    emitSignal: (signal, payload) => record(`Emitted signal "${signal}"${payload ? ` (${payload})` : ''}`),
    callLogicBoard: (boardId) => record(`Called Logic Board "${boardId}"`),
    invokeStoryboard: (storyboardId) => record(`Invoked Storyboard "${storyboardId}"`),
    openShop: ({ title, tableId }) => record(`Opened Shop "${title || 'Shop'}"${tableId ? ` (table=${tableId})` : ''}`),
    openRest: ({ title, mode }) => record(`Opened ${mode} Rest "${title || 'Rest'}"`),
    skillCheck: (targetId, checkId, dc) => ({
      passed: passChecks,
      total: passChecks ? dc + 3 : Math.max(1, dc - 3),
      summary: record(`${targetId} rolled ${checkId} vs DC ${dc} → ${passChecks ? 'Pass' : 'Fail'}`)
    })
  }

  return { services, flags, log }
}
