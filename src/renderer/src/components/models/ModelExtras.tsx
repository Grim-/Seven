import { useState } from 'react'
import { Cpu, Gauge, Image as ImageIcon, Layers, Plus, Power, Sparkles, Tag, Trash2 } from 'lucide-react'
import type { BenchBest, ImageHostState, ModelEntry, ModelHostState, ModelStats } from '@shared/types'
import { Button, Fact, FactGrid, Fold, Input, SegmentBar, StatusBadge } from '../ui'
import { entryFamily } from './modelFilters'
import { formatBytes } from '../../lib/format'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useModels } from '../../store/models'
import { useImageHost } from '../../store/image'
import { useApp } from '../../store/app'
import { cn } from '../../lib/cn'

export interface ModelSpeedInfo {
  write: number | null
  read: number | null
  turns: number
  source: 'bench' | 'chat' | 'mixed'
}

export function isImageLora(m: ModelEntry): boolean {
  if (m.remote) return false
  if (m.info?.kind === 'control_vector') return false
  if (m.info?.kind !== 'lora') return false
  const ext = m.path.toLowerCase().split('.').pop() ?? ''
  return ext !== 'gguf'
}

export function isTextAdapter(m: ModelEntry): boolean {
  if (m.remote) return false
  if (m.info?.kind === 'control_vector') return true
  if (m.info?.kind !== 'lora') return false
  const ext = m.path.toLowerCase().split('.').pop() ?? ''
  return ext === 'gguf'
}

function normArch(raw: string | null | undefined): string {
  return (raw ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function archHint(m: ModelEntry): string {
  const hay = `${m.info?.architecture ?? ''} ${m.name} ${m.path}`.toLowerCase()
  if (/flux[-_ ]?2|klein/.test(hay)) return 'flux2'
  if (/flux/.test(hay)) return 'flux'
  if (/sdxl|illustrious|pony|\bxl\b/.test(hay)) return 'sdxl'
  if (/sd3/.test(hay)) return 'sd3'
  if (/z[-_ ]?image/.test(hay)) return 'zimage'
  if (/qwen/.test(hay)) return 'qwen'
  if (/wan/.test(hay)) return 'wan'
  if (/chroma/.test(hay)) return 'chroma'
  if (/sd15|sd[-_ ]?1\.?5/.test(hay)) return 'sd15'
  return normArch(m.info?.architecture)
}

export interface CompatibleLora {
  entry: ModelEntry
  match: 'exact' | 'general'
}

/**
 * Returns only adapters that can actually run with `model`:
 * - Image models receive diffusion (.safetensors/.ckpt) LoRAs, prioritizing matching architecture.
 * - Chat models receive GGUF LoRAs and control vectors, never diffusion LoRAs.
 */
export function compatibleLorasFor(model: ModelEntry, allModels: readonly ModelEntry[]): CompatibleLora[] {
  if (model.remote) return []
  const kind = model.info?.kind
  if (kind === 'image') {
    const targetArch = archHint(model)
    const imageLoras = allModels.filter(isImageLora)
    const results: CompatibleLora[] = []
    for (const lora of imageLoras) {
      const lArch = archHint(lora)
      const generic = !lArch || lArch === 'lora'
      if (generic) {
        results.push({ entry: lora, match: 'general' })
      } else if (targetArch && (lArch === targetArch || lArch.includes(targetArch) || targetArch.includes(lArch))) {
        results.push({ entry: lora, match: 'exact' })
      }
    }
    return results.sort((a, b) => (a.match === b.match ? a.entry.name.localeCompare(b.entry.name) : a.match === 'exact' ? -1 : 1))
  }
  if (kind === 'chat') {
    const targetFam = (entryFamily(model) ?? '').toLowerCase()
    const targetArch = normArch(model.info?.architecture)
    const textAdapters = allModels.filter(isTextAdapter)
    const results: CompatibleLora[] = []
    for (const adapter of textAdapters) {
      const aFam = (entryFamily(adapter) ?? '').toLowerCase()
      const aArch = normArch(adapter.info?.architecture)
      const generic = (!aArch || aArch === 'lora' || aArch === 'controlvector') && !aFam
      if (generic) {
        results.push({ entry: adapter, match: 'general' })
      } else if ((targetFam && aFam === targetFam) || (targetArch && aArch && (aArch === targetArch || aArch.includes(targetArch)))) {
        results.push({ entry: adapter, match: 'exact' })
      }
    }
    return results.sort((a, b) => (a.match === b.match ? a.entry.name.localeCompare(b.entry.name) : a.match === 'exact' ? -1 : 1))
  }
  return []
}

export function buildSpeedMap(bests: readonly BenchBest[], stats: readonly ModelStats[]): Map<string, ModelSpeedInfo> {
  const byId = new Map<string, ModelSpeedInfo>()
  for (const s of stats) {
    if (s.genPerSecond === null && s.promptPerSecond === null) continue
    byId.set(s.modelId, { write: s.genPerSecond, read: s.promptPerSecond, turns: s.turns, source: 'chat' })
  }
  for (const b of bests) {
    const prev = byId.get(b.modelId)
    const benchW = b.writing?.tokensPerSecond ?? null
    const benchR = b.reading?.tokensPerSecond ?? null
    const write = benchW !== null && prev?.write != null ? Math.max(benchW, prev.write) : (benchW ?? prev?.write ?? b.chat?.genPerSecond ?? null)
    const read = benchR !== null && prev?.read != null ? Math.max(benchR, prev.read) : (benchR ?? prev?.read ?? b.chat?.promptPerSecond ?? null)
    if (write === null && read === null) continue
    const hasBench = benchW !== null || benchR !== null
    byId.set(b.modelId, {
      write,
      read,
      turns: prev?.turns ?? b.chat?.turns ?? 0,
      source: hasBench && prev ? 'mixed' : hasBench ? 'bench' : 'chat'
    })
  }
  return byId
}

export function formatTokRate(v: number | null): string {
  if (v === null) return '—'
  return v >= 100 ? `${Math.round(v)} t/s` : `${v.toFixed(1)} t/s`
}

export function LoadedModelsBanner({
  chatHost,
  imageHost,
  models,
  speeds,
  onOpen,
  onUnloadChat,
  onUnloadImage
}: {
  chatHost: ModelHostState
  imageHost: ImageHostState
  models: readonly ModelEntry[]
  speeds: Map<string, ModelSpeedInfo>
  onOpen: (id: string) => void
  onUnloadChat: () => void
  onUnloadImage: () => void
}) {
  const chatActive = Boolean(chatHost.modelId && (chatHost.status === 'ready' || chatHost.status === 'loading'))
  const imageActive = Boolean(imageHost.modelId && (imageHost.status === 'ready' || imageHost.status === 'loading' || imageHost.status === 'generating'))
  if (!chatActive && !imageActive) return null

  const chatModel = chatActive && chatHost.modelId ? models.find((m) => m.id === chatHost.modelId) ?? null : null
  const imageModel = imageActive && imageHost.modelId ? models.find((m) => m.id === imageHost.modelId) ?? null : null
  const chatSpeed = chatHost.modelId ? speeds.get(chatHost.modelId) : undefined

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {chatActive && (
        <div className="flex min-w-0 flex-1 items-center gap-2.5 border border-accent/55 border-l-2 border-l-accent bg-accent/8 px-3 py-2">
          <Cpu className="h-4 w-4 shrink-0 text-accent" />
          <StatusBadge tone={chatHost.status === 'loading' ? 'busy' : 'ok'}>
            {chatHost.status === 'loading' ? 'Loading chat' : 'Chat loaded'}
          </StatusBadge>
          <button
            type="button"
            onClick={() => chatHost.modelId && onOpen(chatHost.modelId)}
            className="min-w-0 truncate font-mono text-[13px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            {chatModel?.name ?? chatHost.modelId}
          </button>
          {chatModel?.info?.sizeLabel && (
            <span className="border border-line/50 px-1.5 py-0.5 font-data text-[10px] text-warn">{chatModel.info.sizeLabel}</span>
          )}
          {chatModel?.quant && (
            <span className="border border-line/50 px-1.5 py-0.5 font-data text-[10px] text-dim">{chatModel.quant}</span>
          )}
          {chatSpeed && (chatSpeed.write !== null || chatSpeed.read !== null) && (
            <span className="hidden items-center gap-1 font-data text-[10.5px] text-secondary-ink md:inline-flex">
              <Gauge className="h-3 w-3" />
              {chatSpeed.write !== null ? `${formatTokRate(chatSpeed.write)} w` : ''}
              {chatSpeed.write !== null && chatSpeed.read !== null ? ' · ' : ''}
              {chatSpeed.read !== null ? `${formatTokRate(chatSpeed.read)} r` : ''}
            </span>
          )}
          {chatHost.status === 'loading' && <SegmentBar value={null} className="w-24 shrink-0" />}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {chatHost.modelId && (
              <Button size="sm" variant="ghost" onClick={() => onOpen(chatHost.modelId!)}>
                Inspect
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={<Power />} onClick={onUnloadChat}>
              Unload
            </Button>
          </span>
        </div>
      )}

      {imageActive && (
        <div className="flex min-w-0 flex-1 items-center gap-2.5 border border-tint-purple/55 border-l-2 border-l-tint-purple bg-tint-purple/8 px-3 py-2">
          <ImageIcon className="h-4 w-4 shrink-0 text-tint-purple" />
          <StatusBadge tone={imageHost.status === 'ready' ? 'ok' : 'busy'}>
            {imageHost.status === 'generating' ? 'Generating' : imageHost.status === 'loading' ? 'Loading image' : 'Image loaded'}
          </StatusBadge>
          <button
            type="button"
            onClick={() => imageHost.modelId && onOpen(imageHost.modelId)}
            className="min-w-0 truncate font-mono text-[13px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            {imageModel?.name ?? imageHost.modelName ?? imageHost.modelId}
          </button>
          {imageModel?.info?.architecture && (
            <span className="border border-line/50 px-1.5 py-0.5 font-data text-[10px] text-dim">{imageModel.info.architecture}</span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {imageHost.modelId && (
              <Button size="sm" variant="ghost" onClick={() => onOpen(imageHost.modelId!)}>
                Inspect
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={<Power />} onClick={onUnloadImage}>
              Unload
            </Button>
          </span>
        </div>
      )}
    </div>
  )
}

export function ModelSpeedFacts({ speed }: { speed?: ModelSpeedInfo }) {
  if (!speed || (speed.write === null && speed.read === null)) return null
  return (
    <div className="flex flex-wrap items-center gap-3 border border-line/50 tone-panel-45 px-3 py-2">
      <div className="flex items-center gap-1.5 font-label text-[10px] font-bold caps-12 text-accent-soft">
        <Gauge className="h-3.5 w-3.5" />
        <span>Measured speed</span>
      </div>
      <FactGrid>
        <Fact label="Best write">{formatTokRate(speed.write)}</Fact>
        <Fact label="Best read">{formatTokRate(speed.read)}</Fact>
        {speed.turns > 0 && <Fact label="Chat turns">{speed.turns}</Fact>}
      </FactGrid>
    </div>
  )
}

export function CompatibleLorasFold({
  model,
  allModels,
  onOpenModel
}: {
  model: ModelEntry
  allModels: readonly ModelEntry[]
  onOpenModel: (id: string) => void
}) {
  const compatible = compatibleLorasFor(model, allModels)
  const isImage = model.info?.kind === 'image'
  const addLora = useImageHost((s) => s.addLora)

  if (model.remote || (model.info?.kind !== 'image' && model.info?.kind !== 'chat')) return null

  return (
    <Fold label={`Compatible ${isImage ? 'Image LoRAs' : 'Text LoRAs & Control Vectors'}`} count={compatible.length}>
      {compatible.length === 0 ? (
        <div className="px-3 py-2 text-[12px] text-faint">
          No compatible {isImage ? 'diffusion LoRAs' : 'GGUF LoRAs or control vectors'} found for this model architecture.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 p-2.5">
          {compatible.map(({ entry, match }) => {
            const triggers = entry.info?.triggers ?? []
            return (
              <div key={entry.id} className="flex flex-wrap items-center gap-2 border border-line/45 tone-well-35 px-2.5 py-2">
                <Layers className="h-3.5 w-3.5 shrink-0 text-tint-amber" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenModel(entry.id)}
                      className="truncate font-mono text-[12px] font-medium text-ink hover:text-accent cursor-pointer"
                    >
                      {entry.name}
                    </button>
                    <span
                      className={cn(
                        'border px-1 py-px font-label text-[9px] caps-5',
                        match === 'exact' ? 'border-ok/50 text-ok' : 'border-line/50 text-faint'
                      )}
                    >
                      {match === 'exact' ? 'arch match' : 'general'}
                    </span>
                    <span className="font-data text-[10px] text-faint">{formatBytes(entry.sizeBytes)}</span>
                  </div>
                  {triggers.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {triggers.slice(0, 6).map((kw) => (
                        <span key={kw} className="inline-flex items-center gap-1 border border-secondary/40 bg-secondary/10 px-1.5 py-px font-ui text-[10px] text-secondary-ink">
                          <Tag className="h-2.5 w-2.5 opacity-70" />
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {isImage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Sparkles />}
                    onClick={() => {
                      addLora(entry.id, 0.8)
                      useApp.getState().setView('image')
                    }}
                  >
                    Use in Image Studio
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Fold>
  )
}

export function LoraTriggerEditor({ model }: { model: ModelEntry }) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const triggers = model.info?.triggers ?? []

  const save = (next: string[]) => {
    void engine('models.loraTriggers.set', { id: model.id, triggers: next })
      .then((saved) => {
        useModels.setState((s) => ({
          list: s.list.map((m) => (m.id === model.id && m.info ? { ...m, info: { ...m.info, triggers: saved } } : m))
        }))
      })
      .catch(failed('Could not save LoRA trigger keywords'))
  }

  const commit = () => {
    const parts = draft
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length) save([...triggers, ...parts])
    setDraft('')
    setAdding(false)
  }

  return (
    <div className="flex flex-col gap-2 border border-line/50 tone-panel-40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[10px] font-bold caps-14 text-accent-soft">Trigger keywords (saved in model facts)</span>
        {!adding && (
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setAdding(true)}>
            Add keyword
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {triggers.length === 0 && !adding && (
          <span className="text-[12px] text-faint">No trigger keywords found in safetensors metadata yet. Add them here to show as clickable chips in Image Studio.</span>
        )}
        {triggers.map((kw) => (
          <span key={kw} className="inline-flex items-center gap-1 border border-secondary/50 bg-secondary/10 pl-2 pr-1 py-0.5 font-ui text-[11px] text-secondary-ink">
            <Tag className="h-3 w-3 opacity-70" />
            <span>{kw}</span>
            <button
              type="button"
              title={`Remove "${kw}"`}
              onClick={() => save(triggers.filter((x) => x !== kw))}
              className="p-0.5 text-faint hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </span>
        ))}
        {adding && (
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              } else if (e.key === 'Escape') {
                setAdding(false)
                setDraft('')
              }
            }}
            onBlur={commit}
            placeholder="keyword1, keyword2…"
            autoFocus
            className="h-7 w-52 font-ui text-[11.5px]"
          />
        )}
      </div>
    </div>
  )
}
