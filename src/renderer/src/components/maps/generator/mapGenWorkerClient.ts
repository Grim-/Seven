import { evaluateGraph, graphNeedsHost, MAP_GRAPH_KIND, seedNumber, type GivenMap, type GivenReader, type GraphEnv, type GraphProgress, type GraphRun, type GridArea } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { BoundedGraphCache, KeptGathered } from '@shared/mapGen/boundedCache'
import type { MapGraph } from '@shared/mapGraphs'
import { generatingWork } from '@shared/mapGen/generatingWork'
import type { WorkerRequest, WorkerResponse } from './mapGenWorker'
import { countOn } from '@shared/work'
import { windowWork } from '../../../store/work'

export interface MapGenRunResult {
  run: GraphRun
  cacheBytes: number
  cancelled: boolean
}

export interface MapGenRunOptions {
  maxSide?: number
  /** What a graph that changes a map is given (`graphTakes`). */
  given?: GraphEnv['given']
  /** A map a graph that changes a map is given, too big to give whole: read an area at a time, the graph run at its size. */
  givenMap?: GivenMap
  /** Works out only this part of the map (the part on screen). */
  window?: GridArea
  budgetMb: number
  keepIds: string[]
  /** The map it runs for, so its run shows as work on that map. */
  subject?: string
}

/** True when every node in `graph` can run inside the Web Worker: none needs the window, and none comes from a Module (not loaded there). */
function canRunInWorker(graph: MapGraph): boolean {
  if (typeof Worker === 'undefined' || graphNeedsHost(graph, mapNodeRegistry)) return false
  return graph.nodes.every((n) => {
    const owner = mapNodeRegistry.ownerOf(n.kind)
    return !owner || owner === 'builtin'
  })
}

/**
 * Manages a lazy, cancellable Web Worker (with automatic main-thread fallback for host-dependent
 * nodes like `Image` or `Get Map`) and bounded memory caches. Calling `dispose()` terminates the
 * worker and releases 100% of cached buffers.
 */
export class MapGenRunner {
  private worker: Worker | null = null
  private fallbackCache = new BoundedGraphCache(128)
  private fallbackGathered = new KeptGathered()
  private fallbackAbort: AbortController | null = null
  private nextRunId = 1
  private activeRunId = 0
  private pendingReject: ((err: Error) => void) | null = null
  private pendingResolve: ((res: MapGenRunResult) => void) | null = null
  /** What the run in the worker is given to read, an area at a time, as it asks. */
  private givenFor: { runId: number; reader: GivenReader } | null = null
  /** Hears how far the run in the worker has got. */
  private progress: GraphProgress | null = null

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    const w = new Worker(new URL('./mapGenWorker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data
      if (msg.kind === 'cacheCleared') return
      if (msg.kind === 'readGiven') {
        this.answerRead(w, msg.runId, msg.readId, msg.area)
        return
      }
      if (msg.runId !== this.activeRunId) return
      if (msg.kind === 'progress') {
        this.progress?.(msg.ran, msg.of)
        return
      }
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

  /** Reads an area of the map the worker's run is given and sends it back; a run since stopped is told so. */
  private answerRead(w: Worker, runId: number, readId: number, area: GridArea): void {
    const given = this.givenFor
    if (!given || given.runId !== runId || runId !== this.activeRunId) {
      w.postMessage({ kind: 'given', readId, message: 'The run was stopped' } satisfies WorkerRequest)
      return
    }
    given.reader
      .read(area)
      .then((value) => w.postMessage({ kind: 'given', readId, value } satisfies WorkerRequest))
      .catch((err: unknown) => w.postMessage({ kind: 'given', readId, message: err instanceof Error ? err.message : String(err) } satisfies WorkerRequest))
  }

  private killWorker(): void {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
  }

  /** Immediately stops any in-flight run (terminating the worker or aborting main-thread evaluation to free CPU/RAM instantly). */
  cancel(): void {
    this.activeRunId = ++this.nextRunId
    this.fallbackAbort?.abort()
    this.fallbackAbort = null
    const resolve = this.pendingResolve
    this.pendingResolve = null
    this.pendingReject = null
    this.killWorker()
    resolve?.({ run: { nodes: new Map(), totalMs: 0 }, cacheBytes: 0, cancelled: true })
  }

  /** Clears both worker and fallback caches without terminating an idle worker. */
  clearCache(): void {
    this.fallbackCache.clear()
    this.fallbackGathered.clear()
    if (this.worker) this.worker.postMessage({ kind: 'clearCache' } satisfies WorkerRequest)
  }

  /** Terminates the worker and releases all memory (0 MB retained when studio closes). */
  dispose(): void {
    this.cancel()
    this.fallbackCache.clear()
    this.fallbackGathered.clear()
  }

  /**
   * Runs `graph`, reported as work (on `opts.subject`'s map), in nodes, which can be stopped; a failure is thrown on to
   * the caller, which routes it. Main-thread or full-resolution runs mark `blocking: true` so the studio covers the UI
   * with `LoadingScreen` (immediately for full main-thread runs, or after the normal threshold for slower drafts) and
   * prevents stacking another heavy action (like Save or Apply) while the run is in progress.
   */
  run(graph: MapGraph, opts: MapGenRunOptions): Promise<MapGenRunResult> {
    const mainThread = !canRunInWorker(graph)
    const heavy = mainThread || !opts.maxSide
    return windowWork.run(
      {
        ...generatingWork(graph, opts.subject),
        blocking: heavy,
        immediate: mainThread && !opts.maxSide,
        cancel: () => this.cancel()
      },
      (work) => this.runCounted(graph, opts, countOn(work)),
      true
    )
  }

  private async runCounted(graph: MapGraph, opts: MapGenRunOptions, progress: GraphProgress): Promise<MapGenRunResult> {
    const runId = ++this.nextRunId
    this.progress = progress
    this.activeRunId = runId
    const seed = seedNumber(graph.seed)
    // A graph given a map runs at that map's size.
    const size = opts.givenMap ?? graph
    this.givenFor = opts.givenMap ? { runId, reader: opts.givenMap.reader } : null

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
          width: size.width,
          height: size.height,
          seed,
          ...(opts.maxSide ? { maxSide: opts.maxSide } : {}),
          ...(opts.given ? { given: opts.given } : {}),
          ...(opts.givenMap ? { givenKey: opts.givenMap.reader.key } : {}),
          ...(opts.window ? { window: opts.window } : {}),
          budgetMb: opts.budgetMb,
          keepIds: opts.keepIds
        } satisfies WorkerRequest)
      })
    }

    // Main-thread fallback for ImageNode / GetMapNode / custom runtime extensions.
    // Yield one frame + macrotask before starting so React paints any blocking LoadingScreen first,
    // and yield between nodes with AbortSignal support so Stop interrupts cleanly instead of locking the UI.
    this.fallbackAbort?.abort()
    const abort = new AbortController()
    this.fallbackAbort = abort
    const yieldMacrotask = () => new Promise<void>((r) => setTimeout(r, 0))
    await new Promise<void>((r) => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(r, 0))
      else setTimeout(r, 0)
    })
    if (abort.signal.aborted || runId !== this.activeRunId) {
      return { run: { nodes: new Map(), totalMs: 0 }, cacheBytes: this.fallbackCache.totalBytes, cancelled: true }
    }
    this.fallbackCache.setBudgetMb(opts.budgetMb)
    this.fallbackCache.pruneTo(new Set(graph.nodes.map((n) => n.id)))
    const run = await evaluateGraph(
      graph,
      mapNodeRegistry,
      MAP_GRAPH_KIND,
      {
        width: size.width,
        height: size.height,
        seed,
        ...(opts.maxSide ? { maxSide: opts.maxSide } : {}),
        ...(opts.given ? { given: opts.given } : {}),
        ...(opts.givenMap ? { givenReader: opts.givenMap.reader } : {}),
        ...(opts.window ? { window: opts.window } : {})
      },
      this.fallbackCache,
      this.fallbackGathered,
      undefined,
      progress,
      { signal: abort.signal, yieldStep: yieldMacrotask }
    )
    if (this.fallbackAbort === abort) this.fallbackAbort = null
    this.fallbackCache.enforceBudget(new Set(opts.keepIds))
    this.fallbackGathered.settle()
    if (abort.signal.aborted || runId !== this.activeRunId) {
      return { run: { nodes: new Map(), totalMs: 0 }, cacheBytes: this.fallbackCache.totalBytes, cancelled: true }
    }
    return { run, cacheBytes: this.fallbackCache.totalBytes, cancelled: false }
  }
}
