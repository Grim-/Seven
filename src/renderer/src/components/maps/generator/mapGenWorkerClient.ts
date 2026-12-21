import { evaluateGraph, MAP_GRAPH_KIND, seedNumber, type GraphRun } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { BoundedGraphCache } from '@shared/mapGen/boundedCache'
import { SUBGRAPH_KIND, SUBGRAPH_PARAM, type MapGraph } from '@shared/mapGraphs'
import type { WorkerRequest, WorkerResponse } from './mapGenWorker'

export interface MapGenRunResult {
  run: GraphRun
  cacheBytes: number
  cancelled: boolean
}

export interface MapGenRunOptions {
  maxSide?: number
  budgetMb: number
  keepIds: string[]
}

const MAIN_THREAD_ONLY_KINDS = new Set(['image_field', 'get_map'])

/** True when every node in `graph` can run purely inside the Web Worker without host IPC/DOM. */
function canRunInWorker(graph: MapGraph): boolean {
  if (typeof Worker === 'undefined') return false
  for (const n of graph.nodes) {
    if (MAIN_THREAD_ONLY_KINDS.has(n.kind)) return false
    const owner = mapNodeRegistry.ownerOf(n.kind)
    if (owner && owner !== 'builtin') return false
    if (n.kind === SUBGRAPH_KIND) {
      const subId = String(n.params[SUBGRAPH_PARAM] ?? '')
      if (subId && !subId.startsWith('builtin:')) return false
    }
  }
  return true
}

/**
 * Manages a lazy, cancellable Web Worker (with automatic main-thread fallback for host-dependent
 * nodes like `Image` or `Get Map`) and bounded memory caches. Calling `dispose()` terminates the
 * worker and releases 100% of cached buffers.
 */
export class MapGenRunner {
  private worker: Worker | null = null
  private fallbackCache = new BoundedGraphCache(128)
  private nextRunId = 1
  private activeRunId = 0
  private pendingReject: ((err: Error) => void) | null = null
  private pendingResolve: ((res: MapGenRunResult) => void) | null = null

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    const w = new Worker(new URL('./mapGenWorker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data
      if (msg.kind === 'cacheCleared') return
      if (msg.runId !== this.activeRunId) return
      const resolve = this.pendingResolve
      const reject = this.pendingReject
      this.pendingResolve = null
      this.pendingReject = null
      if (msg.kind === 'error') {
        reject?.(new Error(msg.message))
        return
      }
      resolve?.({
        run: { nodes: new Map(msg.nodes), totalMs: msg.totalMs },
        cacheBytes: msg.cacheBytes,
        cancelled: false
      })
    }
    w.onerror = (event) => {
      const reject = this.pendingReject
      this.pendingResolve = null
      this.pendingReject = null
      this.killWorker()
      reject?.(new Error(event.message || 'Map generator worker crashed'))
    }
    this.worker = w
    return w
  }

  private killWorker(): void {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
  }

  /** Immediately stops any in-flight run (terminating the worker to free CPU/RAM instantly). */
  cancel(): void {
    this.activeRunId = ++this.nextRunId
    const resolve = this.pendingResolve
    this.pendingResolve = null
    this.pendingReject = null
    this.killWorker()
    resolve?.({ run: { nodes: new Map(), totalMs: 0 }, cacheBytes: 0, cancelled: true })
  }

  /** Clears both worker and fallback caches without terminating an idle worker. */
  clearCache(): void {
    this.fallbackCache.clear()
    if (this.worker) this.worker.postMessage({ kind: 'clearCache' } satisfies WorkerRequest)
  }

  /** Terminates the worker and releases all memory (0 MB retained when studio closes). */
  dispose(): void {
    this.cancel()
    this.fallbackCache.clear()
  }

  async run(graph: MapGraph, opts: MapGenRunOptions): Promise<MapGenRunResult> {
    const runId = ++this.nextRunId
    this.activeRunId = runId
    const seed = seedNumber(graph.seed)

    if (canRunInWorker(graph)) {
      // Cancel any prior in-flight worker promise cleanly
      if (this.pendingResolve) {
        const prevResolve = this.pendingResolve
        this.pendingResolve = null
        this.pendingReject = null
        prevResolve({ run: { nodes: new Map(), totalMs: 0 }, cacheBytes: 0, cancelled: true })
      }
      const w = this.ensureWorker()
      return new Promise<MapGenRunResult>((resolve, reject) => {
        this.pendingResolve = resolve
        this.pendingReject = reject
        w.postMessage({
          kind: 'run',
          runId,
          graph,
          width: graph.width,
          height: graph.height,
          seed,
          ...(opts.maxSide ? { maxSide: opts.maxSide } : {}),
          budgetMb: opts.budgetMb,
          keepIds: opts.keepIds
        } satisfies WorkerRequest)
      })
    }

    // Main-thread fallback for ImageNode / GetMapNode / custom runtime extensions
    this.fallbackCache.setBudgetMb(opts.budgetMb)
    this.fallbackCache.pruneTo(new Set(graph.nodes.map((n) => n.id)))
    const run = await evaluateGraph(
      graph,
      mapNodeRegistry,
      MAP_GRAPH_KIND,
      {
        width: graph.width,
        height: graph.height,
        seed,
        ...(opts.maxSide ? { maxSide: opts.maxSide } : {})
      },
      this.fallbackCache
    )
    this.fallbackCache.enforceBudget(new Set(opts.keepIds))
    if (runId !== this.activeRunId) {
      return { run: { nodes: new Map(), totalMs: 0 }, cacheBytes: this.fallbackCache.totalBytes, cancelled: true }
    }
    return { run, cacheBytes: this.fallbackCache.totalBytes, cancelled: false }
  }
}
