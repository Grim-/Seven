import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { graphEvalKey, type GivenMap, type GraphEnv, type GraphRun, type GridArea } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGraphs'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { noteFailure } from '../../../store/problems'
import { useKeyActions } from '../../../store/keybinds'
import { MapGenRunner } from './mapGenWorkerClient'
import { useMapGenPerfSettings } from './mapGenPerfSettings'

/** How long a graph has to stay unchanged before it runs again (a micro-interaction timing). */
const SETTLE_MS = 110

export interface MapGenRunOptions {
  /** Runs at most this many cells a side (a draft); left out, at the graph's own size. */
  maxSide?: number
  /** What a graph that changes a map is given. */
  given?: GraphEnv['given']
  /** A map a graph that changes a map is given, read an area at a time; the graph runs at its size. */
  givenMap?: GivenMap
  /** Works out only this part of the map (the part on screen); left out, all of it. */
  window?: GridArea
  /** Off, it waits for `runNow` and says it is stale. */
  live?: boolean
  /** Nodes whose results the cache keeps past its budget (the Map Output is always kept). */
  keepIds?: readonly string[]
  /** The key that runs it now, while this is on screen. */
  runKey?: { id: string; state: string }
  /** The map it runs for, so its runs show as work on that map. */
  subject?: string
}

export interface MapGenRun {
  /** The latest finished run; null until the first. */
  run: GraphRun | null
  /** The part of the map the latest run worked out; null when it was all of it. */
  ranOver: GridArea | null
  running: boolean
  /** Changed since the last run, while not live (or after a stop). */
  stale: boolean
  cacheBytes: number
  runNow(): void
  /** Stops the run in progress and frees its memory. */
  stop(): void
  clearCache(): void
}

/**
 * Runs a map graph off the main thread whenever it (or what it is given) changes, after it settles, with a bounded
 * cache freed when this unmounts. One runner per caller: the generator's preview, a recipe runner's.
 */
export function useMapGenRun(graph: MapGraph | null, { maxSide, given, givenMap, window: area, live = true, keepIds = [], runKey, subject }: MapGenRunOptions = {}): MapGenRun {
  const perf = useMapGenPerfSettings()
  const runner = useRef(new MapGenRunner())
  const latestGraph = useRef(graph)
  latestGraph.current = graph
  const evalKey = useMemo(
    () => (graph ? graphEvalKey(graph, { width: graph.width, height: graph.height, seed: graph.seed }) : ''),
    [graph]
  )
  const keep = useRef(keepIds)
  keep.current = keepIds
  const shown = useRef(area)
  shown.current = area
  const givenRef = useRef(given)
  givenRef.current = given
  const givenMapRef = useRef(givenMap)
  givenMapRef.current = givenMap
  const budgetRef = useRef(perf.cacheBudgetMb)
  budgetRef.current = perf.cacheBudgetMb
  const subjectRef = useRef(subject)
  subjectRef.current = subject
  const givenKey = given?.key ?? ''
  const givenMapKey = givenMap?.reader.key ?? ''
  const areaKey = area ? `${area.column},${area.row},${area.columns},${area.rows}` : ''
  const [run, setRun] = useState<GraphRun | null>(null)
  const [ranOver, setRanOver] = useState<GridArea | null>(null)
  const [running, setRunning] = useState(false)
  const [stale, setStale] = useState(false)
  const [cacheBytes, setCacheBytes] = useState(0)
  const [asked, setAsked] = useState(0)
  const ran = useRef(0)

  useEffect(() => {
    const r = runner.current
    return () => r.dispose()
  }, [])

  const runNow = useCallback(() => setAsked((n) => n + 1), [])
  useKeyActions(runKey ? [{ id: runKey.id, state: runKey.state, run: runNow }] : [])

  useEffect(() => {
    const active = latestGraph.current
    if (!active || !evalKey) return
    const now = asked !== ran.current
    if (!live && !now) {
      setStale(true)
      return
    }
    ran.current = asked
    let cancelled = false
    const timer = window.setTimeout(
      () => {
        const current = latestGraph.current
        if (!current) return
        const out = outputNodeOf(current)?.id
        const over = shown.current ?? null
        const curGiven = givenRef.current
        const curGivenMap = givenMapRef.current
        const curSubject = subjectRef.current
        setRunning(true)
        setStale(false)
        runner.current
          .run(current, {
            maxSide,
            ...(curGiven ? { given: curGiven } : {}),
            ...(curGivenMap ? { givenMap: curGivenMap } : {}),
            ...(over ? { window: over } : {}),
            budgetMb: budgetRef.current,
            keepIds: [...(out ? [out] : []), ...keep.current],
            ...(curSubject ? { subject: curSubject } : {})
          })
          .then((res) => {
            if (cancelled) return
            // Stopped from elsewhere (its work's Cancel): it waits to be run again.
            if (res.cancelled) {
              setRunning(false)
              setStale(true)
              return
            }
            setRun(res.run)
            setRanOver(over)
            setCacheBytes(res.cacheBytes)
            setRunning(false)
          })
          .catch((err) => {
            if (cancelled) return
            setRunning(false)
            noteFailure('maps', `Could not run ${current.name || 'the map graph'}`)(err)
          })
      },
      now ? 0 : SETTLE_MS
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [evalKey, maxSide, givenKey, givenMapKey, areaKey, live, asked])

  const stop = useCallback(() => {
    runner.current.cancel()
    setRunning(false)
    setStale(true)
    setCacheBytes(0)
  }, [])

  const clearCache = useCallback(() => {
    runner.current.clearCache()
    setCacheBytes(0)
  }, [])

  return { run, ranOver, running, stale, cacheBytes, runNow, stop, clearCache }
}
