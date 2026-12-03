import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { Aperture, Copy, Dices, History, Image as ImageIcon, RefreshCw, Server, Terminal, X } from 'lucide-react'
import {
  DEFAULT_IMAGE_CONFIG,
  type AssetMeta,
  type GeneratedImageResult,
  type ImageCompanions,
  type ImageHistoryEntry,
  type ImagePromptContext
} from '@shared/types'
import { isImageModel } from '@shared/remoteModels'
import {
  AlertBox,
  BrowsePick,
  Button,
  EmptyState,
  Fact,
  FactGrid,
  Fold,
  Input,
  LogBox,
  Modal,
  NumberField,
  SegmentBar,
  Slider,
  StatusBadge,
  type BrowseOption
} from '../ui'
import { AssetMedia } from './AssetMedia'
import { ImageCanvasPresets } from './ImageCanvasPresets'
import { ImagePromptDeck } from './ImagePromptDeck'
import { ImageHistoryList } from './ImageHistoryList'
import { SAMPLER_OPTIONS } from '../models/samplerOptions'
import { pickPicture } from '../data/PicturePicker'
import { useData } from '../../store/data'
import { useModels } from '../../store/models'
import { useImageHost } from '../../store/image'
import { useInstallHelper } from '../install/useInstallHelper'
import { openHelperInstaller } from '../../lib/openServer'
import { mergeImageContexts, useActiveImageContext } from '../../lib/imagePromptContext'
import { chatSwapNotice, describeImageProgress } from '../../lib/imageHostProgress'
import { engine } from '../../lib/ipc'
import { cn } from '../../lib/cn'
import { copyText, failed } from '../../lib/notify'
import { useViewPlace } from '../../lib/viewPlace'
import { errorText } from '../../lib/format'
import { noteFailure } from '../../store/problems'

export interface GenerateImageOptions {
  modelId?: string
  sourceAssetId?: string
  prompt?: string
  title?: string
  context?: ImagePromptContext | null
}

interface GenerateRequest {
  options: GenerateImageOptions
  done: (asset: AssetMeta | null) => void
}

const useGenModal = create<{ request: GenerateRequest | null }>(() => ({ request: null }))

/** Open the reusable image generation modal anywhere in Seven and resolve with the generated AssetMeta (or null). */
export function generateImage(options: GenerateImageOptions = {}): Promise<AssetMeta | null> {
  return new Promise((resolve) => useGenModal.setState({ request: { options, done: resolve } }))
}

type ModalRightTab = 'preview' | 'history' | 'log'

function GenerateImageModal({ request }: { request: GenerateRequest }) {
  const models = useModels((s) => s.list)
  const assets = useData((s) => s.assets)
  const chatHost = useModels((s) => s.host)
  const imageModels = useMemo(() => models.filter((m) => isImageModel(m)), [models])
  const host = useImageHost((s) => s.host)
  const history = useImageHost((s) => s.history)
  const defaultModelPref = useImageHost((s) => s.defaultModelId)
  const activeLoras = useImageHost((s) => s.activeLoras)
  const {
    generate,
    edit,
    cancel,
    refreshHistory,
    removeHistory,
    clearHistory,
    addLora,
    setLoraWeight,
    removeLora,
    clearLoras
  } = useImageHost()
  const { state: sdInstall } = useInstallHelper('sd-server')
  const sdReady = Boolean(sdInstall?.active || String(sdInstall?.settings?.customExecutable ?? '').trim())
  const swapNotice = chatSwapNotice(sdInstall?.settings?.autoSwapChatModel)
  const progressInfo = describeImageProgress(host, undefined)

  const activeContext = useActiveImageContext()
  const context = useMemo(() => mergeImageContexts(request.options.context, activeContext), [request.options.context, activeContext])

  const initialModelId =
    request.options.modelId ??
    (defaultModelPref && imageModels.some((m) => m.id === defaultModelPref) ? defaultModelPref : null) ??
    (host.modelId && imageModels.some((m) => m.id === host.modelId) ? host.modelId : null) ??
    imageModels[0]?.id ??
    ''

  const [rightTab, setRightTab] = useState<ModalRightTab>('preview')
  const [modelId, setModelId] = useState(initialModelId)
  const [prompt, setPrompt] = useState(request.options.prompt ?? '')
  const [negativePrompt, setNegativePrompt] = useViewPlace<string>('image.negativePrompt', '')
  const [width, setWidth] = useViewPlace<number>('image.width', DEFAULT_IMAGE_CONFIG.width)
  const [height, setHeight] = useViewPlace<number>('image.height', DEFAULT_IMAGE_CONFIG.height)
  const [steps, setSteps] = useViewPlace<number>('image.steps', DEFAULT_IMAGE_CONFIG.steps)
  const [cfgScale, setCfgScale] = useViewPlace<number>('image.cfgScale', DEFAULT_IMAGE_CONFIG.cfgScale)
  const [sampler, setSampler] = useViewPlace<string>('image.sampler', DEFAULT_IMAGE_CONFIG.sampler)
  const [seedText, setSeedText] = useState('')
  const [sourceAssetId, setSourceAssetId] = useState<string | null>(request.options.sourceAssetId ?? null)
  const [companions, setCompanions] = useState<ImageCompanions>({ vaes: [], textEncoders: [], projectors: [], loras: [] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<GeneratedImageResult | null>(null)
  const [viewedAssetId, setViewedAssetId] = useState<string | null>(null)

  const selectedEntry = useMemo(() => imageModels.find((m) => m.id === modelId) ?? null, [imageModels, modelId])
  const prevModelRef = useRef<string | null>(null)
  const modelOptions = useMemo<BrowseOption[]>(
    () =>
      imageModels.map((m) => ({
        value: m.id,
        label: defaultModelPref === m.id ? `★ ${m.name}` : m.name,
        group: m.remote ? 'Remote' : 'Local',
        note: m.remote ? m.remote.model : [m.info?.architecture, m.quant].filter(Boolean).join(' · ') || undefined
      })),
    [imageModels, defaultModelPref]
  )

  useEffect(() => {
    void refreshHistory().catch(noteFailure('image', 'Could not load image history'))
    void engine('models.imageCompanions')
      .then(setCompanions)
      .catch(noteFailure('models', 'Could not load LoRAs and companions'))
  }, [refreshHistory])

  useEffect(() => {
    if (!modelId && imageModels[0]) setModelId(imageModels[0].id)
  }, [imageModels, modelId])

  useEffect(() => {
    if (!selectedEntry || selectedEntry.remote) {
      prevModelRef.current = selectedEntry?.id ?? null
      return
    }
    const switchedModel = prevModelRef.current !== null && prevModelRef.current !== selectedEntry.id
    prevModelRef.current = selectedEntry.id
    if (!switchedModel) return
    let live = true
    void engine('models.imageConfig.get', { id: selectedEntry.id })
      .then((cfg) => {
        if (!live) return
        setWidth(cfg.width)
        setHeight(cfg.height)
        setSteps(cfg.steps)
        setCfgScale(cfg.cfgScale)
        setSampler(cfg.sampler)
      })
      .catch(noteFailure('models', 'Could not load image defaults'))
    return () => {
      live = false
    }
  }, [selectedEntry?.id, selectedEntry?.remote])

  const close = (asset: AssetMeta | null) => {
    if (busy) void cancel()
    useGenModal.setState({ request: null })
    request.done(asset)
  }

  const run = async () => {
    if (!prompt.trim() || !modelId || busy) return
    setBusy(true)
    setError(null)
    setRightTab('preview')
    const parsedSeed = seedText.trim() !== '' && Number.isFinite(Number(seedText)) ? Math.trunc(Number(seedText)) : undefined
    try {
      const common = {
        modelId,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim() || undefined,
        width,
        height,
        steps,
        cfgScale,
        sampler,
        seed: parsedSeed,
        loras: selectedEntry && !selectedEntry.remote && activeLoras.length > 0 ? activeLoras : undefined,
        contextTitle: context?.title
      }
      const res = sourceAssetId ? await edit({ ...common, sourceAssetId }) : await generate(common)
      setResult(res)
      setViewedAssetId(res.asset.id)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const loadFromHistory = (entry: ImageHistoryEntry) => {
    if (imageModels.some((m) => m.id === entry.modelId)) setModelId(entry.modelId)
    setPrompt(entry.prompt)
    setNegativePrompt(entry.negativePrompt ?? '')
    setWidth(entry.width)
    setHeight(entry.height)
    setSteps(entry.steps)
    setCfgScale(entry.cfgScale)
    if (entry.sampler) setSampler(entry.sampler)
    setSeedText(entry.seed !== null ? String(entry.seed) : '')
    setSourceAssetId(entry.sourceAssetId ?? null)
    if (assets.some((a) => a.id === entry.assetId)) {
      setViewedAssetId(entry.assetId)
      setRightTab('preview')
    }
  }

  const pickSource = async () => {
    const picked = await pickPicture(sourceAssetId, { what: 'a reference image to edit', context })
    if (picked) setSourceAssetId(picked.id)
  }

  const updateLoraTriggers = (loraId: string, triggers: string[]) => {
    setCompanions((prev) => ({
      ...prev,
      loras: prev.loras.map((l) => (l.id === loraId ? { ...l, triggers } : l))
    }))
  }

  const activeAssetId = viewedAssetId ?? result?.asset.id ?? null
  const activeAsset = useMemo(() => (activeAssetId ? assets.find((a) => a.id === activeAssetId) ?? null : null), [assets, activeAssetId])
  const livePreviewUrl = busy ? (host.progress?.previewDataUrl ?? null) : null
  const serverTone = host.status === 'error' ? 'error' : host.status === 'loading' || host.status === 'generating' ? 'busy' : host.status === 'ready' ? 'ok' : 'idle'

  return (
    <Modal
      open
      width={1120}
      title={request.options.title ?? (sourceAssetId ? 'Edit Image' : 'Generate Image')}
      bodyClassName="p-0 flex flex-col overflow-hidden"
      onClose={() => close(null)}
      footer={
        <>
          {busy && (
            <Button variant="ghost" icon={<X />} onClick={() => void cancel()}>
              Stop
            </Button>
          )}
          <span className="font-data text-[10.5px] text-faint self-center">
            {width}×{height} · {steps}st · CFG {cfgScale} · {sampler}
            {activeLoras.length > 0 ? ` · ${activeLoras.length} LoRA` : ''}
          </span>
          <span className="flex-1" />
          <Button variant="ghost" onClick={() => close(null)}>
            Cancel
          </Button>
          {activeAsset && (
            <Button variant="primary" onClick={() => close(activeAsset)}>
              Use image
            </Button>
          )}
          <Button
            variant={activeAsset ? 'secondary' : 'primary'}
            icon={<Aperture />}
            disabled={busy || !prompt.trim() || !modelId || Boolean(selectedEntry && !selectedEntry.remote && !sdReady)}
            onClick={() => void run()}
          >
            {busy ? (host.status === 'loading' ? 'Loading…' : 'Generating…') : activeAsset ? 'Generate again' : 'Generate'}
          </Button>
        </>
      }
    >
      {imageModels.length === 0 ? (
        <div className="p-6">
          <EmptyState title="No image models available yet">
            Add a diffusion checkpoint (.safetensors / .ckpt / .gguf) or connect a remote image model in Models first.
          </EmptyState>
        </div>
      ) : (
        <div
          className="grid h-[min(74vh,720px)] min-h-0 grid-cols-1 divide-y divide-line/60 overflow-hidden md:grid-cols-[24rem_minmax(0,1fr)] md:divide-x md:divide-y-0"
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !busy && prompt.trim()) {
              e.preventDefault()
              void run()
            }
          }}
        >
          {/* LEFT PANE: COMPACT STUDIO CONTROLS */}
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto tone-sidebar-95 p-3">
            {error && <AlertBox>{error}</AlertBox>}

            <div className="flex flex-col gap-1.5">
              <BrowsePick
                value={modelId || null}
                options={modelOptions}
                placeholder="Choose an image model"
                clearable={false}
                onChange={(v) => v && setModelId(v)}
                className="w-full"
              />
              {selectedEntry && !selectedEntry.remote && sdInstall && !sdReady && (
                <div className="flex items-center gap-2 border border-line border-l-2 border-l-accent bg-accent/5 px-2.5 py-1.5 text-[11.5px] text-ink">
                  <span className="flex-1"><span className="font-ui text-accent">sd-server</span> needed.</span>
                  <Button size="sm" variant="primary" icon={<Server />} onClick={() => { close(null); openHelperInstaller('sd-server') }}>
                    Install…
                  </Button>
                </div>
              )}
              {selectedEntry && !selectedEntry.remote && sdReady && chatHost.modelId && swapNotice && (
                <div className="truncate font-ui text-[10.5px] text-faint">{swapNotice}</div>
              )}
            </div>

            <ImagePromptDeck
              prompt={prompt}
              onPromptChange={setPrompt}
              negativePrompt={negativePrompt}
              onNegativePromptChange={setNegativePrompt}
              sourceAssetId={sourceAssetId}
              onPickSource={() => void pickSource()}
              onClearSource={() => setSourceAssetId(null)}
              context={context}
              isLocalModel={Boolean(selectedEntry && !selectedEntry.remote)}
              imageModelName={selectedEntry?.name}
              loras={companions.loras}
              activeLoras={activeLoras}
              onAddLora={addLora}
              onLoraWeight={setLoraWeight}
              onRemoveLora={removeLora}
              onClearLoras={clearLoras}
              onLoraTriggersUpdated={updateLoraTriggers}
            />

            <div className="border-t border-line/35 pt-2.5">
              <ImageCanvasPresets
                width={width}
                height={height}
                onChange={(w, h) => {
                  setWidth(w)
                  setHeight(h)
                }}
              />
            </div>

            <div className="border-t border-line/35 pt-2">
              <Fold label={`Sampling · ${steps}st · CFG ${cfgScale} · ${sampler}`}>
                <div className="flex flex-col gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="w-10 shrink-0 font-label text-[10px] font-bold caps-8 text-dim">Steps</span>
                    <div className="min-w-0 flex-1">
                      <Slider value={Math.min(60, steps)} min={1} max={60} step={1} onChange={setSteps} />
                    </div>
                    <NumberField value={steps} min={1} max={150} step={1} onChange={(v) => v !== undefined && setSteps(v)} className="w-14 text-center" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-10 shrink-0 font-label text-[10px] font-bold caps-8 text-dim">CFG</span>
                    <div className="min-w-0 flex-1">
                      <Slider value={Math.min(15, cfgScale)} min={0} max={15} step={0.5} onChange={setCfgScale} />
                    </div>
                    <NumberField value={cfgScale} min={0} max={30} step={0.5} onChange={(v) => v !== undefined && setCfgScale(v)} className="w-14 text-center" />
                  </div>
                  <div className="grid grid-cols-[1.15fr_1fr] gap-2">
                    <BrowsePick
                      value={sampler}
                      options={SAMPLER_OPTIONS}
                      placeholder="Sampler"
                      allowCustom
                      clearable={false}
                      onChange={(v) => v && setSampler(v)}
                      className="w-full"
                    />
                    <div className="flex min-w-0 items-center border border-line/60 tone-well-40 pr-1">
                      <Input
                        value={seedText}
                        onChange={(e) => setSeedText(e.target.value)}
                        placeholder="Random seed"
                        className="h-8 min-w-0 flex-1 border-0 bg-transparent px-2 font-data text-[11px]"
                      />
                      {result?.seed !== null && result?.seed !== undefined && (
                        <button
                          type="button"
                          title={`Reuse seed (${result.seed})`}
                          onClick={() => setSeedText(String(result.seed))}
                          className="p-1 text-dim hover:text-accent cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      )}
                      {seedText && (
                        <button type="button" title="Randomize seed" onClick={() => setSeedText('')} className="p-1 text-dim hover:text-ink cursor-pointer">
                          <Dices className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Fold>
            </div>
          </div>

          {/* RIGHT PANE: INTEGRATED PREVIEW / PROMPTS / LOG TABS */}
          <div className="flex min-h-0 flex-col overflow-hidden tone-panel-40">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/55 tone-panel-75 px-3 pt-1.5">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'preview', label: 'Preview', icon: ImageIcon, count: 0 },
                    { id: 'history', label: 'Prompts', icon: History, count: history.length },
                    { id: 'log', label: 'Log', icon: Terminal, count: host.log.length }
                  ] as const
                ).map((item) => {
                  const Icon = item.icon
                  const active = rightTab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRightTab(item.id)}
                      className={cn(
                        'flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 font-label text-[10px] font-bold caps-8 transition-colors cursor-pointer',
                        active ? 'border-accent text-accent' : 'border-transparent text-dim hover:text-ink'
                      )}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{item.label}</span>
                      {item.count > 0 && <span className="font-data text-[9.5px] text-faint">{item.count}</span>}
                    </button>
                  )
                })}
              </div>
              {context && <span className="mb-1 truncate font-ui text-[10.5px] text-accent-soft">{context.title}</span>}
            </div>

            {busy && (
              <div className="flex shrink-0 items-center gap-2.5 border-b border-accent/40 tone-panel-60 px-3 py-1.5 text-[11.5px] text-dim">
                <StatusBadge tone="busy">{host.progress?.stage || host.status}</StatusBadge>
                <span className="min-w-0 flex-1 truncate font-ui text-ink">{progressInfo.text}</span>
                <SegmentBar value={progressInfo.ratio} className="w-28 shrink-0" />
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
              {rightTab === 'preview' && (
                <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden border border-line/60 tone-well-50 p-3">
                    {livePreviewUrl ? (
                      <img src={livePreviewUrl} alt="Live generation preview" className="max-h-full max-w-full object-contain" />
                    ) : busy ? (
                      <div className="flex flex-col items-center gap-2 text-center text-[12px] text-dim">
                        <Aperture className="h-6 w-6 animate-spin text-accent" />
                        <span className="font-ui text-ink">{progressInfo.text}</span>
                      </div>
                    ) : activeAsset ? (
                      <AssetMedia id={activeAsset.id} className="max-h-full max-w-full object-contain" />
                    ) : (
                      <div className="max-w-sm text-center text-[12.5px] text-faint">
                        Write a prompt on the left and press <span className="font-ui text-ink">Generate</span> (or <span className="font-data text-accent">Ctrl+Enter</span>), or pick a past output in <span className="font-ui text-ink">Prompts</span>.
                      </div>
                    )}
                  </div>

                  {result && activeAsset && result.asset.id === activeAsset.id && (
                    <div className="shrink-0">
                      <FactGrid>
                        <Fact label="Dimensions">{`${result.width}×${result.height}`}</Fact>
                        <Fact label="Seed">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{result.seed ?? '—'}</span>
                            {result.seed !== null && (
                              <button type="button" title="Copy seed" onClick={() => void copyText(String(result.seed), 'Seed copied')} className="text-faint hover:text-ink cursor-pointer">
                                <Copy className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        </Fact>
                        <Fact label="Time">{`${(result.durationMs / 1000).toFixed(1)}s`}</Fact>
                      </FactGrid>
                    </div>
                  )}
                </div>
              )}

              {rightTab === 'history' && (
                <ImageHistoryList
                  entries={history}
                  selectedAssetId={activeAssetId}
                  compact
                  onSelectAsset={(assetId) => {
                    setViewedAssetId(assetId)
                    setRightTab('preview')
                  }}
                  onLoad={loadFromHistory}
                  onEditAsset={(assetId) => {
                    setSourceAssetId(assetId)
                    setViewedAssetId(assetId)
                    setRightTab('preview')
                  }}
                  onUseAsset={(assetId) => {
                    const found = assets.find((a) => a.id === assetId)
                    if (found) close(found)
                  }}
                  onRemove={(id, deleteAsset) => {
                    const removed = history.find((h) => h.id === id)
                    void removeHistory(id, deleteAsset)
                      .then(() => {
                        if (removed && removed.assetId === viewedAssetId) setViewedAssetId(null)
                        if (removed && removed.assetId === result?.asset.id) setResult(null)
                      })
                      .catch(failed(deleteAsset ? 'Could not delete image' : 'Could not remove history entry'))
                  }}
                  onClear={() =>
                    void clearHistory()
                      .then(() => {
                        setViewedAssetId(null)
                        setResult(null)
                      })
                      .catch(failed('Could not clear image history'))
                  }
                />
              )}

              {rightTab === 'log' && (
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
                  {(host.modelName || host.pid) && (
                    <div className="shrink-0">
                      <FactGrid>
                        <Fact label="State">
                          <StatusBadge tone={serverTone}>{host.status}</StatusBadge>
                        </Fact>
                        <Fact label="Model">{host.modelName ?? '—'}</Fact>
                        <Fact label="PID">{host.pid ?? '—'}</Fact>
                      </FactGrid>
                    </div>
                  )}
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <LogBox lines={host.log} empty="sd-server output appears here once a generation starts." />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function GenerateImageHost() {
  const request = useGenModal((s) => s.request)
  return request ? <GenerateImageModal request={request} /> : null
}
