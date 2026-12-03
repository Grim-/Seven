import type { ReactNode } from 'react'
import { EXTRA_ARGS_KEY } from '@shared/modelArgs'
import type { ModelEntry, ParamDef } from '@shared/types'
import { Fold, SettingCard } from '../../ui'
import { ModelSpeedFacts, type ModelSpeedInfo } from '../ModelExtras'
import type { useProjector } from '../useProjector'
import { ArgsBox } from './ArgsBox'
import { ParamRow } from './ParamRow'
import { ProjectorField } from './ProjectorField'
import type { ParamContext } from './paramTree'
import type { ModelConfigState } from './useModelConfig'

const ESSENTIAL_KEYS = [
  'contextSize',
  'flashAttention',
  'kvCacheKeyType',
  'kvCacheValueType',
  'loadMode',
  'gpuLayers',
  'fit',
  'kvOffload',
  'cpuMoeLayers',
  'cpuMoeAll',
  'mtp',
  'ngram',
  'thinking'
] as const

export function QuickSetupPage({
  model,
  params,
  ctx,
  state,
  projector,
  speed,
  modelInfo
}: {
  model: ModelEntry
  params: ParamDef[]
  ctx: ParamContext
  state: ModelConfigState
  projector: ReturnType<typeof useProjector>
  speed?: ModelSpeedInfo
  modelInfo: ReactNode
}) {
  const byKey = ctx.byKey
  const renderParam = (key: string, customHint?: string) => {
    const def = byKey.get(key)
    if (!def) return null
    if (def.needs && ctx.traits[def.needs.trait] === false) return null
    return <ParamRow key={key} def={def} ctx={ctx} hint={customHint} onChange={state.set} onReset={state.reset} />
  }

  const mtpHint = model.info?.mtpLayers
    ? `Detected ${model.info.mtpLayers} MTP head layer${model.info.mtpLayers === 1 ? '' : 's'} in this GGUF. Auto enables --spec-type draft-mtp automatically; On forces it; Off disables it.`
    : 'No MTP header metadata detected in this GGUF — choose On to force --spec-type draft-mtp anyway, or attach a separate MTP file in LoRAs & Files.'

  const extraDef = byKey.get(EXTRA_ARGS_KEY)
  const visionEnabled = ctx.config.visionEnabled !== false

  return (
    <>
      <ModelSpeedFacts speed={speed} />

      <SettingCard title="Quick setup">
        {ESSENTIAL_KEYS.map((key) => {
          if (key === 'mtp') return renderParam(key, mtpHint)
          return renderParam(key)
        })}
        <ProjectorField
          projector={projector}
          enabled={visionEnabled}
          onToggleEnabled={(on) => state.set('visionEnabled', on)}
        />
      </SettingCard>

      <SettingCard title="Custom & command-line flags">
        {extraDef && <ParamRow def={extraDef} ctx={ctx} onChange={state.set} onReset={state.reset} />}
        {state.config && <ArgsBox config={state.config} params={params} onChange={state.replace} />}
      </SettingCard>

      <Fold label="Model file info & chat template">
        <div className="flex flex-col gap-3 p-3">{modelInfo}</div>
      </Fold>
    </>
  )
}
