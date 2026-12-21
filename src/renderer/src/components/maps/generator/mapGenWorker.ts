/// <reference lib="webworker" />
import '@shared/mapGen'
import { evaluateGraph, MAP_GRAPH_KIND, type GraphNodeRun } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { BoundedGraphCache } from '@shared/mapGen/boundedCache'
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
      budgetMb: number
      keepIds: string[]
    }
  | { kind: 'clearCache' }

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

const cache = new BoundedGraphCache(128)

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  if (msg.kind === 'clearCache') {
    cache.clear()
    self.postMessage({ kind: 'cacheCleared' } satisfies WorkerResponse)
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
        ...(msg.maxSide ? { maxSide: msg.maxSide } : {})
      },
      cache
    )
    cache.enforceBudget(new Set(msg.keepIds))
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
