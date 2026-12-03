import { useCallback, useEffect, useState } from 'react'
import type { BenchAxes, BenchBest, BenchRun, BenchState } from '@shared/types'
import { engine, on } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useModels } from '../../../store/models'

/** The benchmark runner's live state, its output as it arrives, every stored run and the best of them. */
export function useBench() {
  const [state, setState] = useState<BenchState | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [runs, setRuns] = useState<BenchRun[]>([])
  const [best, setBest] = useState<BenchBest[]>([])
  const loadedId = useModels((s) => s.host.modelId)

  const readRuns = useCallback(() => {
    void engine('bench.list').then(setRuns).catch(failed('Could not read the benchmark runs'))
    void engine('bench.best').then(setBest).catch(failed('Could not work out the best settings'))
  }, [])

  const readState = useCallback(() => {
    void engine('bench.state')
      .then((s) => {
        setState(s)
        setLog(s.log)
      })
      .catch(failed('Could not read the benchmark state'))
  }, [])

  useEffect(() => {
    readRuns()
    const offState = on('bench.state', (s) => {
      setState(s)
      setLog(s.log)
      if (!s.running) readRuns()
    })
    const offLog = on('bench.log', ({ lines }) => setLog((prev) => [...prev, ...lines]))
    return () => {
      offState()
      offLog()
    }
  }, [readRuns])

  // Whether a loaded model blocks a run changes when a model is loaded or unloaded anywhere in Seven.
  useEffect(readState, [readState, loadedId])

  return {
    state,
    log,
    runs,
    best,
    start: (modelId: string, axes: BenchAxes) => void engine('bench.start', { modelId, axes }).catch(failed('Could not start the benchmark')),
    stop: () => void engine('bench.stop').catch(failed('Could not stop the benchmark')),
    remove: (id: string) =>
      engine('bench.remove', { id }).then((left) => {
        setRuns(left)
        readRuns()
      }),
    clear: () =>
      engine('bench.clear').then((left) => {
        setRuns(left)
        setBest([])
      }),
    unload: () => void useModels.getState().unload().catch(failed('Could not unload the model'))
  }
}

export type Bench = ReturnType<typeof useBench>
