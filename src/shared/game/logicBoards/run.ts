import {
  LogicPulse,
  logicNodesAmong,
  type LogicBoardFinder,
  type LogicGraphEnv,
  type LogicNodeIO,
  type LogicRuntimeServices
} from '../../extensions/logicBoards/nodes'
import './nodes'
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

/** The most steps one run takes before it counts as running away and is stopped. */
export const MAX_LOGIC_STEPS = 10_000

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

/** What a data wire carried in a run. */
export interface LogicWireRead {
  edgeId: string
  /** What came out of it the last time it was read; null when it gave nothing. */
  value: GraphValue | null
  /** What that became on its way into the input (a Dice Roll's roll), when the wire converted it. */
  became?: GraphValue
  /** How often it was read. */
  times: number
}

export interface LogicEvalResult {
  steps: LogicEvalStep[]
  visitedNodes: string[]
  visitedEdges: string[]
  /** Every data wire that was read. */
  wires: LogicWireRead[]
  issues: LogicEvalIssue[]
  stoppedReason: 'completed' | 'step-limit' | 'empty'
}

export interface LogicEvalOptions {
  worldId?: string
  boardId?: string
  activeMapRef?: string
  triggererId?: string
  sourceId?: string
  position?: [number, number]
  signal?: string
  /** The text the signal came with. */
  payload?: string
  /** What whatever runs the board gives it: its exposed properties and its inputs, by id. */
  boardInputs?: Record<string, GraphValue>
  /** Finds the boards this one can call. */
  boards?: LogicBoardFinder
  seed?: number
  maxSteps?: number
  services: LogicRuntimeServices
  /** What `services` say they did, as they add to it: each line becomes a step of the node that did it. */
  log?: readonly string[]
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

/** What has been rolled so far, and which steps ran on it: a step running again rolls again. */
interface Rolls {
  outputs: Map<string, GraphNodeResult>
  wires: Map<string, GraphValue>
  ran: Set<string>
}

const freshRolls = (): Rolls => ({ outputs: new Map(), wires: new Map(), ran: new Set() })

/** Part of a run: yields the parts it goes into and the work it waits for. */
type Part = Generator<Part | Promise<unknown>, boolean | void, unknown>

/** Runs a part and everything it goes into on a stack of its own, so a long chain of steps never runs out of call stack. */
function* unrolled(start: Part): Generator<Promise<unknown>, void, unknown> {
  const stack: Part[] = [start]
  let answer: unknown
  let failure: { err: unknown } | null = null
  while (stack.length) {
    const top = stack[stack.length - 1]
    let next: IteratorResult<Part | Promise<unknown>, unknown>
    try {
      next = failure ? top.throw(failure.err) : top.next(answer)
      failure = null
    } catch (err) {
      stack.pop()
      if (!stack.length) throw err
      failure = { err }
      continue
    }
    answer = undefined
    if (next.done) {
      stack.pop()
      answer = next.value
    } else if (next.value instanceof Promise) {
      try {
        answer = yield next.value
      } catch (err) {
        failure = { err }
      }
    } else {
      stack.push(next.value)
    }
  }
}

/**
 * One run of a typed Logic Board: steps are pushed along event wires, values are pulled through data wires.
 *
 * - Starts at the entry node, or where a paused board picks up again.
 * - Values are read fresh on every step; rolls are kept, so everyone reading one roll gets the same answer until the
 *   step reading it runs again or a loop turns.
 * - Reaching the step limit ends the whole run and says which step it was at.
 */
function startLogicRun(graph: PlacedGraphDoc<PlacedNodeDoc>, opts: LogicEvalOptions): { work: Generator<Promise<unknown>, void, unknown>; result: () => LogicEvalResult } {
  const maxSteps = Math.max(1, opts.maxSteps ?? MAX_LOGIC_STEPS)
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]))
  const nodeDefs = logicNodesAmong(opts.boards ?? (() => null))
  const root = graph.nodes.find((n) => nodeDefs.get(n.kind)?.isEntry) ?? graph.nodes[0]

  const edgesByTarget = new Map<string, GraphEdgeDoc>()
  const edgesBySource = new Map<string, GraphEdgeDoc[]>()
  for (const e of graph.edges) {
    edgesByTarget.set(`${e.toNodeId}:${e.toPort ?? 'exec'}`, e)
    const key = `${e.fromNodeId}:${e.fromPort}`
    const list = edgesBySource.get(key) ?? []
    list.push(e)
    edgesBySource.set(key, list)
  }

  const random = mulberry32(opts.seed ?? 1337)
  const env: LogicGraphEnv = {
    seed: opts.seed ?? 1337,
    worldId: opts.worldId ?? '',
    boardId: opts.boardId ?? '',
    activeMapRef: opts.activeMapRef ?? '@active',
    triggererId: opts.triggererId ?? '',
    sourceId: opts.sourceId ?? '',
    position: opts.position ?? [0, 0],
    signal: opts.signal ?? '',
    payload: opts.payload ?? '',
    boardInputs: opts.boardInputs ?? {},
    services: opts.services,
    random
  }

  const steps: LogicEvalStep[] = []
  const visitedNodes: string[] = []
  const visitedEdges: string[] = []
  const issues: LogicEvalIssue[] = []
  let stepCount = 0
  let stoppedReason: LogicEvalResult['stoppedReason'] = root ? 'completed' : 'empty'

  /** Values read for the step running now. */
  let values = new Map<string, GraphNodeResult>()
  let rolls = freshRolls()
  /** What steps gave out when they ran (a loop's current member, On Trigger's outputs). */
  const given = new Map<string, GraphNodeResult>()
  const pulling = new Set<string>()
  /** How many loops are turning around the step running now. */
  let turning = 0
  /** Why the run is on its way out of the paths it is in: to the nearest loop, or altogether. */
  let leaving: 'loop' | 'run' | null = null

  const convertCtx = { width: 1, height: 1, map: null, ramp: null, issues: [] as string[], random }

  const addIssue = (nodeId: string, message: string): void => {
    if (!issues.some((i) => i.nodeId === nodeId && i.message === message)) issues.push({ nodeId, message })
  }

  const titleOf = (node: PlacedNodeDoc): string =>
    (typeof node.params.label === 'string' && node.params.label) || nodeDefs.get(node.kind)?.label || node.kind

  const carried = new Map<string, LogicWireRead>()
  /** Keeps what a data wire gave this time. */
  const carry = (edgeId: string, value: GraphValue | null): LogicWireRead => {
    const read: LogicWireRead = { edgeId, value, times: (carried.get(edgeId)?.times ?? 0) + 1 }
    carried.set(edgeId, read)
    return read
  }

  let logged = opts.log?.length ?? 0
  /** What a step did through the board's services becomes a step of its own node, unless the node said it itself (its steps start at `from`). */
  const noteDone = (node: PlacedNodeDoc, from: number): void => {
    const own = steps.slice(from)
    for (const summary of opts.log?.slice(logged) ?? []) {
      if (summary && !own.some((s) => s.summary.includes(summary))) steps.push({ nodeId: node.id, kind: node.kind, title: titleOf(node), status: 'info', summary })
    }
    logged = opts.log?.length ?? 0
  }

  const makeIO = (node: PlacedNodeDoc, during: Pick<LogicNodeIO, 'fire' | 'stopLoop' | 'nextTurn'>): LogicNodeIO => {
    const def = nodeDefs.get(node.kind)
    const specs = new Map((def ? nodeInputs(def, node.params) : []).map((i) => [i.id, i]))
    return {
      nodeId: node.id,
      seed: env.seed,
      env,
      param: (key) => node.params[key],
      property: (id) => {
        const p = graph.properties?.find((q) => q.id === id)
        // One left empty on purpose gives nothing; what needs a value says so itself.
        if (!p) addIssue(node.id, 'Its property is gone from this board')
        return p ? propertyValue(p, env.boardInputs[id]) : null
      },
      issue: (message) => addIssue(node.id, message),
      note: (summary, status = 'info') => void steps.push({ nodeId: node.id, kind: node.kind, title: titleOf(node), status, summary }),
      input: (portId) => resolveInput(node, portId, specs.get(portId)),
      stepsOn: (portId) => wiredTo(node.id, portId).length,
      ...during
    }
  }

  const readOnly: Pick<LogicNodeIO, 'fire' | 'stopLoop' | 'nextTurn'> = { fire: () => undefined, stopLoop: () => false, nextTurn: () => undefined }

  const pullNodeData = (nodeId: string): GraphNodeResult => {
    const known = given.get(nodeId) ?? rolls.outputs.get(nodeId) ?? values.get(nodeId)
    if (known) return known
    if (pulling.has(nodeId)) return {}
    const node = nodesById.get(nodeId)
    const def = node && nodeDefs.get(node.kind)
    if (node && !def) addIssue(node.id, `"${titleOf(node)}" is a node that no longer exists, so it gives no value.`)
    if (!node || !def?.evaluateData) return {}
    pulling.add(nodeId)
    try {
      const out = def.evaluateData(makeIO(node, readOnly))
      ;(def.rolls ? rolls.outputs : values).set(nodeId, out)
      return out
    } finally {
      pulling.delete(nodeId)
    }
  }

  const resolveInput = (node: PlacedNodeDoc, portId: string, spec: ReturnType<typeof nodeInputs>[number] | undefined): GraphValue | null => {
    const edge = edgesByTarget.get(`${node.id}:${portId}`)
    if (edge) {
      const [basePort, subPart] = splitPort(edge.fromPort)
      const outputs = pullNodeData(edge.fromNodeId)
      let raw: GraphValue | null = outputs[edge.fromPort] ?? outputs[basePort] ?? null
      if (raw && subPart && outputs[edge.fromPort] === undefined) raw = valuePart(raw, subPart)
      const wire = carry(edge.id, raw)
      if (!raw || !spec) return raw
      let converted = convertWire(raw, spec.type, convertCtx)
      if ('value' in converted && converted.rolled) {
        const from = `${edge.fromNodeId}:${edge.fromPort}`
        const kept = rolls.wires.get(from)
        if (kept) converted = convertWire(kept, spec.type, convertCtx)
        else rolls.wires.set(from, converted.value)
      }
      if ('value' in converted) {
        if (converted.value !== raw) wire.became = converted.value
        return converted.value
      }
      addIssue(node.id, `Wire into "${spec.label}": ${converted.reason}`)
      return null
    }

    // Set on the node itself (`inline:<portId>` or bare `<portId>`)
    const stored = node.params[inlineKey(portId)] ?? node.params[portId]
    if (stored !== undefined && spec) {
      const parsed = graphTypeRegistry.get(spec.type.type)?.inline?.(stored) ?? null
      if (parsed) return parsed
    }
    return spec?.default ?? null
  }

  const wiredTo = (nodeId: string, port: string): readonly GraphEdgeDoc[] => edgesBySource.get(`${nodeId}:${port}`) ?? []

  function* follow(nodeId: string, port: string, only?: number): Part {
    const wired = wiredTo(nodeId, port)
    for (const edge of only === undefined ? wired : wired.slice(only, only + 1)) {
      if (leaving) return
      visitedEdges.push(edge.id)
      yield runStep(edge.toNodeId, edge.toPort ?? 'exec')
    }
  }

  /** Runs one path of a step; false when its loop was stopped in it. */
  function* runPulse(nodeId: string, pulse: LogicPulse, turnRolls: Rolls | null): Part {
    if (pulse.outputs) given.set(nodeId, pulse.outputs)
    if (!pulse.turn) {
      yield follow(nodeId, pulse.port, pulse.only)
      return true
    }
    const outer = rolls
    rolls = turnRolls ?? freshRolls()
    turning++
    yield follow(nodeId, pulse.port)
    turning--
    rolls = outer
    if (leaving !== 'loop') return leaving === null
    leaving = null
    return false
  }

  function* runStep(nodeId: string, inPort: string): Part {
    const node = nodesById.get(nodeId)
    const def = node && nodeDefs.get(node.kind)
    if (node && !def) {
      const summary = `Skipped "${titleOf(node)}": this node no longer exists, so nothing wired after it runs.`
      addIssue(node.id, summary)
      steps.push({ nodeId: node.id, kind: node.kind, title: titleOf(node), status: 'fail', summary })
    }
    if (!node || !def?.execute) return
    if (stepCount >= maxSteps) {
      leaving = 'run'
      stoppedReason = 'step-limit'
      addIssue(node.id, `Stopped at "${titleOf(node)}" after ${maxSteps} steps: the board keeps going round.`)
      return
    }
    stepCount++
    visitedNodes.push(node.id)
    if (rolls.ran.has(node.id)) rolls = freshRolls()
    rolls.ran.add(node.id)
    values = new Map()

    const queued: LogicPulse[] = []
    let stops = false
    /** The rolls a loop step read its condition with, handed on to the turn it decided on. */
    let ahead: Rolls | null = null
    const io = makeIO(node, {
      fire: (port, outputs) => void queued.push(new LogicPulse(port, outputs)),
      stopLoop: () => {
        if (turning > 0) stops = true
        return turning > 0
      },
      nextTurn: () => {
        ahead = freshRolls()
        values = new Map()
      }
    })
    /** Reads on behalf of the step, with the coming turn's rolls once it has asked for them. */
    const read = io.input
    io.input = (id) => {
      if (!ahead) return read(id)
      const outer = rolls
      rolls = ahead
      try {
        return read(id)
      } finally {
        rolls = outer
      }
    }

    function* flush(): Part {
      while (queued.length && !leaving) yield runPulse(nodeId, queued.shift() as LogicPulse, null)
    }

    const from = steps.length
    const made = def.execute(io, inPort)
    noteDone(node, from)
    yield flush()
    if (made) {
      let answer: unknown
      let failure: { err: unknown } | null = null
      while (!leaving) {
        const from = steps.length
        const next = failure ? made.throw((failure as { err: unknown }).err) : made.next(answer)
        failure = null
        noteDone(node, from)
        yield flush()
        if (next.done || leaving) break
        if (next.value instanceof LogicPulse) {
          const turnRolls = next.value.turn ? ahead : null
          ahead = null
          answer = yield runPulse(nodeId, next.value, turnRolls)
        } else {
          try {
            answer = yield next.value
          } catch (err) {
            failure = { err }
          }
        }
        // What ran or finished meanwhile may have changed what the step reads next.
        values = new Map()
      }
    }
    if (stops && !leaving) leaving = 'loop'
  }

  function* wholeRun(): Part {
    if (!root) return
    if (!opts.resumeFrom) {
      yield runStep(root.id, 'exec')
      return
    }
    // Picked up again: On Trigger gives its values without running on, then the paused step's path runs.
    nodeDefs.get(root.kind)?.execute?.(makeIO(root, { ...readOnly, fire: (_port, outputs) => void (outputs && given.set(root.id, outputs)) }), 'exec')
    const { nodeId, port, outputs } = opts.resumeFrom
    if (outputs) given.set(nodeId, outputs)
    visitedNodes.push(nodeId)
    yield follow(nodeId, port)
  }

  return { work: unrolled(wholeRun()), result: () => ({ steps, visitedNodes, visitedEdges, wires: [...carried.values()], issues, stoppedReason }) }
}

/** Runs a board in one go (the dry run). Nothing in it may wait. */
export function evaluateLogicBoard(graph: PlacedGraphDoc<PlacedNodeDoc>, opts: LogicEvalOptions): LogicEvalResult {
  const { work, result } = startLogicRun(graph, opts)
  if (!work.next().done) throw new Error('A step of this board waits for something, so it can only run live.')
  return result()
}

/** Runs a board live, waiting where its steps do. */
export async function runLogicBoard(graph: PlacedGraphDoc<PlacedNodeDoc>, opts: LogicEvalOptions): Promise<LogicEvalResult> {
  const { work, result } = startLogicRun(graph, opts)
  let next = work.next()
  while (!next.done) {
    let settled: { answer: unknown } | { err: unknown }
    try {
      settled = { answer: await next.value }
    } catch (err) {
      settled = { err }
    }
    next = 'err' in settled ? work.throw(settled.err) : work.next(settled.answer)
  }
  return result()
}
