import { ExtensionRegistry, type RegisteredExtension } from '../../extensions/registry'
import type { Point2D } from '../motion/registry'
import type { VfxEventEdge, VfxEventGraph, VfxFlowNodeConfig } from '../types'

export const MAX_EVENT_HOPS_PER_FRAME = 64
export const MAX_TIMERS_PER_NODE = 32
export const MIN_REPEAT_INTERVAL_MS = 16

export interface FlowTimer {
  id: number
  nodeId: string
  remainingMs: number
  /** Callback invoked when timer expires. */
  fire: () => void
}

export interface FlowRunnerContext {
  nodeId: string
  params: Readonly<Record<string, unknown>>
  /** Current instance elapsed ms. */
  elapsedMs: number
  /** Deterministic or Math.random() source (injectable for tests). */
  random: () => number
  /** Emit an event out of one of this flow node's output ports. */
  emit: (outPort: string, pos: Point2D) => void
  /** Number of outgoing edges wired to `outPort` (used by ordered `Then` ports). */
  outgoingCount: (outPort: string) => number
  /** Emit an event along a single outgoing edge `index` of `outPort` (used by staggered ordered `Sequence`). */
  emitAt: (outPort: string, index: number, pos: Point2D) => void
  /** Schedule a timer owned by this node (cancelled automatically on cancelNode / cancelAll). */
  schedule: (delayMs: number, fire: () => void) => boolean
  /** Cancel all pending timers owned by this node. */
  cancelOwnTimers: () => void
  /** Per-node mutable state bag. */
  state: Record<string, unknown>
}

export interface VfxFlowRunner extends RegisteredExtension {
  readonly id: string
  readonly label: string
  onInput(port: string, pos: Point2D, ctx: FlowRunnerContext): void
}

/** Modular registry for VFX event flow node runners (Delay, Repeat, Sequence, Chance, Cooldown, plus extensions). */
export const vfxFlowRunnerRegistry = new ExtensionRegistry<VfxFlowRunner>('vfxFlowRunners')

export function registerVfxFlowRunner(runner: VfxFlowRunner, ownerId?: string | null): () => void {
  return vfxFlowRunnerRegistry.register(runner, ownerId ?? null)
}

const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)
const bool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : fb)

// Built-in flow runners (modular registrations, zero kind-branching in router)

registerVfxFlowRunner(
  {
    id: 'vfx_delay',
    label: 'Delay',
    onInput(port, pos, ctx) {
      if (port === 'cancel') {
        ctx.cancelOwnTimers()
        return
      }
      if (port !== 'in') return
      const base = Math.max(0, num(ctx.params.durationMs, 250))
      const jitter = Math.max(0, num(ctx.params.jitterMs, 0))
      const delta = jitter > 0 ? (ctx.random() * 2 - 1) * jitter : 0
      const delayMs = Math.max(0, base + delta)
      const snap = { x: pos.x, y: pos.y }
      if (delayMs <= 0) {
        ctx.emit('out', snap)
        return
      }
      ctx.schedule(delayMs, () => ctx.emit('out', snap))
    }
  },
  'builtin'
)

registerVfxFlowRunner(
  {
    id: 'vfx_repeat',
    label: 'Repeat',
    onInput(port, pos, ctx) {
      if (port === 'stop') {
        ctx.state.active = false
        ctx.cancelOwnTimers()
        return
      }
      if (port !== 'start') return
      ctx.cancelOwnTimers()
      const maxCount = Math.max(0, Math.round(num(ctx.params.count, 3)))
      const intervalMs = Math.max(MIN_REPEAT_INTERVAL_MS, num(ctx.params.intervalMs, 200))
      const immediate = bool(ctx.params.immediate, true)
      const snap = { x: pos.x, y: pos.y }
      ctx.state.active = true
      ctx.state.fired = 0

      const tick = () => {
        if (!ctx.state.active) return
        const nextFired = (ctx.state.fired as number) + 1
        ctx.state.fired = nextFired
        ctx.emit('tick', snap)
        if (maxCount > 0 && nextFired >= maxCount) {
          ctx.state.active = false
          ctx.emit('done', snap)
          return
        }
        ctx.schedule(intervalMs, tick)
      }

      if (immediate) tick()
      else ctx.schedule(intervalMs, tick)
    }
  },
  'builtin'
)

registerVfxFlowRunner(
  {
    id: 'vfx_sequence',
    label: 'Sequence',
    onInput(port, pos, ctx) {
      if (port === 'cancel') {
        ctx.cancelOwnTimers()
        return
      }
      if (port !== 'in') return
      const count = ctx.outgoingCount('then')
      const staggerMs = Math.max(0, num(ctx.params.staggerMs, 0))
      const snap = { x: pos.x, y: pos.y }
      for (let i = 0; i < count; i++) {
        const delay = i * staggerMs
        if (delay <= 0) ctx.emitAt('then', i, snap)
        else ctx.schedule(delay, () => ctx.emitAt('then', i, snap))
      }
    }
  },
  'builtin'
)

registerVfxFlowRunner(
  {
    id: 'vfx_chance',
    label: 'Chance',
    onInput(port, pos, ctx) {
      if (port !== 'in') return
      const chance = Math.max(0, Math.min(1, num(ctx.params.chance, 0.5)))
      ctx.emit(ctx.random() <= chance ? 'pass' : 'fail', { x: pos.x, y: pos.y })
    }
  },
  'builtin'
)

registerVfxFlowRunner(
  {
    id: 'vfx_cooldown',
    label: 'Cooldown',
    onInput(port, pos, ctx) {
      if (port === 'reset') {
        ctx.state.lastMs = -Infinity
        return
      }
      if (port !== 'in') return
      const cooldownMs = Math.max(0, num(ctx.params.cooldownMs, 150))
      const lastMs = typeof ctx.state.lastMs === 'number' ? ctx.state.lastMs : -Infinity
      if (ctx.elapsedMs - lastMs < cooldownMs) return
      ctx.state.lastMs = ctx.elapsedMs
      ctx.emit('out', { x: pos.x, y: pos.y })
    }
  },
  'builtin'
)

export interface EventRouterCallbacks {
  /** Called when an event arrives at a non-flow target node (a layer or sub-emitter). */
  onTargetEvent: (nodeId: string, port: string, pos: Point2D) => void
  /** Called once if the per-frame hop budget is exceeded (cycle protection). */
  onHopLimitExceeded?: () => void
  /** Optional RNG override for deterministic testing. */
  random?: () => number
}

/**
 * Per-instance event router & timer scheduler for compiled `VfxEventGraph`s.
 * Pure TypeScript with zero DOM/PixiJS dependencies.
 */
export class VfxEventRouter {
  private readonly edgesBySource = new Map<string, VfxEventEdge[]>()
  private readonly flowNodes = new Map<string, VfxFlowNodeConfig>()
  private readonly flowStates = new Map<string, Record<string, unknown>>()
  private readonly timers: FlowTimer[] = []
  private nextTimerId = 1
  private elapsedMs = 0
  private hopsThisFrame = 0
  private hopWarned = false
  private readonly random: () => number

  readonly rootId: string

  constructor(
    graph: VfxEventGraph,
    private readonly callbacks: EventRouterCallbacks
  ) {
    this.rootId = graph.rootId || 'root'
    this.random = callbacks.random ?? Math.random
    for (const fn of graph.flowNodes) {
      this.flowNodes.set(fn.id, fn)
      this.flowStates.set(fn.id, {})
    }
    for (const edge of graph.edges) {
      const key = `${edge.fromNodeId}:${edge.fromPort}`
      const list = this.edgesBySource.get(key)
      if (list) list.push(edge)
      else this.edgesBySource.set(key, [edge])
    }
  }

  /** Reset per-frame hop counter at the start of each simulation tick. */
  beginFrame(): void {
    this.hopsThisFrame = 0
  }

  /** Emit an event from `nodeId.port` at `pos`, routing through any wired flow nodes and targets. */
  emit(nodeId: string, port: string, pos: Point2D): void {
    const targets = this.edgesBySource.get(`${nodeId}:${port}`)
    if (!targets?.length) return
    for (let i = 0; i < targets.length; i++) {
      this.dispatchEdge(targets[i], pos)
    }
  }

  private emitEdgeAt(nodeId: string, port: string, index: number, pos: Point2D): void {
    const targets = this.edgesBySource.get(`${nodeId}:${port}`)
    const edge = targets?.[index]
    if (edge) this.dispatchEdge(edge, pos)
  }

  private dispatchEdge(edge: VfxEventEdge, pos: Point2D): void {
    if (this.hopsThisFrame >= MAX_EVENT_HOPS_PER_FRAME) {
      if (!this.hopWarned) {
        this.hopWarned = true
        this.callbacks.onHopLimitExceeded?.()
      }
      return
    }
    this.hopsThisFrame += 1

    const flow = this.flowNodes.get(edge.toNodeId)
    if (flow) {
      const runner = vfxFlowRunnerRegistry.get(flow.kind)
      if (!runner) return
      const state = this.flowStates.get(flow.id) ?? {}
      this.flowStates.set(flow.id, state)
      runner.onInput(edge.toPort, pos, {
        nodeId: flow.id,
        params: flow.params,
        elapsedMs: this.elapsedMs,
        random: this.random,
        emit: (outPort, outPos) => this.emit(flow.id, outPort, outPos),
        outgoingCount: (outPort) => this.edgesBySource.get(`${flow.id}:${outPort}`)?.length ?? 0,
        emitAt: (outPort, idx, outPos) => this.emitEdgeAt(flow.id, outPort, idx, outPos),
        schedule: (delayMs, fire) => this.scheduleTimer(flow.id, delayMs, fire),
        cancelOwnTimers: () => this.cancelNode(flow.id),
        state
      })
    } else {
      this.callbacks.onTargetEvent(edge.toNodeId, edge.toPort, pos)
    }
  }

  /** Emit an event from the graph's Root node (`start`, `stop`, `impact`, `travel`, or custom). */
  emitRoot(eventName: string, pos: Point2D): void {
    this.emit(this.rootId, eventName, pos)
  }

  /** Advance all pending timers by `dtMs` and fire any that have matured. */
  step(dtMs: number): void {
    this.elapsedMs += dtMs
    if (!this.timers.length) return
    const due: FlowTimer[] = []
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i]
      t.remainingMs -= dtMs
      if (t.remainingMs <= 0) {
        due.push(t)
        this.timers.splice(i, 1)
      }
    }
    // Fire oldest-scheduled due timers first for deterministic ordering
    due.sort((a, b) => a.id - b.id)
    for (const t of due) t.fire()
  }

  /** Cancel all pending timers owned by a specific flow node. */
  cancelNode(nodeId: string): void {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (this.timers[i].nodeId === nodeId) this.timers.splice(i, 1)
    }
  }

  /** Cancel all pending timers across the entire instance (called on Stop / dispose). */
  cancelAll(): void {
    this.timers.length = 0
    for (const state of this.flowStates.values()) {
      state.active = false
    }
  }

  /** Whether any pending timers remain (keeps the VFX instance alive while waiting on a Delay/Repeat). */
  hasPendingWork(): boolean {
    return this.timers.length > 0
  }

  get pendingTimerCount(): number {
    return this.timers.length
  }

  private scheduleTimer(nodeId: string, delayMs: number, fire: () => void): boolean {
    let count = 0
    for (const t of this.timers) if (t.nodeId === nodeId) count++
    if (count >= MAX_TIMERS_PER_NODE) return false
    this.timers.push({
      id: this.nextTimerId++,
      nodeId,
      remainingMs: Math.max(0, delayMs),
      fire
    })
    return true
  }
}
