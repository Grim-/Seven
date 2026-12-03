import { useEffect, useState } from 'react'
import type { ModelConfig } from '@shared/types'
import type { BenchAxisKey } from '@shared/bench'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useViewPlace } from '../../../lib/viewPlace'
import { asRun, axesOf, withAxes, type BenchContext, type Picked } from './picked'

interface Draft {
  modelId: string
  picked: Picked
  repetitions: number | null
}

/**
 * The run being set up for one model, remembered across visits. It starts from the model's own saved
 * settings, and switching model starts again from that model's.
 */
export function useBenchDraft(ctx: BenchContext) {
  const [draft, setDraft] = useViewPlace<Draft | null>('hardware.benchDraft', null)
  const [config, setConfig] = useState<ModelConfig | null>(null)
  const modelId = ctx.model.id

  useEffect(() => {
    setConfig(null)
    void engine('models.config.get', { id: modelId }).then(setConfig).catch(failed("Could not read that model's settings"))
  }, [modelId])

  const own = draft?.modelId === modelId ? draft : null
  useEffect(() => {
    if (!own && config) setDraft({ modelId, picked: asRun(config, ctx), repetitions: null })
  }, [own, config, modelId])

  const picked = own?.picked ?? {}
  const repetitions = own?.repetitions ?? null
  const put = (next: Partial<Draft>) => setDraft({ modelId, picked, repetitions, ...next })

  return {
    ready: Boolean(own),
    picked,
    repetitions,
    axes: axesOf(picked, repetitions),
    setAxis: (key: BenchAxisKey, values: string[]) => put({ picked: { ...picked, [key]: values } }),
    setPicked: (next: Picked) => put({ picked: next }),
    apply: (next: Picked) => put({ picked: withAxes(picked, next) }),
    setRepetitions: (n: number | null) => put({ repetitions: n }),
    reset: () => put({ picked: asRun(config, ctx) })
  }
}

export type BenchDraft = ReturnType<typeof useBenchDraft>
