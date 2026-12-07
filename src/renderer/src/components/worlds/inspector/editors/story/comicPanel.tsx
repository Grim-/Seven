import { useMemo, useState } from 'react'
import { Cloud, ImagePlus, MessageCircle, MessageSquareText, Plus, Trash2, X, Zap } from 'lucide-react'
import type { ComicBubbleStyle, ComicLayoutKind, StoryComicPanel } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { SfxStrip } from '../../../../shell/SfxStrip'
import { Segmented } from '../../../../ui'
import { registerNodeInspector } from '../../registry'
import { Field, TXT } from '../../shared'
import { StoryLinkInput, StoryMarkdownInput } from '../../StoryLinkInput'

const LAYOUTS: readonly { id: ComicLayoutKind; label: string; targetCount: number; gridClass: string }[] = [
  { id: 'split_2', label: '2-Split', targetCount: 2, gridClass: 'grid-cols-2 grid-rows-1' },
  { id: 'strip_3', label: '3-Strip', targetCount: 3, gridClass: 'grid-cols-3 grid-rows-1' },
  { id: 'splash_3', label: 'Splash + 2', targetCount: 3, gridClass: 'grid-cols-2 grid-rows-2' },
  { id: 'manga_4', label: '4-Grid', targetCount: 4, gridClass: 'grid-cols-2 grid-rows-2' },
  { id: 'tall_2', label: '2-Stack', targetCount: 2, gridClass: 'grid-cols-1 grid-rows-2' }
]

const BUBBLE_STYLES: readonly { id: ComicBubbleStyle; label: string; icon: React.ReactNode }[] = [
  { id: 'speech', label: 'Speech', icon: <MessageCircle className="h-3 w-3" /> },
  { id: 'shout', label: 'Shout', icon: <Zap className="h-3 w-3" /> },
  { id: 'thought', label: 'Thought', icon: <Cloud className="h-3 w-3" /> },
  { id: 'narration', label: 'Box', icon: <MessageSquareText className="h-3 w-3" /> },
  { id: 'none', label: 'None', icon: <X className="h-3 w-3" /> }
]

const SFX_STAMPS = ['SLASH!', 'BOOM!', 'CRACK!', 'WHOOSH!', 'GASP!', 'BAM!']

registerNodeInspector('comic_panel', function ComicPanelEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  const layout: ComicLayoutKind = d.comicLayout ?? 'strip_3'
  const panels: StoryComicPanel[] = useMemo(
    () => (d.comicPanels?.length ? d.comicPanels : [{ id: 'p1', bubbleStyle: 'narration', text: '' }]),
    [d.comicPanels]
  )
  const [activeIdx, setActiveIdx] = useState(0)
  const safeIdx = Math.min(activeIdx, Math.max(0, panels.length - 1))
  const activePanel = panels[safeIdx]

  const setPanels = (next: StoryComicPanel[]) => {
    onPatchData({ comicPanels: next.length ? next : [{ id: 'p1', bubbleStyle: 'speech', text: '' }] })
  }

  const patchPanel = (idx: number, patch: Partial<StoryComicPanel>) => {
    setPanels(panels.map((p, i) => (i === idx ? { ...p, ...patch } : p)))
  }

  const pickLayout = (nextLayout: ComicLayoutKind) => {
    const meta = LAYOUTS.find((l) => l.id === nextLayout)
    const desired = meta?.targetCount ?? 3
    let next = [...panels]
    while (next.length < desired) {
      next.push({ id: `p_${Date.now().toString(36)}_${next.length + 1}`, bubbleStyle: 'speech', text: '' })
    }
    onPatchData({ comicLayout: nextLayout, comicPanels: next })
  }

  const activeLayoutMeta = LAYOUTS.find((l) => l.id === layout) ?? LAYOUTS[1]

  return (
    <div className="flex flex-col gap-3">
      {/* Top Row: Visual Layout Selector + Reveal Mode */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Field label="Comic Page Layout">
          <div className="flex flex-wrap gap-1">
            {LAYOUTS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => pickLayout(l.id)}
                className={cn(
                  'border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
                  layout === l.id
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Reveal">
          <Segmented
            value={d.revealMode ?? 'sequential'}
            options={[
              { value: 'sequential', label: 'Panel by Panel' },
              { value: 'all', label: 'Full Page' }
            ]}
            onChange={(revealMode) => onPatchData({ revealMode })}
          />
        </Field>
      </div>

      {/* INTERACTIVE VISUAL COMIC PAGE GRID — Click any panel to edit it directly! */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
            Click a Panel to Direct ({panels.length})
          </span>
          <button
            type="button"
            onClick={() => {
              const next = [...panels, { id: `p_${Date.now().toString(36)}`, bubbleStyle: 'speech' as const, text: '' }]
              setPanels(next)
              setActiveIdx(next.length - 1)
            }}
            className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Panel
          </button>
        </div>

        <div className={cn('grid h-44 gap-2 border border-line/50 bg-bg p-2', activeLayoutMeta.gridClass)}>
          {panels.map((p, idx) => {
            const isSelected = idx === safeIdx
            const span = layout === 'splash_3' && idx === 0 ? 'row-span-2' : ''
            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setActiveIdx(idx)
                  }
                }}
                className={cn(
                  'group/pan relative overflow-hidden border-2 transition-all cursor-pointer',
                  span,
                  isSelected
                    ? 'border-accent ring-1 ring-accent/50'
                    : 'border-line/55 tone-well-70 hover:border-line'
                )}
              >
                {p.image ? (
                  <AssetMedia id={p.image} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-panel/60 to-bg text-faint">
                    <ImagePlus className="h-4 w-4 opacity-50" />
                  </div>
                )}

                <span className="absolute left-1 top-1 border border-line/60 tone-panel-90 px-1 font-data text-[9px] font-bold text-accent">
                  #{idx + 1}
                </span>

                {p.sfxStamp && (
                  <span className="pointer-events-none absolute right-1 top-1 -rotate-6 bg-accent px-1 font-display text-[9px] font-black uppercase text-on-accent">
                    {p.sfxStamp}
                  </span>
                )}

                {p.text && (
                  <div className="pointer-events-none absolute inset-x-1 bottom-1 truncate border border-line/60 tone-panel-90 px-1.5 py-0.5 font-ui text-[9px] text-ink">
                    {p.text}
                  </div>
                )}

                {/* Quick 1-click Art button right on panel hover */}
                <button
                  type="button"
                  title="Pick or generate panel art"
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveIdx(idx)
                    openArtMenu(e, {
                      title: `Panel #${idx + 1} — ${node.title}`,
                      prompt: p.text || p.sfxStamp || `${boardTitle} comic panel ${idx + 1}`,
                      currentImage: p.image || null,
                      onPicked: (assetId) => patchPanel(idx, { image: assetId || undefined })
                    })
                  }}
                  className="absolute bottom-1 right-1 flex h-5 items-center gap-0.5 border border-line/60 tone-panel-95 px-1.5 font-ui text-[9px] font-semibold text-accent opacity-0 transition-opacity group-hover/pan:opacity-100 cursor-pointer"
                >
                  <ImagePlus className="h-2.5 w-2.5" /> Art
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Active Panel Inspector */}
      {activePanel && (
        <div className="flex flex-col gap-2 border border-accent/45 tone-well-50 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
              Panel #{safeIdx + 1}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) =>
                  openArtMenu(e, {
                    title: `Panel #${safeIdx + 1} Art`,
                    prompt: activePanel.text || activePanel.sfxStamp || `${boardTitle} comic panel`,
                    currentImage: activePanel.image || null,
                    onPicked: (assetId) => patchPanel(safeIdx, { image: assetId || undefined })
                  })
                }
                className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-accent hover:border-accent cursor-pointer"
              >
                <ImagePlus className="h-3 w-3" />
                {activePanel.image ? 'Change Art' : 'Pick Art'}
              </button>
              {activePanel.image && (
                <button
                  type="button"
                  title="Clear panel art"
                  onClick={() => patchPanel(safeIdx, { image: undefined })}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {panels.length > 1 && (
                <button
                  type="button"
                  title="Delete panel"
                  onClick={() => {
                    const next = panels.filter((_, i) => i !== safeIdx)
                    setPanels(next)
                    setActiveIdx(Math.max(0, safeIdx - 1))
                  }}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <Field label="Bubble Style">
              <div className="inline-flex border border-line/50">
                {BUBBLE_STYLES.map((bs) => (
                  <button
                    key={bs.id}
                    type="button"
                    onClick={() => patchPanel(safeIdx, { bubbleStyle: bs.id })}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 px-2 font-ui text-[10px] font-semibold cursor-pointer',
                      (activePanel.bubbleStyle ?? 'speech') === bs.id
                        ? 'bg-accent text-on-accent'
                        : 'tone-panel-80 text-dim hover:text-ink'
                    )}
                  >
                    {bs.icon}
                    <span>{bs.label}</span>
                  </button>
                ))}
              </div>
            </Field>
            <div className="min-w-[120px] flex-1">
              <Field label="Speaker" hint="optional">
                <StoryLinkInput
                  value={activePanel.speaker ?? ''}
                  onValue={(next) => patchPanel(safeIdx, { speaker: next || undefined })}
                  placeholder="Name or {{var}}…"
                />
              </Field>
            </div>
          </div>

          <Field label="Speech / Caption Text" hint="supports @links & {{var}}">
            <StoryMarkdownInput
              compact
              value={activePanel.text ?? ''}
              onValue={(next) => patchPanel(safeIdx, { text: next || undefined })}
              placeholder="Dialogue, shout, or comic caption…"
              className={TXT}
            />
          </Field>

          {/* Comic SFX Onomatopoeia Stamp + Quick Presets */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <div className="w-36">
                <Field label="SFX Stamp">
                  <StoryLinkInput
                    value={activePanel.sfxStamp ?? ''}
                    onValue={(next) => patchPanel(safeIdx, { sfxStamp: next || undefined })}
                    placeholder="SLASH!"
                    className="font-display font-bold uppercase"
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-1 pt-3.5">
                {SFX_STAMPS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => patchPanel(safeIdx, { sfxStamp: activePanel.sfxStamp === st ? undefined : st })}
                    className={cn(
                      'border px-1.5 py-0.5 font-display text-[9.5px] font-bold uppercase cursor-pointer',
                      activePanel.sfxStamp === st
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Field label="Panel Reveal Sound" hint="plays when panel pops in">
            <SfxStrip sfx={activePanel.sfx} onChange={(sfx) => patchPanel(safeIdx, { sfx })} />
          </Field>
        </div>
      )}
    </div>
  )
})
