import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Clock,
  Cloud,
  Copy,
  Download,
  FilePlus,
  FolderOpen,
  Folders,
  Gauge,
  Image as ImageIcon,
  Layers,
  LayoutList,
  MessageSquare,
  Power,
  Search,
  Server,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2
} from 'lucide-react'
import type { BenchBest, ModelEntry, ModelKind, ModelStats } from '@shared/types'
import { MODEL_KINDS, type HubModel } from '@shared/types'
import { isImageModel, presetForSpec, remoteHostLabel } from '@shared/remoteModels'
import { modelTraitSet } from '@shared/modelParams'
import { useProjector } from '../components/models/useProjector'
import { DownloadsCard } from '../components/models/DownloadsCard'
import { HubSearch } from '../components/models/HubSearch'
import { HubRepo } from '../components/models/HubRepo'
import { MTP_NOTE, modelTraits } from '../components/models/ModelTraits'
import { entryFamily, modelFilters, parseParamBillions } from '../components/models/modelFilters'
import {
  CompatibleLorasFold,
  LoadedModelsBanner,
  LoraTriggerEditor,
  ModelSpeedFacts,
  buildSpeedMap,
  formatTokRate,
  isImageLora,
  isTextAdapter,
  type ModelSpeedInfo
} from '../components/models/ModelExtras'
import { applyFilters, useFilterValues } from '../lib/propertyFilters'
import { useViewPlace } from '../lib/viewPlace'
import {
  BackBar,
  BrowsePick,
  Button,
  Fact,
  FactGrid,
  FilterBar,
  KindShell,
  SegmentBar,
  SettingCard,
  ShellTabs,
  StatusBadge,
  TraitChips,
  ViewHeader,
  openMenu,
  type ShellGroup,
  type ShellItem,
  type ShellSort,
  type ShellTrait
} from '../components/ui'
import { isRunnable, modelBytes, useModels } from '../store/models'
import { useImageHost } from '../store/image'
import { engine, main } from '../lib/ipc'
import { errorText, formatBytes } from '../lib/format'
import { cn } from '../lib/cn'
import { toast } from '../store/toasts'
import { ModelFolders } from './ModelFolders'
import { ModelSettings } from '../components/models/settings/ModelSettings'
import { ImageModelConfigPanel } from '../components/models/ImageModelConfigPanel'
import { AddRemoteModal, RemoteModelDetail } from '../components/models/RemoteModels'
import { TemplateField } from '../components/models/settings/TemplateField'
import { useModelConfig } from '../components/models/settings/useModelConfig'
import { generateImage } from '../components/pictures/GenerateImageModal'
import { useInstallHelper } from '../components/install/useInstallHelper'
import { openHelperInstaller, openServerView } from '../lib/openServer'
import { failed, copyText } from '../lib/notify'
import { noteFailure } from '../store/problems'

type Tab = 'chat' | 'image' | 'favourites' | 'remote' | 'loras' | 'embedding' | 'all' | ModelKind

function dirOf(file: string): string {
  return file.replace(/[\\/][^\\/]*$/, '')
}

function isAdapterEntry(m: ModelEntry): boolean {
  return !m.remote && (m.info?.kind === 'lora' || m.info?.kind === 'control_vector')
}

function useActions() {
  const { host, load, unload, remove, setFavourite } = useModels()
  const { host: imageHost, load: loadImage, unload: unloadImage } = useImageHost()
  const toggle = async (m: ModelEntry) => {
    try {
      if (m.info?.kind === 'image') {
        if (imageHost.modelId === m.id && (imageHost.status === 'ready' || imageHost.status === 'generating')) await unloadImage()
        else await loadImage(m.id)
        return
      }
      if (host.modelId === m.id && host.status === 'ready') await unload()
      else await load(m.id)
    } catch (err) {
      toast.error('Model load failed', errorText(err))
    }
  }
  const useForSearch = (m: ModelEntry) =>
    void engine('mind.prefs.set', { embeddingModelId: m.id })
      .then(() => toast.success('Memory search model set', m.name))
      .catch(failed('Could not set it'))
  const showFolder = (m: ModelEntry) => void main('folder.open', { path: dirOf(m.path) }).catch(failed('Could not open folder'))
  const copyPath = (m: ModelEntry) => void copyText(m.path)
  const drop = (m: ModelEntry) => void remove(m.id).catch(failed('Remove failed'))
  const star = (m: ModelEntry) => void setFavourite(m.id, !m.favourite)
  return { toggle, useForSearch, showFolder, copyPath, drop, star }
}

const MANUAL_KINDS: ModelKind[] = ['image', 'chat', 'embedding', 'lora', 'control_vector', 'vae', 'text_encoder', 'projector']

function ModelKindPicker({ model, className = 'w-56' }: { model: ModelEntry; className?: string }) {
  const current = model.info?.kind ?? null
  const setKind = (nextKind: ModelKind | null) =>
    void engine('models.kind', { id: model.id, kind: nextKind })
      .then((next) => {
        useModels.setState({ list: next })
        toast.success(
          nextKind ? `Marked as ${MODEL_KINDS[nextKind].label}` : 'Reset to auto-detected type',
          model.name
        )
      })
      .catch(failed('Could not change the model type'))

  const kinds = current && !MANUAL_KINDS.includes(current) ? [...MANUAL_KINDS, current] : MANUAL_KINDS
  return (
    <BrowsePick
      value={current}
      clearable={Boolean(model.kindChosen)}
      placeholder="Set model type…"
      options={kinds.map((k) => ({
        value: k,
        label: MODEL_KINDS[k].label,
        group: MODEL_KINDS[k].runnable ? 'Runnable models' : 'Adapters & companions',
        ...(MODEL_KINDS[k].note ? { note: MODEL_KINDS[k].note } : {})
      }))}
      onChange={(v) => setKind(v as ModelKind | null)}
      className={className}
    />
  )
}

function ModelFacts({ model }: { model: ModelEntry }) {
  const info = model.info
  return (
    <SettingCard title="Model">
      <div className="p-3.5">
        <FactGrid>
          <Fact label="Type">
            <ModelKindPicker model={model} className="w-60" />
          </Fact>
          <Fact label="Architecture">{info?.architecture ?? '—'}</Fact>
          <Fact label="Parameters">{info?.sizeLabel ?? '—'}</Fact>
          <Fact label="Quant">{model.quant ?? '—'}</Fact>
          <Fact label="File size">{formatBytes(model.sizeBytes)}</Fact>
          <Fact label="Trained context">{info?.contextLength ? info.contextLength.toLocaleString() : '—'}</Fact>
          <Fact label="Layers">{info?.layers ?? '—'}</Fact>
          <Fact label="Embedding size">{info?.embeddingLength ?? '—'}</Fact>
          <Fact label="Chat template">{info ? (info.chatTemplate ? 'Yes' : 'No') : '—'}</Fact>
          {info?.experts && <Fact label="Experts">{`${info.experts.count}${info.experts.used ? `, ${info.experts.used} used per token` : ''}`}</Fact>}
          {info?.mtpLayers && <Fact label="MTP layers" wide>{`${info.mtpLayers}. ${MTP_NOTE}`}</Fact>}
          {info && MODEL_KINDS[info.kind].runnable && (
            <Fact label="Importance matrix">{info.imatrix ? ['Used when quantized', info.imatrix.dataset, info.imatrix.chunks ? `${info.imatrix.chunks} chunks` : null].filter(Boolean).join(' · ') : 'Not used'}</Fact>
          )}
          {info?.author && <Fact label="Author">{info.author}</Fact>}
          {info?.license && <Fact label="License">{info.license}</Fact>}
          <Fact label="Last used">{model.lastUsedAt ? new Date(model.lastUsedAt).toLocaleString() : 'Never'}</Fact>
          {info?.name && info.name !== model.name && <Fact label="Name inside the file" wide>{info.name}</Fact>}
          <Fact label="Path" wide>
            {model.path}
          </Fact>
        </FactGrid>
      </div>
    </SettingCard>
  )
}

function ModelInfoBlock({ model }: { model: ModelEntry }) {
  return (
    <>
      <ModelFacts model={model} />
      <SettingCard title="Chat format">
        <TemplateField model={model} />
      </SettingCard>
    </>
  )
}

function ReloadBar({ model }: { model: ModelEntry }) {
  const host = useModels((s) => s.host)
  const { unload, load } = useModels()
  if (!host.restartNeeded || host.modelId !== model.id) return null
  const reload = async () => {
    try {
      await unload()
      await load(model.id)
    } catch (err) {
      toast.error('Reload failed', errorText(err))
    }
  }
  return (
    <div className="flex items-center gap-3 border border-line border-l-2 border-l-accent bg-accent/5 px-3 py-2 text-[12.5px] text-ink">
      <span className="flex-1">Settings changed since this model was loaded. Reload it to apply them.</span>
      <Button size="sm" variant="badge" onClick={() => void reload()}>
        Reload
      </Button>
    </div>
  )
}

function ModelDetail({
  model,
  allModels,
  speed,
  onOpenModel
}: {
  model: ModelEntry
  allModels: readonly ModelEntry[]
  speed?: ModelSpeedInfo
  onOpenModel: (id: string) => void
}) {
  const host = useModels((s) => s.host)
  const imageHost = useImageHost((s) => s.host)
  const defaultImageModelId = useImageHost((s) => s.defaultModelId)
  const setDefaultImageModel = useImageHost((s) => s.setDefaultModel)
  const refreshDefaultImage = useImageHost((s) => s.refreshDefaultModel)
  const actions = useActions()
  const [searchModel, setSearchModel] = useState<string | null>(null)
  useEffect(() => {
    void engine('mind.prefs.get')
      .then((p) => setSearchModel(p.embeddingModelId))
      .catch(noteFailure('mind', 'Could not read the memory settings'))
    void refreshDefaultImage().catch(noteFailure('models', 'Could not read default image model'))
  }, [model.id, refreshDefaultImage])
  const info = model.info
  const projector = useProjector(model.id)
  const config = useModelConfig(model.id)
  const isImage = info?.kind === 'image'
  const isLoaded = isImage
    ? imageHost.modelId === model.id && (imageHost.status === 'ready' || imageHost.status === 'generating')
    : host.modelId === model.id && host.status === 'ready'
  const isLoading = isImage ? imageHost.modelId === model.id && imageHost.status === 'loading' : host.modelId === model.id && host.status === 'loading'
  const embedding = info?.kind === 'embedding'
  const chats = info ? MODEL_KINDS[info.kind].chats : true
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 border-b border-line/50 pb-2.5">
        <h2 className="mr-2 min-w-0 break-all font-mono text-[15px] font-bold leading-snug text-ink">{model.name}</h2>
        <button
          title={model.favourite ? 'Remove from favourites' : 'Favourite: keep at the top of model lists'}
          onClick={() => actions.star(model)}
          className={model.favourite ? 'text-accent' : 'text-faint hover:text-accent'}
        >
          <Star className="h-4 w-4" fill={model.favourite ? 'currentColor' : 'none'} />
        </button>
        <ModelKindPicker model={model} className="w-40" />
        <TraitChips traits={modelTraits(info, modelBytes(model))} />
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {isLoaded && <StatusBadge tone="ok">{imageHost.status === 'generating' && isImage ? 'Generating' : 'Loaded'}</StatusBadge>}
          {isLoading && (
            <>
              <StatusBadge tone="busy">Loading</StatusBadge>
              <SegmentBar value={null} className="w-32" />
            </>
          )}
          {isImage && (
            <>
              <Button
                size="sm"
                variant={defaultImageModelId === model.id ? 'badge' : 'ghost'}
                icon={<Star className={defaultImageModelId === model.id ? 'text-accent' : undefined} />}
                onClick={() =>
                  void setDefaultImageModel(defaultImageModelId === model.id ? null : model.id)
                    .then(() =>
                      toast.success(
                        defaultImageModelId === model.id ? 'Default image model cleared' : 'Default image model set',
                        model.name
                      )
                    )
                    .catch(failed('Could not set default image model'))
                }
              >
                {defaultImageModelId === model.id ? 'Default for images' : 'Set as default'}
              </Button>
              <Button size="sm" variant="primary" icon={<Sparkles />} onClick={() => void generateImage({ modelId: model.id })}>
                Generate image…
              </Button>
            </>
          )}
          {embedding ? (
            <Button size="sm" variant={searchModel === model.id ? 'secondary' : 'primary'} icon={<Search />} disabled={searchModel === model.id} onClick={() => (actions.useForSearch(model), setSearchModel(model.id))}>
              {searchModel === model.id ? 'Used for memory search' : 'Use for memory search'}
            </Button>
          ) : isRunnable(model) ? (
            <Button size="sm" variant={isLoaded ? 'secondary' : isImage ? 'ghost' : 'primary'} icon={<Power />} disabled={isImage ? imageHost.status === 'loading' || imageHost.status === 'generating' : host.status === 'loading'} onClick={() => void actions.toggle(model)}>
              {isLoaded ? 'Unload' : 'Load'}
            </Button>
          ) : (
            info && <span className="text-[12.5px] text-dim">{MODEL_KINDS[info.kind].note}</span>
          )}
          <Button size="sm" variant="ghost" icon={<FolderOpen />} onClick={() => actions.showFolder(model)}>
            Show folder
          </Button>
          {model.folder === null && (
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => actions.drop(model)}>
              Remove
            </Button>
          )}
        </span>
      </div>
      {!isImage && <ReloadBar model={model} />}
      {chats ? (
        <ModelSettings
          model={model}
          allModels={allModels}
          state={config}
          traits={modelTraitSet(info, projector.state ? projector.state.choice !== null : null)}
          projector={projector}
          speed={speed}
          modelInfo={<ModelInfoBlock model={model} />}
          onOpenModel={onOpenModel}
        />
      ) : (
        <div className="flex min-h-0 max-w-4xl flex-col gap-3 overflow-y-auto pr-1">
          <ModelSpeedFacts speed={speed} />
          <ModelFacts model={model} />
          {isImage && <ImageModelConfigPanel model={model} />}
          {isImage && <CompatibleLorasFold model={model} allModels={allModels} onOpenModel={onOpenModel} />}
          {embedding && <div className="text-[12.5px] text-dim">Embedding models aren&apos;t chatted with. Seven loads this one on the CPU when agents search their memory.</div>}
          {info?.kind === 'lora' && (
            <>
              <div className="border border-line/50 tone-panel-40 px-3.5 py-2.5 text-[12.5px] text-dim">
                {isImageLora(model) ? (
                  <>
                    <strong className="text-tint-amber">Image LoRA (diffusion)</strong> — attaches to compatible diffusion image models in <strong className="text-ink">Image Studio</strong> with a weight slider. Does not apply to chat LLMs.
                  </>
                ) : (
                  <>
                    <strong className="text-tint-cyan">Text LoRA (GGUF)</strong> — applies only to matching <span className="font-ui text-ink">llama-server</span> chat models, not diffusion image models.
                  </>
                )}
              </div>
              {isImageLora(model) && <LoraTriggerEditor model={model} />}
            </>
          )}
          {info?.kind === 'control_vector' && (
            <div className="border border-line/50 tone-panel-40 px-3.5 py-2.5 text-[12.5px] text-dim">
              <strong className="text-tint-cyan">Control vector</strong> — steers a matching local chat model&apos;s behavior in <span className="font-ui text-ink">llama-server</span> via command-line arguments.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function sizeSpanNote(entries: readonly ModelEntry[]): string {
  const sizes = entries.map((m) => parseParamBillions(m.info?.sizeLabel)).filter((n): n is number => n !== null)
  const countLabel = `${entries.length} model${entries.length === 1 ? '' : 's'}`
  if (!sizes.length) return countLabel
  const min = Math.min(...sizes)
  const max = Math.max(...sizes)
  const fmt = (b: number) => (b >= 1 ? `${Math.round(b * 10) / 10}B` : `${Math.round(b * 1000)}M`)
  return min === max ? `${countLabel} · ${fmt(max)}` : `${countLabel} · ${fmt(min)}–${fmt(max)}`
}

export function ModelsView() {
  const { list, host, add, unload, focus, setFocus } = useModels()
  const imageHost = useImageHost((s) => s.host)
  const unloadImage = useImageHost((s) => s.unload)
  const { state: sdInstall } = useInstallHelper('sd-server')
  const sdReady = Boolean(sdInstall?.active || String(sdInstall?.settings?.customExecutable ?? '').trim())
  const actions = useActions()
  const [tab, setTab] = useViewPlace<Tab>('models.tab', 'chat')
  const [grouped, setGrouped] = useViewPlace<boolean>('models.grouped', true)
  const [selected, setSelected] = useViewPlace<string | null>('models.selected', null)
  const [folders, setFolders] = useState(false)
  const [addingRemote, setAddingRemote] = useState(false)
  const [hub, setHub] = useViewPlace<'search' | { repo: string; model: HubModel | null } | null>('models.hub', null)
  const [filterValues, setFilter] = useFilterValues('models')
  const [benchBests, setBenchBests] = useState<BenchBest[]>([])
  const [chatStats, setChatStats] = useState<ModelStats[]>([])

  useEffect(() => {
    void engine('models.fillInfo').catch(noteFailure('models', 'Could not fill in the model details'))
  }, [list.length])

  useEffect(() => {
    void Promise.all([
      engine('bench.best').catch(noteFailure('bench', 'Could not load benchmark speeds', () => [] as BenchBest[])),
      engine('stats.summary').catch(noteFailure('stats', 'Could not load chat speeds', () => ({ models: [] as ModelStats[] })))
    ]).then(([bests, summary]) => {
      setBenchBests(bests)
      setChatStats(summary.models)
    })
  }, [])

  const speeds = useMemo(() => buildSpeedMap(benchBests, chatStats), [benchBests, chatStats])

  const open = (id: string) => {
    setHub(null)
    setSelected(id)
  }

  useEffect(() => {
    if (!focus) return
    setFolders(false)
    setHub(null)
    setSelected(focus)
    setFocus(null)
  }, [focus, setFocus])

  const counts = useMemo(() => {
    let chat = 0
    let image = 0
    let favourites = 0
    let remote = 0
    let loras = 0
    let embedding = 0
    let runnable = 0
    for (const m of list) {
      if (m.favourite) favourites++
      if (isAdapterEntry(m)) {
        loras++
        continue
      }
      runnable++
      if (m.remote) {
        remote++
        if (isImageModel(m)) image++
        else chat++
      } else if (m.info?.kind === 'image') {
        image++
      } else if (m.info?.kind === 'embedding') {
        embedding++
      } else {
        chat++
      }
    }
    return { chat, image, favourites, remote, loras, embedding, all: runnable }
  }, [list])

  const normalizedTab: Tab = tab === 'lora' || tab === 'control_vector' ? 'loras' : tab

  const inTab = useMemo(
    () =>
      list.filter((m) => {
        if (normalizedTab === 'loras') return isAdapterEntry(m)
        if (normalizedTab === 'favourites') return m.favourite
        if (normalizedTab === 'remote') return Boolean(m.remote)
        if (normalizedTab === 'image') return isImageModel(m)
        if (normalizedTab === 'embedding') return !m.remote && m.info?.kind === 'embedding'
        if (normalizedTab === 'chat') {
          if (isAdapterEntry(m) || isImageModel(m)) return false
          if (m.remote) return true
          return m.info?.kind !== 'embedding'
        }
        // 'all' = runnable models only (keeps LoRAs/adapters separated in their own LoRAs tab)
        if (normalizedTab === 'all') return !isAdapterEntry(m)
        return m.info?.kind === normalizedTab
      }),
    [list, normalizedTab]
  )

  const filters = useMemo(() => modelFilters(inTab, modelBytes, filterValues), [inTab, filterValues])
  const filtered = useMemo(() => applyFilters(inTab, filters, filterValues), [inTab, filters, filterValues])

  const byId = useMemo(() => new Map(list.map((m) => [m.id, m])), [list])
  const sorts = useMemo((): ShellSort[] => {
    const by = (cmp: (a: ModelEntry, b: ModelEntry) => number) => (a: ShellItem, b: ShellItem) => {
      const x = byId.get(a.key)
      const y = byId.get(b.key)
      return x && y ? cmp(x, y) : 0
    }
    return [
      { id: 'size-desc', title: 'Largest first', icon: <ArrowDownWideNarrow className="h-3.5 w-3.5" />, compare: by((a, b) => (parseParamBillions(b.info?.sizeLabel) ?? 0) - (parseParamBillions(a.info?.sizeLabel) ?? 0) || modelBytes(b) - modelBytes(a)) },
      { id: 'name', title: 'Sort by name', icon: <ArrowDownAZ className="h-3.5 w-3.5" />, compare: by((a, b) => a.name.localeCompare(b.name)) },
      {
        id: 'speed',
        title: 'Fastest write speed',
        icon: <Gauge className="h-3.5 w-3.5" />,
        compare: by((a, b) => (speeds.get(b.id)?.write ?? -1) - (speeds.get(a.id)?.write ?? -1) || a.name.localeCompare(b.name))
      },
      { id: 'used', title: 'Last used', icon: <Clock className="h-3.5 w-3.5" />, compare: by((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || a.name.localeCompare(b.name)) },
      { id: 'size-asc', title: 'Smallest first', icon: <ArrowUpNarrowWide className="h-3.5 w-3.5" />, compare: by((a, b) => modelBytes(a) - modelBytes(b)) },
      {
        id: 'arch',
        title: 'Sort by family & architecture',
        icon: <Shapes className="h-3.5 w-3.5" />,
        compare: by(
          (a, b) =>
            (entryFamily(a) ?? '~').localeCompare(entryFamily(b) ?? '~') ||
            (a.info?.architecture ?? '~').localeCompare(b.info?.architecture ?? '~') ||
            a.name.localeCompare(b.name)
        )
      }
    ]
  }, [byId, speeds])

  const { items, groups } = useMemo(() => {
    const isLoadedOf = (m: ModelEntry) =>
      isImageModel(m)
        ? imageHost.modelId === m.id && (imageHost.status === 'ready' || imageHost.status === 'generating' || imageHost.status === 'loading')
        : host.modelId === m.id && (host.status === 'ready' || host.status === 'loading')

    const toShellItem = (m: ModelEntry, groupIdx?: number): ShellItem => {
      const isImage = isImageModel(m)
      const imgLora = isImageLora(m)
      const txtAdapter = isTextAdapter(m)
      const loaded = isImage
        ? imageHost.modelId === m.id && imageHost.status === 'ready'
        : host.modelId === m.id && host.status === 'ready'
      const loading = isImage
        ? imageHost.modelId === m.id && (imageHost.status === 'loading' || imageHost.status === 'generating')
        : host.modelId === m.id && host.status === 'loading'
      const remotePreset = m.remote ? presetForSpec(m.remote.api, m.remote.baseUrl) : null
      const fam = entryFamily(m)
      const arch = m.info?.architecture ?? null
      const speed = speeds.get(m.id)
      const triggers = m.info?.triggers ?? []

      const what = m.remote
        ? [fam, `${remotePreset?.label ?? m.remote.api} · ${m.remote.model}`, isImage ? 'Image' : 'Chat'].filter(Boolean).join(' · ')
        : imgLora
          ? ['Image LoRA', arch && arch !== 'lora' ? arch : null, triggers.length ? `triggers: ${triggers.slice(0, 3).join(', ')}` : null].filter(Boolean).join(' · ')
          : txtAdapter
            ? [m.info?.kind === 'control_vector' ? 'Control vector' : 'Text LoRA', fam, arch].filter(Boolean).join(' · ')
            : [fam, arch && fam?.toLowerCase() !== arch.toLowerCase() ? arch : null, m.info ? MODEL_KINDS[m.info.kind].label : null].filter(Boolean).join(' · ')

      const icon = m.remote ? (
        <Cloud className="h-4 w-4 text-accent" />
      ) : isImage ? (
        <ImageIcon className="h-4 w-4 text-tint-purple" />
      ) : imgLora ? (
        <Layers className="h-4 w-4 text-tint-amber" />
      ) : txtAdapter ? (
        <SlidersHorizontal className="h-4 w-4 text-tint-cyan" />
      ) : m.info?.kind === 'embedding' ? (
        <Search className="h-4 w-4 text-faint" />
      ) : (
        <MessageSquare className="h-4 w-4 text-secondary" />
      )

      const tag = loaded
        ? 'LOADED'
        : loading
          ? isImage && imageHost.status === 'generating'
            ? 'GENERATING'
            : 'LOADING'
          : m.remote
            ? isImage
              ? 'REMOTE IMAGE'
              : (remotePreset?.label ?? m.remote.api).toUpperCase()
            : imgLora
              ? 'IMAGE LORA'
              : txtAdapter
                ? m.info?.kind === 'control_vector'
                  ? 'CONTROL VECTOR'
                  : 'TEXT LORA'
                : (m.info ? MODEL_KINDS[m.info.kind].label : 'MODEL').toUpperCase()

      const traits: ShellTrait[] = m.remote ? [] : [...modelTraits(m.info, modelBytes(m))]
      if (speed && (speed.write !== null || speed.read !== null)) {
        const label = [speed.write !== null ? `${formatTokRate(speed.write)} w` : null, speed.read !== null ? `${formatTokRate(speed.read)} r` : null]
          .filter(Boolean)
          .join(' · ')
        traits.push({
          key: 'speed',
          label,
          tone: 'ok',
          hint: `Measured speed (${speed.source}): write ${formatTokRate(speed.write)}, read ${formatTokRate(speed.read)}.`
        })
      }

      return {
        key: m.id,
        title: m.name,
        subtitle: `${m.favourite ? '★ ' : ''}${what}`,
        excerpt: m.remote
          ? `${remoteHostLabel(m.remote.api, m.remote.baseUrl)} · ${m.remote.hasKey ? 'Key saved' : 'No key set'}`
          : imgLora && triggers.length
            ? `Keywords: ${triggers.join(', ')}`
            : m.path,
        icon,
        tag,
        traits,
        aside: m.remote ? (m.remote.hasKey ? 'key ok' : 'no key') : formatBytes(modelBytes(m)),
        updatedAt: m.lastUsedAt,
        ...(groupIdx !== undefined ? { group: groupIdx } : {})
      }
    }

    if (!grouped || filtered.shown.length === 0) {
      return { items: filtered.shown.map((m) => toShellItem(m)), groups: undefined as ShellGroup[] | undefined }
    }

    // Group by role on All / Favourites / LoRAs; group by model family on Chat / Image / Remote
    if (normalizedTab === 'loras') {
      const buckets: { label: string; entries: ModelEntry[] }[] = [
        { label: 'Image LoRAs (sd-server)', entries: filtered.shown.filter(isImageLora) },
        { label: 'Text LoRAs & Control Vectors (llama-server)', entries: filtered.shown.filter(isTextAdapter) }
      ].filter((b) => b.entries.length > 0)
      const builtGroups: ShellGroup[] = buckets.map((b) => ({ label: b.label, note: `${b.entries.length} adapter${b.entries.length === 1 ? '' : 's'}` }))
      const builtItems = buckets.flatMap((b, i) => b.entries.map((m) => toShellItem(m, i)))
      return { items: builtItems, groups: builtGroups }
    }

    if (normalizedTab === 'all' || normalizedTab === 'favourites') {
      const buckets: { label: string; entries: ModelEntry[] }[] = [
        { label: 'Loaded Now', entries: filtered.shown.filter(isLoadedOf) },
        { label: 'Chat Models', entries: filtered.shown.filter((m) => !isLoadedOf(m) && !m.remote && !isImageModel(m) && m.info?.kind !== 'embedding' && !isAdapterEntry(m)) },
        { label: 'Image Models', entries: filtered.shown.filter((m) => !isLoadedOf(m) && !m.remote && isImageModel(m)) },
        { label: 'Remote Models', entries: filtered.shown.filter((m) => !isLoadedOf(m) && Boolean(m.remote)) },
        { label: 'Embedding Models', entries: filtered.shown.filter((m) => !isLoadedOf(m) && !m.remote && m.info?.kind === 'embedding') },
        { label: 'LoRAs & Adapters', entries: filtered.shown.filter((m) => !isLoadedOf(m) && isAdapterEntry(m)) }
      ].filter((b) => b.entries.length > 0)
      const builtGroups: ShellGroup[] = buckets.map((b) => ({ label: b.label, note: sizeSpanNote(b.entries) }))
      const builtItems = buckets.flatMap((b, i) => b.entries.map((m) => toShellItem(m, i)))
      return { items: builtItems, groups: builtGroups }
    }

    // Group by Family on Chat / Image / Remote / Embedding tabs so every size & quant of a family sits together
    const byFamily = new Map<string, ModelEntry[]>()
    for (const m of filtered.shown) {
      const fam = entryFamily(m) ?? (m.remote ? 'Remote' : 'Other')
      const bucket = byFamily.get(fam)
      if (bucket) bucket.push(m)
      else byFamily.set(fam, [m])
    }
    const ordered = [...byFamily.entries()].sort((a, b) => {
      const aLoaded = a[1].some(isLoadedOf) ? 1 : 0
      const bLoaded = b[1].some(isLoadedOf) ? 1 : 0
      if (aLoaded !== bLoaded) return bLoaded - aLoaded
      const aFav = a[1].some((m) => m.favourite) ? 1 : 0
      const bFav = b[1].some((m) => m.favourite) ? 1 : 0
      if (aFav !== bFav) return bFav - aFav
      return b[1].length - a[1].length || a[0].localeCompare(b[0])
    })
    const builtGroups: ShellGroup[] = ordered.map(([fam, entries]) => ({ label: fam, note: sizeSpanNote(entries) }))
    const builtItems = ordered.flatMap(([, entries], i) => entries.map((m) => toShellItem(m, i)))
    return { items: builtItems, groups: builtGroups }
  }, [filtered.shown, grouped, normalizedTab, host.modelId, host.status, imageHost.modelId, imageHost.status, speeds])

  useEffect(() => {
    if (selected && list.length && !list.some((m) => m.id === selected)) setSelected(null)
  }, [list, selected])

  const current = selected ? (byId.get(selected) ?? null) : null

  const menu = (e: React.MouseEvent, m: ModelEntry) => {
    const isImage = m.info?.kind === 'image'
    const isLoaded = isImage
      ? imageHost.modelId === m.id && (imageHost.status === 'ready' || imageHost.status === 'generating')
      : host.modelId === m.id && host.status === 'ready'
    if (m.remote)
      return openMenu(e, m.name, [
        { label: m.favourite ? 'Remove from favourites' : 'Favourite', icon: <Star />, onSelect: () => actions.star(m) },
        { label: '', separator: true },
        { label: 'Remove', icon: <Trash2 />, danger: true, onSelect: () => actions.drop(m) }
      ])
    const setKind = (nextKind: ModelKind) =>
      void engine('models.kind', { id: m.id, kind: nextKind })
        .then((next) => {
          useModels.setState({ list: next })
          toast.success(`Marked as ${MODEL_KINDS[nextKind].label}`, m.name)
        })
        .catch(failed('Could not change the model type'))

    openMenu(e, m.name, [
      ...(isImage ? [{ label: 'Generate image…', icon: <Sparkles />, onSelect: () => void generateImage({ modelId: m.id }) }] : []),
      m.info?.kind === 'embedding'
        ? { label: 'Use for memory search', icon: <Search />, onSelect: () => actions.useForSearch(m) }
        : { label: isLoaded ? 'Unload' : 'Load', icon: <Power />, disabled: (isImage ? imageHost.status === 'loading' || imageHost.status === 'generating' : host.status === 'loading') || !isRunnable(m), onSelect: () => void actions.toggle(m) },
      { label: m.favourite ? 'Remove from favourites' : 'Favourite', icon: <Star />, onSelect: () => actions.star(m) },
      { label: '', separator: true },
      ...(!isImage ? [{ label: 'Mark as Image model', icon: <ImageIcon />, onSelect: () => setKind('image') }] : []),
      ...(m.info?.kind !== 'chat' ? [{ label: 'Mark as Chat model', icon: <MessageSquare />, onSelect: () => setKind('chat') }] : []),
      ...(m.info?.kind !== 'lora' ? [{ label: 'Mark as LoRA', icon: <Layers />, onSelect: () => setKind('lora') }] : []),
      { label: '', separator: true },
      { label: 'Show folder', icon: <FolderOpen />, onSelect: () => actions.showFolder(m) },
      { label: 'Copy path', icon: <Copy />, onSelect: () => actions.copyPath(m) },
      ...(m.folder === null ? [{ label: '', separator: true }, { label: 'Remove', icon: <Trash2 />, danger: true, onSelect: () => actions.drop(m) }] : [])
    ])
  }

  const addFile = async () => {
    const file = await main('dialog.openModelFile')
    if (!file) return
    try {
      const entry = await add(file)
      open(entry.id)
    } catch (err) {
      toast.error('Could not add model', errorText(err))
    }
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: 'chat', label: `Chat ${counts.chat}` },
    { value: 'image', label: `Image ${counts.image}` },
    ...(counts.favourites ? [{ value: 'favourites' as Tab, label: `Favourites ${counts.favourites}` }] : []),
    ...(counts.remote ? [{ value: 'remote' as Tab, label: `Remote ${counts.remote}` }] : []),
    ...(counts.loras ? [{ value: 'loras' as Tab, label: `LoRAs ${counts.loras}` }] : []),
    ...(counts.embedding ? [{ value: 'embedding' as Tab, label: `Embedding ${counts.embedding}` }] : []),
    { value: 'all', label: `All ${counts.all}` }
  ]

  return (
    <div className="flex h-full flex-col gap-3 p-5">
      <ViewHeader
        title="Models"
        subtitle="Local and remote models Seven can run on this machine."
        actions={
          <>
            <Button variant={folders ? 'secondary' : 'ghost'} icon={<Folders />} onClick={() => setFolders(!folders)}>
              Folders
            </Button>
            <Button variant={hub ? 'primary' : 'secondary'} icon={<Download />} onClick={() => setHub(hub ? null : 'search')}>
              Download
            </Button>
            <Button variant="ghost" icon={<Server />} onClick={() => openServerView(normalizedTab === 'image' || current?.info?.kind === 'image' ? 'sd-server' : 'llama-server')}>
              Servers
            </Button>
            <Button variant="ghost" icon={<Cloud />} onClick={() => setAddingRemote(true)}>
              Add remote model
            </Button>
            <Button variant="primary" icon={<FilePlus />} onClick={() => void addFile()}>
              Add file
            </Button>
          </>
        }
      />
      {folders && <ModelFolders className="shrink-0" />}
      {addingRemote && <AddRemoteModal onClose={() => setAddingRemote(false)} onAdded={open} />}
      {host.status === 'error' && host.error && <div className="border border-alert/50 border-l-2 border-l-alert bg-alert/5 px-3.5 py-2.5 font-ui text-[12px] text-alert">{host.error}</div>}
      {imageHost.status === 'error' && imageHost.error && <div className="border border-alert/50 border-l-2 border-l-alert bg-alert/5 px-3.5 py-2.5 font-ui text-[12px] text-alert">{imageHost.error}</div>}
      {normalizedTab === 'image' && sdInstall && !sdReady && (
        <div className="flex items-center gap-3 border border-line border-l-2 border-l-accent bg-accent/5 px-3.5 py-2.5 text-[12.5px] text-ink">
          <span className="flex-1">Local diffusion models need <span className="font-ui text-accent">sd-server</span>. Install a release build or point Seven at your own <span className="font-ui">sd-server.exe</span>.</span>
          <Button size="sm" variant="primary" icon={<Server />} onClick={() => openHelperInstaller('sd-server')}>
            Install sd-server…
          </Button>
        </div>
      )}
      <DownloadsCard />

      {!hub && !current && (
        <LoadedModelsBanner
          chatHost={host}
          imageHost={imageHost}
          models={list}
          speeds={speeds}
          onOpen={open}
          onUnloadChat={() => void unload().catch(failed('Could not unload chat model'))}
          onUnloadImage={() => void unloadImage().catch(failed('Could not unload image model'))}
        />
      )}

      {hub ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <BackBar onBack={() => setHub(hub === 'search' ? null : 'search')} kind={hub === 'search' ? 'Hugging Face' : hub.repo} />
          {hub === 'search' ? <HubSearch onOpen={(model) => setHub({ repo: model.id, model })} /> : <HubRepo repo={hub.repo} model={hub.model} />}
        </div>
      ) : current ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <BackBar onBack={() => setSelected(null)} kind="Models" />
          {current.remote ? (
            <RemoteModelDetail
              key={current.id}
              model={current}
              onRemove={() => actions.drop(current)}
              onToggleFavourite={() => actions.star(current)}
            />
          ) : (
            <ModelDetail key={current.id} model={current} allModels={list} speed={speeds.get(current.id)} onOpenModel={open} />
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <FilterBar filters={filters} values={filterValues} onChange={setFilter}>
            <span className="flex items-center gap-2">
              <span>{`${filtered.shown.length} of ${inTab.length} shown${filtered.pending.length ? ` · reading ${filtered.pending.length} headers` : ''}`}</span>
              <button
                type="button"
                title={grouped ? 'Grouped by family/kind — click for flat list' : 'Flat list — click to group by family/kind'}
                onClick={() => setGrouped(!grouped)}
                className={cn(
                  'inline-flex items-center gap-1 border px-2 py-0.5 font-label text-[9.5px] font-bold caps-8 transition-colors cursor-pointer',
                  grouped ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line/50 tone-well-40 text-dim hover:text-ink'
                )}
              >
                <LayoutList className="h-3 w-3" />
                <span>{grouped ? 'Grouped' : 'Flat'}</span>
              </button>
            </span>
          </FilterBar>
          <KindShell
            id="models"
            layouts={['list', 'cards', 'deck']}
            header={<ShellTabs value={normalizedTab} options={tabs} onChange={setTab} />}
            items={items}
            groups={groups}
            sorts={sorts}
            asideLabel="Size"
            onOpen={(item) => open(item.key)}
            onDouble={(item) => {
              const m = byId.get(item.key)
              if (m && !m.remote && m.info?.kind !== 'embedding' && isRunnable(m)) void actions.toggle(m)
            }}
            onMenu={(e, item) => {
              const m = byId.get(item.key)
              if (m) menu(e, m)
            }}
            adds={normalizedTab === 'remote' ? [{ label: 'Connect remote model', icon: <Cloud />, onClick: () => setAddingRemote(true) }] : undefined}
            empty={
              normalizedTab === 'remote'
                ? 'No remote models connected yet. Click "Add remote" to connect Google Gemini, OpenAI, Anthropic, OpenRouter, or a local server.'
                : normalizedTab === 'loras'
                  ? 'No LoRAs or control vectors found in your model folders yet.'
                  : list.length
                    ? 'Nothing here for this tab and these filters.'
                    : 'Add a model folder (Folders), or add a model file (.gguf, .safetensors, .ckpt).'
            }
          />
        </div>
      )}
    </div>
  )
}
