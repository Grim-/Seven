import { buildDefaultParams } from '../extensions/paramSchema'
import {
  inlineKey,
  modeKey,
  nodeInputs,
  nodeParamFields,
  rampKey,
  NODE_SEED_KEY,
  EDITOR_KEY_PREFIX,
  type GraphDoc,
  type GraphNodeIOBase,
  type GraphNodeSpec,
  type MapInputSpec,
  type GraphNodeDoc,
  type GraphNodeResult,
  type AreaInputs,
  type GraphNodePasses,
  type GridArea
} from './graph'
import { valuePart } from './parts'
import { boundProperty, propertyValue } from './properties'
import type { RampSpec } from './ramp'
import { convertWire } from './resolve'
import { hashText, mixSeed, stableText } from './seed'
import { graphTypeRegistry, type ConvertContext, type GraphPortMode, type PortType } from './types'
import { inputPartType, writeInputPart } from './partWriters'
import type { GraphValue } from './values'

/** What a graph runs with, whatever its kind; a kind adds its own (a map graph: the grid size). */
export interface GraphEnv {
  seed: number
  /** Values whatever runs this graph (a Subgraph node, a recipe runner) gives its properties, by property id; they stand in for their defaults. */
  inputs?: Readonly<Record<string, GraphValue>>
  /** Ids of the graphs running this one, outermost first: a graph never runs inside itself. */
  stack?: readonly string[]
  /** What the host running the graph gives its nodes (the map open in an editor…), by key; passed on to Subgraphs. */
  context?: Readonly<Record<string, unknown>>
  /** The value a graph that takes one is given (`graphTakes`), read by its starting node; `key` names it for the run cache. */
  given?: { value: GraphValue; key: string }
}

/**
 * What one kind of graph (map, VFX…) adds to running a graph: everything else (run order, inline
 * values, wires and their conversions, parts, properties, the cache, issues) is the same for all.
 */
export interface GraphKind<E extends GraphEnv, IO extends GraphNodeIOBase<E>> {
  readonly id: string
  /** What of the env a node's result depends on besides the context, as text (for the run cache). */
  envKey(env: E): string
  /** The env after the entry node ran, from its outputs and the whole grid size it gave (`GraphNodeSpec.extent`), if it gave one. */
  adoptEntry?(env: E, outputs: GraphNodeResult, extent: GraphNodeRun['extent']): E
  /** Whether an input is read before the others, so they can be converted against it. */
  readFirst?(spec: MapInputSpec): boolean
  /** What wire conversions into a node's inputs work with besides the value and ramp; `read` are its inputs read so far, in order. */
  convertBase(env: E, read: readonly (GraphValue | null)[]): Omit<ConvertContext, 'ramp' | 'issues'>
  /** Prepares a run before any node runs (a map graph works out the part of its grid each node must work out); left out, the env as given. */
  plan?(doc: GraphDoc, nodes: { get(id: string): GraphNodeSpec<IO> | undefined }, env: E): E
  /** The env one node runs with; left out, the run's. */
  nodeEnv?(env: E, nodeId: string): E
  /** The env of a run asked for area `area` of the grid alone, from a run's env (its grid size known); needed by nodes with `passes`. */
  windowed?(env: E, area: GridArea): E
  /** A value laid over the part `from` works out, cut to area `area` of the grid when that part holds it; null when it doesn't. */
  within?(value: GraphValue, from: E, area: GridArea): GraphValue | null
  /** What of the env a node's result over all of the grid depends on, whatever part it works out (for what `passes` gather); left out, `envKey`. */
  wholeKey?(env: E): string
  /**
   * A value one node gave as another takes it into input `spec`, from the env each ran with and the grid of its own it is
   * laid over, if any (a map graph cuts it to the part the other works out); left out, as given.
   */
  carry?(value: GraphValue, from: E, to: E, own: OwnGrid | null, spec: MapInputSpec): GraphValue
  /**
   * The env a node runs with, given what is wired into it (in the order of its inputs): a node working on something with
   * a grid of its own (`GraphNodeRun.own`) works over that grid. Left out, as `nodeEnv` gave it.
   */
  laidOver?(env: E, wired: readonly WiredValue[]): E
  /** The grid of its own a node's outputs are laid over, when it isn't the run's: from the env it ran with, what it gave, whether it lies over the grid (`GraphNodeSpec.placed`), and its inputs. */
  ownGrid?(env: E, outputs: GraphNodeResult, placed: boolean, input: (id: string) => GraphValue | null): OwnGrid | null
  /** What a node of this kind is given while it runs. */
  nodeIO(io: GraphNodeIOBase<E>, env: E): IO
}

/** The size of a grid. */
export interface GridSize {
  width: number
  height: number
}

/** A grid of its own a node gave (`GraphNodeRun.own`), and its full size when a draft made it smaller. */
export interface OwnGrid extends GridSize {
  full?: GridSize
}

/** Something wired into a node: the input it goes to (`part` when only to a part of it), its value, and the grid of its own it is laid over, if any. */
export interface WiredValue {
  spec: MapInputSpec
  part: boolean
  value: GraphValue
  own: OwnGrid | null
}

/** One node's last run: kept between runs so a node whose settings and inputs did not change is not run again. */
export interface GraphNodeRun {
  hash: string
  outputs: GraphNodeResult
  issues: string[]
  ms: number
  /** A starting node of a graph laid over a grid: the whole grid size it gave (`GraphNodeSpec.extent`). */
  extent?: GridSize
  /** The grid of its own its outputs are laid over (a node with its own Size, and what works on what it gave); left out, the run's. */
  own?: OwnGrid
}

export type GraphRunCache = Map<string, GraphNodeRun>

/** What nodes with `passes` gathered from all of the grid, by what it depends on: kept across runs of parts of one grid. */
export type GatheredCache = Map<string, unknown>

/** The nodes `id` reads, wired in however far back, with `id` and the wires between them: the graph up to `id`. */
function upstreamOf(doc: GraphDoc, id: string): GraphDoc {
  const keep = new Set([id])
  for (let grew = true; grew; ) {
    grew = false
    for (const e of doc.edges) {
      if (!keep.has(e.toNodeId) || keep.has(e.fromNodeId)) continue
      keep.add(e.fromNodeId)
      grew = true
    }
  }
  return { ...doc, nodes: doc.nodes.filter((n) => keep.has(n.id)), edges: doc.edges.filter((e) => keep.has(e.toNodeId) && keep.has(e.fromNodeId)) }
}

/** Every node's run: its outputs, what went wrong on it, and how long it took. */
export interface GraphRun {
  nodes: Map<string, GraphNodeRun>
  totalMs: number
  /** For a run that stops at a node (`stopAt`): that node's inputs, as it is given them. */
  inputs?: ReadonlyMap<string, GraphValue | null>
}

/** Splits `out.part` into the output and the part (`out.shapes:rooms` → `out`, `shapes:rooms`). */
export function splitPort(port: string): [string, string | null] {
  const dot = port.indexOf('.')
  return dot < 0 ? [port, null] : [port.slice(0, dot), port.slice(dot + 1)]
}

const isMode = (v: unknown): v is GraphPortMode => v === 'code' || v === 'ramp'

/** What a graph takes from whatever runs it: the type its starting node is given, or null when it takes nothing (it makes its result). */
export function graphTakes(doc: GraphDoc, nodes: { get(id: string): GraphNodeSpec<never> | undefined }): PortType | null {
  for (const n of doc.nodes) {
    const def = nodes.get(n.kind)
    if (def?.isEntry && def.takes) return def.takes
  }
  return null
}

/** True when a node of the graph reads what only the host running it has (`GraphNodeSpec.needsHost`). */
export function graphNeedsHost(doc: GraphDoc, nodes: { get(id: string): GraphNodeSpec<never> | undefined }): boolean {
  return doc.nodes.some((n) => nodes.get(n.kind)?.needsHost?.(n.params) === true)
}

/** A node's settings with every default filled in. */
export function nodeParams(def: GraphNodeSpec, params: Record<string, unknown>): Record<string, unknown> {
  return { ...buildDefaultParams(nodeParamFields(def, params)), ...params }
}

/** Nodes in an order where every node comes after the nodes wired into it; nodes in a loop are left out. */
function runOrder(doc: GraphDoc, isEntry: (node: GraphNodeDoc) => boolean): { order: GraphNodeDoc[]; looped: Set<string> } {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const state = new Map<string, 'busy' | 'done'>()
  const order: GraphNodeDoc[] = []
  const looped = new Set<string>()
  const visit = (id: string): boolean => {
    const s = state.get(id)
    if (s === 'done') return !looped.has(id)
    if (s === 'busy') {
      looped.add(id)
      return false
    }
    state.set(id, 'busy')
    let ok = true
    for (const e of doc.edges) if (e.toNodeId === id && byId.has(e.fromNodeId) && !visit(e.fromNodeId)) ok = false
    state.set(id, 'done')
    if (!ok) looped.add(id)
    const node = byId.get(id)
    if (ok && node) order.push(node)
    return ok
  }
  for (const n of [...doc.nodes.filter(isEntry), ...doc.nodes]) visit(n.id)
  return { order, looped }
}

/** Hears how many of a run's nodes have run (`ran`) of how many (`of`). */
export type GraphProgress = (ran: number, of: number) => void

/** Cooperative cancellation and yielding for main-thread evaluations so the UI can paint progress and stop cleanly. */
export interface GraphEvalControl {
  signal?: AbortSignal
  yieldStep?: () => Promise<void>
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())

/**
 * Runs a graph with no UI: each node after the nodes wired into it. Every wire's value goes through
 * the one resolver (`convertWire`); a refused wire, a missing input, an unknown node and a node that
 * fails are each said on that node, never passed over. With a `cache`, a node whose settings and
 * inputs are unchanged since its last run keeps that run. `progress` hears how many of its nodes have run of how many
 * (this run's own nodes, not those of the runs inside it).
 */
export async function evaluateGraph<E extends GraphEnv, IO extends GraphNodeIOBase<E>>(
  doc: GraphDoc,
  nodes: { get(id: string): GraphNodeSpec<IO> | undefined },
  kind: GraphKind<E, IO>,
  startEnv: E,
  cache?: GraphRunCache,
  gathered: GatheredCache = new Map(),
  stopAt?: string,
  progress?: GraphProgress,
  control?: GraphEvalControl
): Promise<GraphRun> {
  const start = now()
  let env = kind.plan?.(doc, nodes, startEnv) ?? startEnv
  const runs = new Map<string, GraphNodeRun>()
  /** The env each node ran with, so what it gave is carried to the nodes after it as they take it. */
  const ranWith = new Map<string, E>()
  /** The env after a starting node ran: what it gave is laid over the part of the grid it set (the grid's size known only now). */
  const adopt = (id: string, outputs: GraphNodeResult, extent: GraphNodeRun['extent']) => {
    if (!kind.adoptEntry) return
    env = kind.adoptEntry(env, outputs, extent)
    ranWith.set(id, kind.nodeEnv?.(env, id) ?? env)
  }
  const properties = new Map((doc.properties ?? []).map((p) => [p.id, p]))
  const propertyValueIn = (id: string): GraphValue | null => {
    const p = properties.get(id)
    return p ? propertyValue(p, env.inputs?.[id]) : null
  }
  const { order, looped } = runOrder(doc, (n) => nodes.get(n.kind)?.isEntry === true)
  /** Per node, what its result over all of the grid depends on (for what `passes` gather). */
  const contents = new Map<string, string>()
  /**
   * Runs a node's `passes`: what it gathers from all of the grid is worked out once per `content` (kept in `gathered`),
   * each area it reads is the graph up to it run over that area alone, and it gives its outputs over its own part.
   */
  const runPasses = async (passes: GraphNodePasses<IO, unknown>, io: IO, content: string, id: string, own: E, values: ReadonlyMap<string, GraphValue | null>): Promise<GraphNodeResult> => {
    const windowed = kind.windowed
    if (!windowed) throw new Error(`A ${kind.id} graph can't work out a node a part at a time.`)
    const upstream = upstreamOf(doc, id)
    const read: AreaInputs = async (area) => {
      // Inside the part its inputs were worked out over, they are cut from them; elsewhere the graph up to it runs over the area.
      const cut = kind.within ? new Map([...values].map(([port, value]) => [port, value && kind.within!(value, own, area)])) : null
      if (cut && [...values].every(([port, value]) => !value || cut.get(port))) return { input: (port) => cut.get(port) ?? null }
      const run = await evaluateGraph(upstream, nodes, kind, windowed(env, area), undefined, gathered, id)
      const inputs = run.inputs ?? new Map<string, GraphValue | null>()
      return { input: (port) => inputs.get(port) ?? null }
    }
    if (!gathered.has(content)) gathered.set(content, await passes.gather(io, read))
    return passes.give(io, gathered.get(content), read)
  }
  for (const id of looped) runs.set(id, { hash: '', outputs: {}, issues: ['This node is part of a loop of wires'], ms: 0 })

  for (const [ran, node] of order.entries()) {
    if (control?.signal?.aborted) break
    progress?.(ran, order.length)
    if (control?.yieldStep) {
      await control.yieldStep()
      if (control.signal?.aborted) break
    }
    const def = nodes.get(node.kind)
    if (!def) {
      runs.set(node.id, { hash: '', outputs: {}, issues: [`Unknown node “${node.kind}”`], ms: 0 })
      continue
    }
    const params = nodeParams(def, node.params)
    const specs = nodeInputs(def, params)
    const wires = doc.edges.filter((e) => e.toNodeId === node.id)
    const wired: WiredValue[] = specs.flatMap((spec) =>
      wires.flatMap((e) => {
        const [port, part] = splitPort(e.toPort ?? specs[0]?.id ?? '')
        const from = runs.get(e.fromNodeId)
        const value = from?.outputs[splitPort(e.fromPort)[0]]
        return port === spec.id && from && value ? [{ spec, part: part !== null, value, own: from.own ?? null }] : []
      })
    )
    const nodeEnv = kind.nodeEnv?.(env, node.id) ?? env
    const own = kind.laidOver?.(nodeEnv, wired) ?? nodeEnv
    ranWith.set(node.id, own)
    const read = boundProperty(params)
    const self = `${node.kind}|${stableText(env.context ?? {})}|${def.takes ? (env.given?.key ?? '') : ''}|${def.dependsOn?.(params) ?? ''}|${read ? stableText(propertyValueIn(read)) : ''}|${stableText(Object.fromEntries(Object.entries(params).filter(([k]) => !k.startsWith(EDITOR_KEY_PREFIX))))}`
    const wiredBy = (of: (id: string) => string | undefined) => wires.map((e) => `${e.toPort ?? ''}<${e.fromPort}<${of(e.fromNodeId) ?? '?'}`).join('|')
    const hash = hashText(`${self}|${kind.envKey(own)}|${wiredBy((id) => runs.get(id)?.hash)}`)
    const content = hashText(`${self}|${(kind.wholeKey ?? kind.envKey)(env)}|${wiredBy((id) => contents.get(id))}`)
    contents.set(node.id, content)
    const cached = node.id === stopAt ? undefined : cache?.get(node.id)
    if (cached && cached.hash === hash) {
      runs.set(node.id, cached)
      if (def.isEntry) adopt(node.id, cached.outputs, cached.extent)
      continue
    }

    const issues: string[] = []
    const sourceOf = (portId: string): GraphValue | null | undefined => {
      const edge = wires.find((e) => (e.toPort ?? specs[0]?.id) === portId)
      if (!edge) return undefined
      const [port, part] = splitPort(edge.fromPort)
      const fromRun = runs.get(edge.fromNodeId)
      const given = fromRun?.outputs[port]
      if (!given) return null
      const from = ranWith.get(edge.fromNodeId)
      const spec = specs.find((s) => s.id === splitPort(portId)[0])
      const whole = from && spec && kind.carry ? kind.carry(given, from, own, fromRun.own ?? null, spec) : given
      return part ? valuePart(whole, part) : whole
    }

    /** Why the wire into `portId` brings nothing: the node it comes from, and what went wrong there. */
    const gaveNothing = (portId: string): string => {
      const edge = wires.find((e) => (e.toPort ?? specs[0]?.id) === portId)
      const from = edge && doc.nodes.find((n) => n.id === edge.fromNodeId)
      const label = from ? (nodes.get(from.kind)?.label ?? from.kind) : 'the node wired in'
      const why = edge && runs.get(edge.fromNodeId)?.issues[0]
      return why ? `nothing came from ${label} (${why})` : `${label} made nothing for this input`
    }

    const values = new Map<string, GraphValue | null>()
    const first = (spec: MapInputSpec) => Number(kind.readFirst?.(spec) ?? false)
    const ordered = [...specs].sort((a, b) => first(b) - first(a))
    const base = () => kind.convertBase(own, [...values.values()])
    for (const spec of ordered) {
      const source = sourceOf(spec.id)
      if (source === undefined) {
        const raw = spec.wireOnly ? undefined : (params[inlineKey(spec.id)] ?? spec.stored)
        const inline = raw === undefined ? null : graphTypeRegistry.get(spec.type.type)?.inline?.(raw) ?? null
        const value = inline ?? spec.default ?? null
        const partsWired = wires.some((e) => e.toPort?.startsWith(`${spec.id}.`))
        if (!value && !spec.optional && !partsWired) issues.push(`${spec.label} needs an input`)
        values.set(spec.id, value)
        continue
      }
      if (source === null) {
        issues.push(`${spec.label}: ${gaveNothing(spec.id)}`)
        values.set(spec.id, null)
        continue
      }
      const mode = params[modeKey(spec.id)]
      const to: PortType = { ...spec.type, ...(isMode(mode) ? { mode } : {}) }
      const portIssues: string[] = []
      const ramp = (params[rampKey(spec.id)] as RampSpec | undefined) ?? null
      const out = convertWire(source, to, { ...base(), ramp, issues: portIssues })
      for (const msg of portIssues) issues.push(`${spec.label}: ${msg}`)
      if ('reason' in out) {
        issues.push(`${spec.label}: ${out.reason}`)
        values.set(spec.id, null)
        continue
      }
      values.set(spec.id, out.value)
    }
    const partBase = base()

    // A wire into one part of an input (`range.x`, `map.temperature`) replaces that part of whatever the
    // input holds, through its type's part writer.
    for (const spec of specs) {
      for (const edge of wires) {
        const [base, part] = splitPort(edge.toPort ?? '')
        if (base !== spec.id || !part) continue
        const name = `${spec.label} ${part}`
        const to = inputPartType(spec, part)
        if (!to) {
          issues.push(`${spec.label} has no part “${part}”`)
          continue
        }
        const source = sourceOf(edge.toPort as string)
        if (!source) {
          issues.push(`${name}: ${gaveNothing(edge.toPort ?? '')}`)
          continue
        }
        const portIssues: string[] = []
        const out = convertWire(source, to, { ...partBase, ramp: null, issues: portIssues })
        for (const msg of portIssues) issues.push(`${name}: ${msg}`)
        if ('reason' in out) {
          issues.push(`${name}: ${out.reason}`)
          continue
        }
        const written = writeInputPart(spec, values.get(spec.id) ?? null, part, out.value, { width: partBase.width, height: partBase.height })
        if ('reason' in written) {
          issues.push(`${name}: ${written.reason}`)
          continue
        }
        values.set(spec.id, written)
      }
    }
    if (node.id === stopAt) return { nodes: runs, totalMs: now() - start, inputs: values }

    const nodeStart = now()
    let outputs: GraphNodeResult = {}
    let extent: GraphNodeRun['extent']
    try {
      const io: GraphNodeIOBase<E> = {
        input: (id) => values.get(id) ?? null,
        wired: (id) => wires.some((e) => (e.toPort ?? specs[0]?.id) === id),
        param: (key) => params[key],
        property: (id) => propertyValueIn(id),
        nodeId: node.id,
        seed: def.seeded ? mixSeed(env.seed, Number(params[NODE_SEED_KEY])) : env.seed,
        env: own,
        issue: (message) => issues.push(message)
      }
      const nodeIo = kind.nodeIO(io, own)
      outputs = def.passes ? await runPasses(def.passes, nodeIo, content, node.id, own, values) : def.evaluate ? await def.evaluate(nodeIo) : {}
      extent = def.extent?.(nodeIo)
    } catch (err) {
      issues.push(`Failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    if (def.isEntry) adopt(node.id, outputs, extent)
    const placed = def.placed?.(params, (port) => wires.some((e) => splitPort(e.toPort ?? specs[0]?.id ?? '')[0] === port)) !== false
    const ownGrid = def.isEntry ? null : (kind.ownGrid?.(own, outputs, placed, (id) => values.get(id) ?? null) ?? null)
    const run: GraphNodeRun = { hash, outputs, issues, ms: now() - nodeStart, ...(extent ? { extent } : {}), ...(ownGrid ? { own: ownGrid } : {}) }
    runs.set(node.id, run)
    if (!issues.length) cache?.set(node.id, run)
  }
  progress?.(order.length, order.length)
  return { nodes: runs, totalMs: now() - start }
}
