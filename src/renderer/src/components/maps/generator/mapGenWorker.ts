/// <reference lib="webworker" />
import '@shared/mapGen'
import { evaluateGraph, MAP_GRAPH_KIND, type GivenReader, type GraphEnv, type GraphNodeRun, type GraphValue, type GridArea } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { BoundedGraphCache, KeptGathered } from '@shared/mapGen/boundedCache'
import type { MapGraph } from '@shared/mapGraphs'

export type WorkerRequest =
  | {
      kind: 'run'
      runId: number
      graph: MapGraph
      width: number
      height: number
      seed: number
      maxSide?: number
      given?: GraphEnv['given']
      /** A map given too big to send whole: its name for the cache; the window reads it an area at a time (`readGiven`). */
      givenKey?: string
      /** Works out only this part of the map (the part on screen). */
      window?: GridArea
      budgetMb: number
      keepIds: string[]
    }
  | { kind: 'clearCache' }
  /** What the window read of the given map for `readGiven` `readId`, or why it could not. */
  | { kind: 'given'; readId: number; value?: GraphValue; message?: string }

export type WorkerResponse =
  | {
      kind: 'done'
      runId: number
      totalMs: number
      cacheBytes: number
      nodes: [string, GraphNodeRun][]
    }
  | { kind: 'error'; runId: number; message: string }
  | { kind: 'cacheCleared' }
  /** Asks the window for an area of the map run `runId` is given. */
  | { kind: 'readGiven'; runId: number; readId: number; area: GridArea }
  /** How many of run `runId`'s nodes have run, of how many. */
  | { kind: 'progress'; runId: number; ran: number; of: number }

const cache = new BoundedGraphCache(128)
/** What nodes with passes gathered from all of the map: kept across windows of one map, cleared with the cache. */
const gathered = new KeptGathered()
/** Reads of a given map asked of the window and not answered yet, by read id. */
const reads = new Map<number, { resolve: (value: GraphValue) => void; reject: (err: Error) => void }>()
let nextRead = 0

/** Reads the map run `runId` is given from the window, an area at a time. */
const givenReader = (runId: number, key: string): GivenReader => ({
  key,
  read: (area) =>
    new Promise<GraphValue>((resolve, reject) => {
      const readId = ++nextRead
      reads.set(readId, { resolve, reject })
      self.postMessage({ kind: 'readGiven', runId, readId, area } satisfies WorkerResponse)
    })
})

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  if (msg.kind === 'clearCache') {
    cache.clear()
    gathered.clear()
    self.postMessage({ kind: 'cacheCleared' } satisfies WorkerResponse)
    return
  }
  if (msg.kind === 'given') {
    const read = reads.get(msg.readId)
    reads.delete(msg.readId)
    if (msg.value) read?.resolve(msg.value)
    else read?.reject(new Error(msg.message ?? 'The given map could not be read'))
    return
  }

  try {
    cache.setBudgetMb(msg.budgetMb)
    cache.pruneTo(new Set(msg.graph.nodes.map((n) => n.id)))
    const run = await evaluateGraph(
      msg.graph,
      mapNodeRegistry,
      MAP_GRAPH_KIND,
      {
        width: msg.width,
        height: msg.height,
        seed: msg.seed,
        ...(msg.maxSide ? { maxSide: msg.maxSide } : {}),
        ...(msg.given ? { given: msg.given } : {}),
        ...(msg.givenKey ? { givenReader: givenReader(msg.runId, msg.givenKey) } : {}),
        ...(msg.window ? { window: msg.window } : {})
      },
      cache,
      gathered,
      undefined,
      (ran, of) => self.postMessage({ kind: 'progress', runId: msg.runId, ran, of } satisfies WorkerResponse)
    )
    cache.enforceBudget(new Set(msg.keepIds))
    gathered.settle()
    self.postMessage({
      kind: 'done',
      runId: msg.runId,
      totalMs: run.totalMs,
      cacheBytes: cache.totalBytes,
      nodes: [...run.nodes.entries()]
    } satisfies WorkerResponse)
  } catch (err) {
    self.postMessage({
      kind: 'error',
      runId: msg.runId,
      message: err instanceof Error ? err.message : String(err)
    } satisfies WorkerResponse)
  }
}
