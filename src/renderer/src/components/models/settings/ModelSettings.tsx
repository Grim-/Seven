import { useMemo, useState, type ReactNode } from 'react'
import { fileList } from '@shared/modelParams'
import type { ModelConfig, ModelEntry, ModelTraitSet, ParamSection } from '@shared/types'
import { SaveState, SettingCard, SettingsBrowser, type BrowserSection } from '../../ui'
import { useModels } from '../../../store/models'
import { useServerBuild } from '../../server/useServerBuild'
import { useViewPlace } from '../../../lib/viewPlace'
import { isChanged, type ParamContext } from './paramTree'
import type { ModelConfigState } from './useModelConfig'
import type { ModelSpeedInfo } from '../ModelExtras'
import type { useProjector } from '../useProjector'
import { usePacks } from './usePacks'
import { SectionPage } from './SectionPage'
import { ChangedPage, changedParams } from './ChangedPage'
import { SearchPage } from './SearchPage'
import { PacksPage } from './PacksPage'
import { PackRow } from './PackRow'
import { QuickSetupPage } from './QuickSetupPage'
import { LorasPage } from './LorasPage'
import { ProjectorField } from './ProjectorField'

interface SettingsPage extends BrowserSection {
  body: () => ReactNode
}

const LOAD_SECTIONS: { id: ParamSection; label: string }[] = [
  { id: 'context', label: 'Context & KV cache' },
  { id: 'memory', label: 'Memory & GPU offload' },
  { id: 'speed', label: 'Speed, MTP & custom flags' },
  { id: 'vision', label: 'Vision' }
]

const REPLY_SECTIONS: { id: ParamSection; label: string }[] = [
  { id: 'thinking', label: 'Thinking & reasoning' },
  { id: 'sampling', label: 'Sampling' },
  { id: 'repetition', label: 'Repetition & DRY' },
  { id: 'advanced', label: 'Advanced samplers' }
]

export function ModelSettings({
  model,
  allModels,
  state,
  traits,
  projector,
  speed,
  modelInfo,
  onOpenModel
}: {
  model: ModelEntry
  allModels: readonly ModelEntry[]
  state: ModelConfigState
  traits: ModelTraitSet
  projector: ReturnType<typeof useProjector>
  speed?: ModelSpeedInfo
  modelInfo: ReactNode
  onOpenModel: (id: string) => void
}) {
  const params = useModels((s) => s.params)
  const build = useServerBuild()
  const { listing, setOn } = usePacks(model.id)
  const byKey = useMemo(() => new Map(params.map((p) => [p.key, p])), [params])
  const [page, setPage] = useViewPlace('models.settingsPage', 'setup')
  const [query, setQuery] = useState('')
  if (!state.config) return null
  const own = state.config
  const effective = listing?.effective ?? own
  const config: ModelConfig = Object.fromEntries(params.map((p) => [p.key, isChanged(p, own) ? own[p.key] : (effective[p.key] ?? own[p.key])]))
  const ctx: ParamContext = { config, own, packs: listing?.values ?? {}, traits, byKey, build }
  const on = listing?.packs.filter((p) => p.on).map((p) => p.id) ?? []

  const countIn = (sections: { id: ParamSection }[]) => {
    const set = new Set(sections.map((s) => s.id))
    return params.filter((p) => set.has(p.section) && isChanged(p, own)).length
  }
  const activeAddons =
    fileList(config.loras).length +
    fileList(config.controlVectors).length +
    (String(config.draftModel ?? '').trim() ? 1 : 0)

  const pages: SettingsPage[] = [
    {
      id: 'setup',
      label: 'Setup',
      group: 'Model',
      body: () => (
        <QuickSetupPage
          model={model}
          params={params}
          ctx={ctx}
          state={state}
          projector={projector}
          speed={speed}
          modelInfo={modelInfo}
        />
      )
    },
    {
      id: 'changed',
      label: 'Changed',
      group: 'Model',
      count: changedParams(params, ctx).length,
      body: () => <ChangedPage params={params} ctx={ctx} state={state} />
    },
    {
      id: 'load',
      label: 'Load & Speed',
      group: 'Configure',
      count: countIn(LOAD_SECTIONS),
      body: () => (
        <>
          {LOAD_SECTIONS.map((s) => (
            <SectionPage
              key={s.id}
              label={s.label}
              defs={params.filter((p) => p.section === s.id)}
              ctx={ctx}
              state={state}
              lead={
                s.id === 'vision' ? (
                  <ProjectorField
                    projector={projector}
                    enabled={config.visionEnabled !== false}
                    onToggleEnabled={(next) => state.set('visionEnabled', next)}
                  />
                ) : undefined
              }
            />
          ))}
        </>
      )
    },
    {
      id: 'replies',
      label: 'Sampling & Thinking',
      group: 'Configure',
      count: countIn(REPLY_SECTIONS),
      body: () => (
        <>
          {REPLY_SECTIONS.map((s) => (
            <SectionPage
              key={s.id}
              label={s.label}
              defs={params.filter((p) => p.section === s.id)}
              ctx={ctx}
              state={state}
            />
          ))}
        </>
      )
    },
    {
      id: 'loras',
      label: 'LoRAs & Files',
      group: 'Configure',
      count: activeAddons,
      body: () => (
        <LorasPage
          model={model}
          allModels={allModels}
          ctx={ctx}
          state={state}
          onOpenModel={onOpenModel}
        />
      )
    },
    {
      id: 'packs',
      label: 'Packs',
      group: 'Configure',
      count: on.length,
      body: () => listing && <PacksPage listing={listing} setOn={setOn} />
    }
  ]

  const current = pages.find((p) => p.id === page) ?? pages[0]
  const q = query.trim().toLowerCase()
  const packHits = q ? (listing?.packs ?? []).filter((p) => [p.title, p.for, p.why, ...p.sets.map((x) => x.label)].some((w) => w.toLowerCase().includes(q))) : []
  const pick = (id: string) => {
    setQuery('')
    setPage(id)
  }
  return (
    <SettingsBrowser wide sections={pages} current={q ? null : current.id} onPick={pick} query={query} onQuery={setQuery} placeholder="Search settings, flags or packs">
      <div className="flex justify-end">
        <SaveState status={state.status} error={state.error} />
      </div>
      {q ? (
        <>
          {packHits.length > 0 && (
            <SettingCard title="Packs" count={packHits.length}>
              {packHits.map((p) => (
                <PackRow key={p.id} pack={p} on={on} setOn={setOn} />
              ))}
            </SettingCard>
          )}
          <SearchPage params={params} query={query} ctx={ctx} state={state} />
        </>
      ) : (
        current.body()
      )}
    </SettingsBrowser>
  )
}
