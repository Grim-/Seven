import { buildDefaultParams } from '../extensions/paramSchema'
import {
  inlineKey,
  modeKey,
  nodeInputs,
  nodeParamFields,
  rampKey,
  NODE_SEED_KEY,
  EDITOR_KEY_PREFIX,
  exposedPortId,
  type GraphDoc,
  type MapNodeSpec,
  type GraphNodeDoc,
  type GraphNodeResult
} from './graph'
import { valuePart } from './parts'
import type { RampSpec } from './ramp'
import { convertWire } from './resolve'
import { hashText, mixSeed, stableText } from './seed'
import { graphTypeRegistry, type GraphPortMode, type PortType } from './types'
import { inputPartType, writeInputPart } from './partWriters'
import type { GraphValue, MapValue } from './values'

export interface GraphEnv {
  width: number
  height: number
  seed: number
  /** Values a calling Subgraph node gives this graph's exposed inputs, by `exposedPortId(node, port)`; they stand in for the inline values. */
  inputs?: Readonly<Record<string, GraphValue>>
  /** Ids of the graphs running this one, outermost first: a graph never runs inside itself. */
  stack?: readonly string[]
  /** What the host running the graph gives its nodes (the map open in an editor…), by key; passed on to Subgraphs. */
  context?: Readonly<Record<string, unknown>>
}

/** One node's last run: kept between runs so a node whose settings and inputs did not change is not run again. */
export interface GraphNodeRun {
  hash: string
  outputs: GraphNodeResult
  issues: string[]
  ms: number
}

export type GraphRunCache = Map<string, GraphNodeRun>

/** Every node's run: its outputs, what went wrong on it, and how long it took. */
export interface GraphRun {
  nodes: Map<string, GraphNodeRun>
  totalMs: number
}

/** Splits `out.part` into the output and the part (`out.shapes:rooms` → `out`, `shapes:rooms`). */
export function splitPort(port: string): [string, string | null] {
  const dot = port.indexOf('.')
  return dot < 0 ? [port, null] : [port.slice(0, dot), port.slice(dot + 1)]
}

const isMode = (v: unknown): v is GraphPortMode => v === 'code' || v === 'ramp'

/** A node's settings with every default filled in. */
export function nodeParams(def: MapNodeSpec, params: Record<string, unknown>): Record<string, unknown> {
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

/** The size and seed of the Map an entry node gives, else `env` unchanged. */
function adoptEntry(env: GraphEnv, outputs: GraphNodeResult): GraphEnv {
  const map = Object.values(outputs).find((v) => v?.kind === 'map')
  return map?.kind === 'map' ? { ...env, width: map.map.width, height: map.map.height, seed: map.map.seed } : env
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())

/**
 * Runs a graph with no UI: each node after the nodes wired into it. Every wire's value goes through
 * the one resolver (`convertWire`); a refused wire, a missing input, an unknown node and a node that
 * fails are each said on that node, never passed over. With a `cache`, a node whose settings and
 * inputs are unchanged since its last run keeps that run.
 */
export async function evaluateGraph(
  doc: GraphDoc,
  nodes: { get(id: string): MapNodeSpec | undefined },
  startEnv: GraphEnv,
  cache?: GraphRunCache
): Promise<GraphRun> {
  const start = now()
  let env = startEnv
  const runs = new Map<string, GraphNodeRun>()
  const { order, looped } = runOrder(doc, (n) => nodes.get(n.kind)?.isEntry === true)
  for (const id of looped) runs.set(id, { hash: '', outputs: {}, issues: ['This node is part of a loop of wires'], ms: 0 })

  for (const node of order) {
    const def = nodes.get(node.kind)
    if (!def) {
      runs.set(node.id, { hash: '', outputs: {}, issues: [`Unknown node “${node.kind}”`], ms: 0 })
      continue
    }
    const params = nodeParams(def, node.params)
    const specs = nodeInputs(def, params)
    const wires = doc.edges.filter((e) => e.toNodeId === node.id)
    const hash = hashText(
      `${node.kind}|${env.width}x${env.height}|${env.seed}|${stableText(env.context ?? {})}|${def.dependsOn?.(params) ?? ''}|${stableText(Object.fromEntries(Object.entries(params).filter(([k]) => !k.startsWith(EDITOR_KEY_PREFIX))))}|${wires
        .map((e) => `${e.toPort ?? ''}<${e.fromPort}<${runs.get(e.fromNodeId)?.hash ?? '?'}`)
        .join('|')}`
    )
    const cached = cache?.get(node.id)
    if (cached && cached.hash === hash) {
      runs.set(node.id, cached)
      if (def.isEntry) env = adoptEntry(env, cached.outputs)
      continue
    }

    const issues: string[] = []
    const sourceOf = (portId: string): GraphValue | null | undefined => {
      const edge = wires.find((e) => (e.toPort ?? specs[0]?.id) === portId)
      if (!edge) return undefined
      const [port, part] = splitPort(edge.fromPort)
      const whole = runs.get(edge.fromNodeId)?.outputs[port]
      if (!whole) return null
      return part ? valuePart(whole, part) : whole
    }

    const values = new Map<string, GraphValue | null>()
    let map: MapValue | null = null
    const ordered = [...specs].sort((a, b) => Number(b.type.type === 'map') - Number(a.type.type === 'map'))
    for (const spec of ordered) {
      const source = sourceOf(spec.id)
      const given = source === undefined ? env.inputs?.[exposedPortId(node.id, spec.id)] : undefined
      if (given) {
        values.set(spec.id, given)
        if (!map && given.kind === 'map') map = given.map
        continue
      }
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
        issues.push(`${spec.label}: the wire's source gave nothing`)
        values.set(spec.id, null)
        continue
      }
      const mode = params[modeKey(spec.id)]
      const to: PortType = { ...spec.type, ...(isMode(mode) ? { mode } : {}) }
      const portIssues: string[] = []
      const ramp = (params[rampKey(spec.id)] as RampSpec | undefined) ?? null
      const out = convertWire(source, to, { width: env.width, height: env.height, map, ramp, issues: portIssues })
      for (const msg of portIssues) issues.push(`${spec.label}: ${msg}`)
      if ('reason' in out) {
        issues.push(`${spec.label}: ${out.reason}`)
        values.set(spec.id, null)
        continue
      }
      values.set(spec.id, out.value)
      if (!map && out.value.kind === 'map') map = out.value.map
    }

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
          issues.push(`${name}: the wire's source gave nothing`)
          continue
        }
        const portIssues: string[] = []
        const out = convertWire(source, to, { width: env.width, height: env.height, map, ramp: null, issues: portIssues })
        for (const msg of portIssues) issues.push(`${name}: ${msg}`)
        if ('reason' in out) {
          issues.push(`${name}: ${out.reason}`)
          continue
        }
        const written = writeInputPart(spec, values.get(spec.id) ?? null, part, out.value, { width: env.width, height: env.height })
        if ('reason' in written) {
          issues.push(`${name}: ${written.reason}`)
          continue
        }
        values.set(spec.id, written)
      }
    }

    const nodeStart = now()
    let outputs: GraphNodeResult = {}
    try {
      outputs = await def.evaluate({
        input: (id) => values.get(id) ?? null,
        param: (key) => params[key],
        nodeId: node.id,
        width: env.width,
        height: env.height,
        seed: def.seeded ? mixSeed(env.seed, Number(params[NODE_SEED_KEY])) : env.seed,
        env,
        issue: (message) => issues.push(message)
      })
    } catch (err) {
      issues.push(`Failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    if (def.isEntry) env = adoptEntry(env, outputs)
    const run = { hash, outputs, issues, ms: now() - nodeStart }
    runs.set(node.id, run)
    if (!issues.length) cache?.set(node.id, run)
  }
  return { nodes: runs, totalMs: now() - start }
}
