import { useMemo, useState } from 'react'
import {
  Ban,
  Check,
  Copy,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X
} from 'lucide-react'
import type { ImageCompanionRef, ImageLoraSelection, ImagePromptContext } from '@shared/types'
import { BrowsePick, Input, Slider, openMenu, type BrowseOption } from '../ui'
import { LinkTextarea } from '../data/LinkTextarea'
import { AssetMedia } from './AssetMedia'
import { ImageContextSnippets } from './ImageContextSnippets'
import { engine } from '../../lib/ipc'
import { cn } from '../../lib/cn'
import { copyText, failed } from '../../lib/notify'
import { useApp } from '../../store/app'

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasKeyword(prompt: string, keyword: string): boolean {
  const k = keyword.trim()
  if (!k) return false
  return prompt.toLowerCase().includes(k.toLowerCase())
}

function toggleKeyword(prompt: string, keyword: string): string {
  const k = keyword.trim()
  if (!k) return prompt
  const trimmed = prompt.trim()
  if (!trimmed) return k
  if (hasKeyword(trimmed, k)) {
    const stripped = trimmed
      .replace(new RegExp(`(?:^|,\\s*)${escapeRegExp(k)}(?=\\s*,|$)`, 'gi'), '')
      .replace(new RegExp(escapeRegExp(k), 'gi'), '')
      .replace(/\s*,\s*,+/g, ', ')
      .replace(/^\s*,\s*|\s*,\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
    return stripped
  }
  const sep = /[,.;:\n]$/.test(trimmed) ? ' ' : ', '
  return `${trimmed}${sep}${k}`
}

export interface ImagePromptDeckProps {
  prompt: string
  onPromptChange: (next: string) => void
  negativePrompt: string
  onNegativePromptChange: (next: string) => void
  sourceAssetId: string | null
  onPickSource: () => void
  onClearSource: () => void
  context: ImagePromptContext | null
  isLocalModel: boolean
  imageModelName?: string
  loras: ImageCompanionRef[]
  activeLoras: ImageLoraSelection[]
  onAddLora: (id: string, weight?: number) => void
  onLoraWeight: (id: string, weight: number) => void
  onRemoveLora: (id: string) => void
  onClearLoras: () => void
  onLoraTriggersUpdated?: (loraId: string, triggers: string[]) => void
}

export function ImagePromptDeck({
  prompt,
  onPromptChange,
  negativePrompt,
  onNegativePromptChange,
  sourceAssetId,
  onPickSource,
  onClearSource,
  context,
  isLocalModel,
  imageModelName,
  loras,
  activeLoras,
  onAddLora,
  onLoraWeight,
  onRemoveLora,
  onClearLoras,
  onLoraTriggersUpdated
}: ImagePromptDeckProps) {
  const [showNegative, setShowNegative] = useState(() => Boolean(negativePrompt.trim()))
  const [showLoras, setShowLoras] = useState(() => activeLoras.length > 0)
  const [promptExpanded, setPromptExpanded] = useState(false)
  const [negativeExpanded, setNegativeExpanded] = useState(false)
  const [expanding, setExpanding] = useState<'prompt' | 'negative' | null>(null)
  const [undoPrompt, setUndoPrompt] = useState<string | null>(null)
  const [undoNegative, setUndoNegative] = useState<string | null>(null)
  const [addingForLora, setAddingForLora] = useState<string | null>(null)
  const [newKeyword, setNewKeyword] = useState('')

  const loraById = useMemo(() => new Map(loras.map((l) => [l.id, l])), [loras])
  const loraOptions = useMemo<BrowseOption[]>(
    () =>
      loras
        .filter((l) => !activeLoras.some((a) => a.id === l.id))
        .map((l) => ({
          value: l.id,
          label: l.name,
          group: 'Installed LoRAs',
          note: l.triggers?.length ? l.triggers.slice(0, 3).join(', ') : l.path
        })),
    [loras, activeLoras]
  )

  const activeLoraTriggers = useMemo(() => {
    const out: string[] = []
    for (const item of activeLoras) {
      const ref = loraById.get(item.id)
      if (ref?.triggers?.length) out.push(...ref.triggers)
    }
    return out
  }, [activeLoras, loraById])

  const expand = async (mode: 'prompt' | 'negative') => {
    if (expanding) return
    if (mode === 'prompt' && !prompt.trim()) return
    setExpanding(mode)
    try {
      const expanded = await engine('image.expandPrompt', {
        mode,
        prompt,
        negativePrompt,
        loras: activeLoraTriggers.length ? activeLoraTriggers : undefined,
        imageModel: imageModelName
      })
      if (!expanded) return
      if (mode === 'prompt') {
        setUndoPrompt(prompt)
        onPromptChange(expanded)
      } else {
        setShowNegative(true)
        setUndoNegative(negativePrompt)
        onNegativePromptChange(expanded)
      }
    } catch (err) {
      failed(mode === 'prompt' ? 'Could not expand prompt' : 'Could not expand negative prompt')(err)
    } finally {
      setExpanding(null)
    }
  }

  const saveTriggers = (loraId: string, next: string[]) => {
    void engine('models.loraTriggers.set', { id: loraId, triggers: next })
      .then((saved) => onLoraTriggersUpdated?.(loraId, saved))
      .catch(failed('Could not save LoRA keywords'))
  }

  const commitKeyword = (loraId: string, existing: string[]) => {
    const parts = newKeyword
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length) saveTriggers(loraId, [...existing, ...parts])
    setNewKeyword('')
    setAddingForLora(null)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ImageContextSnippets context={context} prompt={prompt} onPromptChange={onPromptChange} />

      {/* POSITIVE PROMPT BOX */}
      <div className="flex flex-col border border-line/70 tone-well-40 focus-within:border-accent/80 transition-colors">
        <div className="flex items-center justify-between gap-1 border-b border-line/30 tone-panel-45 px-2 py-1">
          <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Prompt</span>
          <div className="flex items-center gap-1">
            {undoPrompt !== null && (
              <button
                type="button"
                title="Revert last prompt expansion"
                onClick={() => {
                  onPromptChange(undoPrompt)
                  setUndoPrompt(null)
                }}
                className="flex items-center gap-1 border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps-5 text-dim hover:border-line hover:text-ink cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>Undo</span>
              </button>
            )}
            <button
              type="button"
              disabled={expanding !== null || !prompt.trim()}
              title="Expand prompt using the loaded chat model (keeps @links and LoRA keywords)"
              onClick={() => void expand('prompt')}
              className={cn(
                'flex items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default',
                expanding === 'prompt'
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 text-accent-soft hover:border-accent/60 hover:bg-accent/10 hover:text-accent'
              )}
            >
              {expanding === 'prompt' ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
              <span>Expand</span>
            </button>
            <button
              type="button"
              title={promptExpanded ? 'Collapse prompt height' : 'Expand prompt box'}
              onClick={() => setPromptExpanded((v) => !v)}
              className="flex h-5 w-5 items-center justify-center text-faint hover:text-ink cursor-pointer"
            >
              {promptExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          </div>
        </div>

        <LinkTextarea
          rolls={false}
          value={prompt}
          onValue={(v) => {
            onPromptChange(v)
            if (undoPrompt !== null) setUndoPrompt(null)
          }}
          rows={promptExpanded ? 10 : 4}
          placeholder="Describe the image, or type @page:style @sheet:hero#Appearance…"
          className="border-0 bg-transparent focus:ring-0"
        />

        {/* Attachment & drawer toggles */}
        <div className="flex flex-wrap items-center gap-1 border-t border-line/35 tone-panel-50 px-2 py-1.5">
          <button
            type="button"
            onClick={() => setShowNegative((v) => !v)}
            className={cn(
              'flex items-center gap-1 border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
              showNegative || negativePrompt.trim()
                ? 'border-accent/60 bg-accent/15 text-accent'
                : 'border-line/40 text-dim hover:text-ink'
            )}
          >
            <Ban className="h-2.5 w-2.5" />
            <span>Negative</span>
          </button>

          {sourceAssetId ? (
            <div className="flex items-center gap-1 border border-accent/60 bg-accent/15 pl-0.5 pr-1.5 py-0.5 text-[10px] text-accent">
              <div className="h-4 w-4 overflow-hidden border border-line/50">
                <AssetMedia id={sourceAssetId} className="h-full w-full object-cover" />
              </div>
              <button type="button" onClick={onPickSource} className="font-label text-[9.5px] font-bold caps-5 hover:underline cursor-pointer">
                Edit Ref
              </button>
              <button type="button" onClick={onClearSource} className="hover:text-ink cursor-pointer" title="Clear reference image">
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onPickSource}
              className="flex items-center gap-1 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5 text-dim hover:border-line hover:text-ink transition-colors cursor-pointer"
            >
              <ImageIcon className="h-2.5 w-2.5" />
              <span>Ref / Edit</span>
            </button>
          )}

          {isLocalModel && (
            <button
              type="button"
              onClick={() => setShowLoras((v) => !v)}
              className={cn(
                'flex items-center gap-1 border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                showLoras || activeLoras.length > 0
                  ? 'border-secondary-ink/70 bg-secondary/15 text-secondary-ink'
                  : 'border-line/40 text-dim hover:text-ink'
              )}
            >
              <Layers className="h-2.5 w-2.5" />
              <span>LoRAs{activeLoras.length ? ` (${activeLoras.length})` : ''}</span>
            </button>
          )}

          {prompt.trim() && (
            <button
              type="button"
              title="Clear prompt"
              onClick={() => onPromptChange('')}
              className="ml-auto p-0.5 text-faint hover:text-alert cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* NEGATIVE PROMPT DRAWER (supports @links + expand height + AI expand) */}
      {showNegative && (
        <div className="flex flex-col border border-line/60 tone-well-40 focus-within:border-accent/70 transition-colors">
          <div className="flex items-center justify-between gap-1 border-b border-line/30 tone-panel-45 px-2 py-1">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Negative prompt</span>
            <div className="flex items-center gap-1">
              {undoNegative !== null && (
                <button
                  type="button"
                  title="Revert last negative prompt expansion"
                  onClick={() => {
                    onNegativePromptChange(undoNegative)
                    setUndoNegative(null)
                  }}
                  className="flex items-center gap-1 border border-line/40 px-1.5 py-0.5 font-label text-[9px] caps-5 text-dim hover:border-line hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Undo</span>
                </button>
              )}
              <button
                type="button"
                disabled={expanding !== null}
                title="Generate or refine negative prompt using the loaded chat model"
                onClick={() => void expand('negative')}
                className={cn(
                  'flex items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default',
                  expanding === 'negative'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 text-accent-soft hover:border-accent/60 hover:bg-accent/10 hover:text-accent'
                )}
              >
                {expanding === 'negative' ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
                <span>Expand</span>
              </button>
              <button
                type="button"
                title={negativeExpanded ? 'Collapse negative prompt' : 'Expand negative prompt box'}
                onClick={() => setNegativeExpanded((v) => !v)}
                className="flex h-5 w-5 items-center justify-center text-faint hover:text-ink cursor-pointer"
              >
                {negativeExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
              </button>
              {negativePrompt.trim() && (
                <button
                  type="button"
                  title="Clear negative prompt"
                  onClick={() => onNegativePromptChange('')}
                  className="flex h-5 w-5 items-center justify-center text-faint hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <LinkTextarea
            rolls={false}
            value={negativePrompt}
            onValue={(v) => {
              onNegativePromptChange(v)
              if (undoNegative !== null) setUndoNegative(null)
            }}
            rows={negativeExpanded ? 6 : 2}
            placeholder="Elements to avoid, or @page:negatives…"
            className="border-0 bg-transparent text-[12px] focus:ring-0"
          />
        </div>
      )}

      {/* LORA ADAPTERS + CLICKABLE TRIGGER KEYWORD CHIPS */}
      {showLoras && isLocalModel && (
        <div className="flex flex-col gap-2 border border-line/50 tone-well-40 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-secondary-ink">LoRA Adapters</span>
            {activeLoras.length > 0 && (
              <button type="button" onClick={onClearLoras} className="font-label text-[9.5px] caps-5 text-faint hover:text-alert cursor-pointer">
                Clear all
              </button>
            )}
          </div>
          {loras.length === 0 ? (
            <div className="flex items-center justify-between text-[11px] text-faint">
              <span>No LoRAs installed yet.</span>
              <button type="button" onClick={() => useApp.getState().setView('models')} className="text-accent hover:underline cursor-pointer">
                Open Models
              </button>
            </div>
          ) : (
            <>
              {loraOptions.length > 0 && (
                <BrowsePick
                  value={null}
                  options={loraOptions}
                  placeholder="Add a LoRA…"
                  onChange={(id) => id && onAddLora(id, 0.8)}
                  className="w-full"
                />
              )}
              {activeLoras.map((item) => {
                const ref = loraById.get(item.id)
                const triggers = ref?.triggers ?? []
                return (
                  <div key={item.id} className="flex flex-col gap-1.5 border border-line/40 tone-panel-60 px-2 py-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[11.5px] font-semibold text-ink">{ref?.name ?? item.id}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-data text-[10.5px] text-accent">{item.weight.toFixed(2)}</span>
                        <button type="button" onClick={() => onRemoveLora(item.id)} className="text-faint hover:text-alert cursor-pointer" title="Remove LoRA">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <Slider value={item.weight} min={-2} max={2} step={0.05} onChange={(w) => onLoraWeight(item.id, w)} />

                    {/* Clickable LoRA Trigger Keyword Link Chips */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {triggers.map((kw) => {
                        const active = hasKeyword(prompt, kw)
                        return (
                          <button
                            key={kw}
                            type="button"
                            title={active ? `In prompt — click to remove "${kw}"` : `Click to insert "${kw}" into prompt · Right-click for options`}
                            onClick={() => onPromptChange(toggleKeyword(prompt, kw))}
                            onContextMenu={(e) =>
                              openMenu(e, kw, [
                                {
                                  label: active ? 'Remove from prompt' : 'Add to prompt',
                                  icon: active ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-accent" />,
                                  onSelect: () => onPromptChange(toggleKeyword(prompt, kw))
                                },
                                {
                                  label: 'Copy keyword',
                                  icon: <Copy className="h-3.5 w-3.5" />,
                                  onSelect: () => void copyText(kw, 'Keyword copied')
                                },
                                { label: '', separator: true },
                                {
                                  label: 'Remove from LoRA facts',
                                  icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
                                  danger: true,
                                  onSelect: () => saveTriggers(item.id, triggers.filter((x) => x !== kw))
                                }
                              ])
                            }
                            className={cn(
                              'inline-flex max-w-[14rem] items-center gap-1 border px-1.5 py-0.5 font-ui text-[10.5px] transition-colors cursor-pointer',
                              active
                                ? 'border-accent/70 bg-accent/15 text-accent'
                                : 'border-secondary/45 bg-secondary/10 text-secondary-ink hover:border-secondary'
                            )}
                          >
                            {active ? <Check className="h-2.5 w-2.5 shrink-0" /> : <Tag className="h-2.5 w-2.5 shrink-0 opacity-70" />}
                            <span className="truncate">{kw}</span>
                          </button>
                        )
                      })}

                      {addingForLora === item.id ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={newKeyword}
                            onChange={(e) => setNewKeyword(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                commitKeyword(item.id, triggers)
                              } else if (e.key === 'Escape') {
                                setAddingForLora(null)
                                setNewKeyword('')
                              }
                            }}
                            onBlur={() => commitKeyword(item.id, triggers)}
                            placeholder="keyword, …"
                            autoFocus
                            className="h-6 w-28 px-1.5 font-ui text-[10.5px]"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Save trigger keyword(s) onto this LoRA's model facts"
                          onClick={() => {
                            setAddingForLora(item.id)
                            setNewKeyword('')
                          }}
                          className="inline-flex items-center gap-0.5 border border-dashed border-line/60 px-1.5 py-0.5 font-label text-[9px] caps-5 text-faint hover:border-accent/60 hover:text-accent cursor-pointer"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>{triggers.length ? 'Keyword' : 'Add keyword'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}
    </div>
  )
}
