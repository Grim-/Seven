import { useMemo, useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Heading,
  ImagePlus,
  RotateCcw,
  Shapes,
  SquareDashedBottom,
  Layers,
  MousePointerClick,
  Move,
  Palette,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Type,
  X
} from 'lucide-react'
import {
  createDefaultStageProp,
  DEFAULT_STAGE_PROP_SVG,
  type Storyboard,
  type StageProp,
  type StagePropCueAnim,
  type StagePropEnterAnim,
  type StagePropHoverEffect,
  type StagePropIdleAnim,
  type StagePropInteraction,
  type StagePropInteractionMode,
  type StagePropTextFormat,
  type StagePropTextStyle,
  type StagePropZBand,
  type StageTextAlign,
  type StageTextLayout
} from '@shared/game/storyboards'
import { visualEffectsByGroup } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { BrowsePick, type BrowseOption } from '../../ui'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../../play/stageVisuals'
import { VfxPicker } from '../../vfx/VfxPicker'
import { SfxStrip } from '../../shell/SfxStrip'
import { DialogueBoxStyleEditor } from './DialogueBoxStyleEditor'
import { NumCell, STYLE_FONTS, STYLE_LABEL_CLS, STYLE_WEIGHTS, styleChipCls, ToneSwatches } from './styleControls'
import { StoryLinkInput } from './StoryLinkInput'
import { OutputSendRow } from './OutputDataFields'

const Z_BANDS: readonly { value: StagePropZBand; label: string }[] = [
  { value: 'behind_cast', label: 'Behind Cast' },
  { value: 'over_cast', label: 'Over Cast' },
  { value: 'over_ui', label: 'Over UI' }
]

const PROP_TEXT_STYLES: readonly { value: StagePropTextStyle; label: string }[] = [
  { value: 'plain', label: 'Plain (No Box)' },
  { value: 'signpost', label: 'Signpost' },
  { value: 'comic_shout', label: 'Comic' },
  { value: 'plaque', label: 'Plaque' },
  { value: 'floating', label: 'Floating' },
  { value: 'handwritten', label: 'Note' }
]

const FONTS = STYLE_FONTS
const WEIGHTS = STYLE_WEIGHTS
const LABEL_CLS = STYLE_LABEL_CLS
const chipCls = styleChipCls

/** Starter vector shapes drawn in `currentColor` so the prop's color tone recolors them. */
const SVG_SHAPES: readonly { id: string; label: string; svg: string }[] = [
  { id: 'star', label: 'Star', svg: DEFAULT_STAGE_PROP_SVG },
  {
    id: 'arrow',
    label: 'Arrow',
    svg: '<svg viewBox="0 0 100 60" xmlns="http://www.w3.org/2000/svg"><path d="M4 22 H62 V6 L96 30 L62 54 V38 H4 Z" fill="currentColor"/></svg>'
  },
  {
    id: 'ring',
    label: 'Ring',
    svg: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="8"/></svg>'
  },
  {
    id: 'burst',
    label: 'Burst',
    svg: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 2 L58 30 L84 14 L70 40 L98 50 L70 60 L84 86 L58 70 L50 98 L42 70 L16 86 L30 60 L2 50 L30 40 L16 14 L42 30 Z" fill="currentColor"/></svg>'
  },
  {
    id: 'heart',
    label: 'Heart',
    svg: '<svg viewBox="0 0 100 90" xmlns="http://www.w3.org/2000/svg"><path d="M50 86 C20 62 4 46 4 26 C4 12 15 4 27 4 C37 4 45 10 50 19 C55 10 63 4 73 4 C85 4 96 12 96 26 C96 46 80 62 50 86 Z" fill="currentColor"/></svg>'
  },
  {
    id: 'frame',
    label: 'Frame',
    svg: '<svg viewBox="0 0 160 60" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="152" height="52" fill="none" stroke="currentColor" stroke-width="3"/><rect x="10" y="10" width="140" height="40" fill="none" stroke="currentColor" stroke-width="1"/></svg>'
  }
]

const ENTER_ANIMS: readonly { value: StagePropEnterAnim; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'pop', label: 'Pop' },
  { value: 'drop', label: 'Drop' },
  { value: 'fade', label: 'Fade' },
  { value: 'slam', label: 'Slam' },
  { value: 'slide_left', label: 'Slide L' },
  { value: 'slide_right', label: 'Slide R' },
  { value: 'slide_up', label: 'Slide Up' }
]

const IDLE_ANIMS: readonly { value: StagePropIdleAnim; label: string }[] = [
  { value: 'none', label: 'Still' },
  { value: 'float', label: 'Float' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'sway', label: 'Sway' },
  { value: 'wobble', label: 'Wobble' }
]

const CUE_ANIMS: readonly { value: StagePropCueAnim; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'shake_light', label: 'Shake' },
  { value: 'shake_heavy', label: 'Heavy Shake' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'spin', label: 'Spin' },
  { value: 'flash', label: 'Flash' },
  { value: 'splat', label: 'Splat' }
]

const HOVER_EFFECTS: readonly { value: StagePropHoverEffect; label: string }[] = [
  { value: 'lift', label: 'Lift' },
  { value: 'glow', label: 'Glow' },
  { value: 'wobble', label: 'Wobble' },
  { value: 'none', label: 'None' }
]

const INTERACTION_MODES: readonly { value: 'none' | StagePropInteractionMode; label: string }[] = [
  { value: 'none', label: 'Static' },
  { value: 'branch', label: 'Branch Choice' },
  { value: 'trigger_fx', label: 'FX Click' },
  { value: 'agent_action', label: 'Send to DM' },
  { value: 'run_storyboard', label: 'Run Storyboard' }
]

/** The selected prop's settings, one concern per tab, so nothing needs scrolling up and down to find. */
type PropTab = 'click' | 'place' | 'look' | 'motion'

const PROP_TABS: readonly { value: PropTab; label: string; icon: typeof AlignLeft }[] = [
  { value: 'click', label: 'Click & Output', icon: MousePointerClick },
  { value: 'place', label: 'Position', icon: Move },
  { value: 'look', label: 'Look', icon: Palette },
  { value: 'motion', label: 'Motion & VFX', icon: Sparkles }
]

const ALIGN_OPTS: readonly { value: StageTextAlign; icon: typeof AlignLeft; title: string }[] = [
  { value: 'left', icon: AlignLeft, title: 'Align left' },
  { value: 'center', icon: AlignCenter, title: 'Align center' },
  { value: 'right', icon: AlignRight, title: 'Align right' }
]

export function StagePropsEditorPanel({
  titleContext,
  props,
  inheritedProps = [],
  removedPropIds = [],
  textLayout,
  showTextLayout = true,
  selectedPropId: controlledSelectedId,
  onSelectProp,
  onChangeProps,
  onToggleRemoveInherited,
  onCueInheritedProp,
  onChangeTextLayout,
  onPreviewCue
}: {
  titleContext: string
  props: readonly StageProp[]
  /** Props active from earlier lines in this Beat (VN Director line scope) that can be cued/shaken or dismissed here. */
  inheritedProps?: readonly StageProp[]
  removedPropIds?: readonly string[]
  textLayout?: StageTextLayout | null
  showTextLayout?: boolean
  selectedPropId?: string | null
  onSelectProp?: (id: string | null) => void
  onChangeProps: (next: StageProp[]) => void
  onToggleRemoveInherited?: (propId: string) => void
  onCueInheritedProp?: (prop: StageProp, cueAnim: StagePropCueAnim) => void
  onChangeTextLayout?: (next: StageTextLayout | undefined) => void
  onPreviewCue?: () => void
}) {
  const [internalSel, setInternalSel] = useState<string | null>(props[0]?.id ?? null)
  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSel
  const setSelectedId = (id: string | null) => {
    setInternalSel(id)
    onSelectProp?.(id)
  }

  const impactDefs = visualEffectsByGroup('impact')
  const storyboards =
    useLive<Storyboard[]>(
      () => engine('storyboards.list', { world: '' }).catch(() => []),
      'storyboards.changed',
      []
    ) ?? []
  const storyboardOptions = useMemo<BrowseOption[]>(
    () =>
      storyboards.map((b) => ({
        value: b.id,
        label: b.title || b.id,
        group: b.worldId ? `World: ${b.worldId}` : 'Storyboards',
        note: `${b.nodes.length} nodes`
      })),
    [storyboards]
  )
  const selectedProp = props.find((p) => p.id === selectedId) ?? props[0] ?? null
  const [tabPick, setTab] = useState<PropTab>('click')
  const hasLook = selectedProp?.kind === 'text' || selectedProp?.kind === 'svg'
  const tab: PropTab = tabPick === 'look' && !hasLook ? 'place' : tabPick

  const patchFormat = (prop: StageProp, patch: Partial<StagePropTextFormat>) => {
    const merged: Record<string, unknown> = { ...(prop.format ?? {}), ...patch }
    for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
    patchProp(prop.id, { format: Object.keys(merged).length ? (merged as StagePropTextFormat) : undefined })
  }

  const addProp = (preset: 'image' | 'text' | 'choice_image' | 'title' | 'svg' | 'hotspot') => {
    const offset = (props.length % 5) * 6
    const created = createDefaultStageProp(preset, {
      x: Math.min(82, 26 + offset * 2),
      y: Math.min(72, 34 + (props.length % 3) * 10)
    })
    onChangeProps([...props, created])
    setSelectedId(created.id)
  }

  const patchProp = (id: string, patch: Partial<StageProp>) => {
    onChangeProps(props.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  const patchInteraction = (id: string, mode: 'none' | StagePropInteractionMode, patch?: Partial<StagePropInteraction>) => {
    const target = props.find((p) => p.id === id)
    if (!target) return
    if (mode === 'none') {
      patchProp(id, { interaction: undefined })
      return
    }
    const base: StagePropInteraction = target.interaction ?? {
      mode,
      hoverCaption: target.label || 'Interact',
      hoverEffect: 'lift',
      ...(mode === 'trigger_fx' ? { clickAnim: 'shake_heavy', stayOnStage: true } : {})
    }
    patchProp(id, { interaction: { ...base, mode, ...patch } })
  }

  const deleteProp = (id: string) => {
    const next = props.filter((p) => p.id !== id)
    onChangeProps(next)
    if (selectedId === id) setSelectedId(next[0]?.id ?? null)
  }

  const ownIds = new Set(props.map((p) => p.id))
  const pureInherited = inheritedProps.filter((p) => !ownIds.has(p.id))

  return (
    <div className="flex flex-col gap-3">
      {/* SECTION 1: DIALOGUE / TEXT BOX PLACEMENT */}
      {showTextLayout && onChangeTextLayout && (
        <div className="border border-line/45 tone-well-50 p-2">
          <DialogueBoxStyleEditor value={textLayout} onChange={onChangeTextLayout} />
        </div>
      )}

      {/* SECTION 2: FREE-PLACED STAGE PROPS & CLICKABLE IMAGE CHOICES */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
            <Layers className="h-3 w-3" /> Stage Props &amp; Clickable Choices ({props.length})
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              title="Add a freeform clickable polygon directly over the backdrop — drag vertices, click '+' on edges to add points, double-click or right-click a vertex to remove"
              onClick={() => addProp('hotspot')}
              className="inline-flex h-6 items-center gap-1 border border-accent/60 bg-accent/12 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <SquareDashedBottom className="h-3 w-3" />
              <span>+ Polygon</span>
            </button>
            <button
              type="button"
              onClick={() => addProp('image')}
              className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5 text-accent" />
              <ImagePlus className="h-3 w-3 text-accent" />
              <span>Image Prop</span>
            </button>
            <button
              type="button"
              onClick={() => addProp('text')}
              className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5 text-accent" />
              <Type className="h-3 w-3 text-accent" />
              <span>Sign / Text</span>
            </button>
            <button
              type="button"
              title="Add standalone scene text (title / location callout) with no box"
              onClick={() => addProp('title')}
              className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5 text-accent" />
              <Heading className="h-3 w-3 text-accent" />
              <span>Scene Title</span>
            </button>
            <button
              type="button"
              title="Add a vector (SVG) shape — recolorable with theme tones"
              onClick={() => addProp('svg')}
              className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5 text-accent" />
              <Shapes className="h-3 w-3 text-accent" />
              <span>SVG Shape</span>
            </button>
            <button
              type="button"
              title="Add an illustrated clickable button/object that creates an output branch port on this node"
              onClick={() => addProp('choice_image')}
              className="inline-flex h-6 items-center gap-1 border border-accent/60 bg-accent/12 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <MousePointerClick className="h-3 w-3" />
              <span>+ Choice Image</span>
            </button>
          </div>
        </div>

        {/* Inherited Beat Props (VN Director line-level quick Shake / Dismiss!) */}
        {pureInherited.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border border-tint-cyan/35 tone-well-50 px-2 py-1.5">
            <span className="font-label text-[9px] font-bold caps-8 text-tint-cyan">On Stage:</span>
            {pureInherited.map((ip) => {
              const dismissed = removedPropIds.includes(ip.id)
              return (
                <div
                  key={ip.id}
                  className={cn(
                    'inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px]',
                    dismissed
                      ? 'border-alert/45 bg-alert/10 text-dim line-through'
                      : 'border-line/50 tone-panel-80 text-ink'
                  )}
                >
                  <span className="max-w-[90px] truncate font-semibold">{ip.label || ip.text || ip.id}</span>
                  {!dismissed && onCueInheritedProp && (
                    <button
                      type="button"
                      title="Cue a heavy shake on this prop on this line"
                      onClick={() => {
                        onCueInheritedProp(ip, 'shake_heavy')
                        onPreviewCue?.()
                      }}
                      className="px-1 font-ui text-[9.5px] font-semibold text-accent hover:underline cursor-pointer"
                    >
                      Shake
                    </button>
                  )}
                  {onToggleRemoveInherited && (
                    <button
                      type="button"
                      title={dismissed ? 'Restore prop on this line' : 'Dismiss prop on this line'}
                      onClick={() => onToggleRemoveInherited(ip.id)}
                      className="text-dim hover:text-alert cursor-pointer"
                    >
                      {dismissed ? <Plus className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Prop Selection Chips */}
        {props.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {props.map((p) => {
              const active = selectedProp?.id === p.id
              return (
                <div
                  key={p.id}
                  className={cn(
                    'inline-flex items-center border transition-colors',
                    active
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="inline-flex h-6 items-center gap-1.5 px-2 font-ui text-[10.5px] font-semibold cursor-pointer"
                  >
                    {p.kind === 'image' && p.image ? (
                      <span className="h-4 w-4 shrink-0 overflow-hidden border border-line/40">
                        <AssetMedia id={p.image} className="h-full w-full object-cover" />
                      </span>
                    ) : p.interaction ? (
                      <MousePointerClick className="h-3 w-3 text-accent" />
                    ) : p.kind === 'text' ? (
                      <Type className="h-3 w-3 text-accent" />
                    ) : p.kind === 'svg' ? (
                      <Shapes className="h-3 w-3 text-accent" />
                    ) : (
                      <ImagePlus className="h-3 w-3 text-dim" />
                    )}
                    <span className="max-w-[110px] truncate">{p.label || p.text || 'Prop'}</span>
                    {p.interaction?.mode === 'branch' && p.interaction.outVar && (
                      <span className="font-data text-[9.5px] text-tint-cyan">→ {p.interaction.outVar}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    title="Delete prop"
                    onClick={() => deleteProp(p.id)}
                    className="px-1 text-dim hover:text-alert cursor-pointer"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Selected Prop Compact Inspector */}
        {selectedProp && (
          <div className="flex flex-col gap-2.5 border border-line/50 tone-panel-60 p-2.5">
            {/* Row 1: Art + Label + Text */}
            <div className="flex items-start gap-2.5">
              {selectedProp.kind === 'image' && (
                <div className="relative h-14 w-14 shrink-0 overflow-hidden border border-line/55 bg-bg">
                  <button
                    type="button"
                    title="Pick or generate prop image"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `Prop — ${selectedProp.label || titleContext}`,
                        prompt: selectedProp.label || selectedProp.text || titleContext,
                        currentImage: selectedProp.image || null,
                        onPicked: (assetId) => patchProp(selectedProp.id, { image: assetId || undefined })
                      })
                    }
                    className="flex h-full w-full items-center justify-center hover:brightness-110 cursor-pointer"
                  >
                    {selectedProp.image ? (
                      <AssetMedia id={selectedProp.image} className="h-full w-full object-contain" />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-accent" />
                    )}
                  </button>
                  {selectedProp.image && (
                    <button
                      type="button"
                      title="Clear image"
                      onClick={() => patchProp(selectedProp.id, { image: undefined })}
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center bg-bg/90 text-dim hover:text-alert cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[9px] caps-8 text-dim">Label</span>
                  <StoryLinkInput
                    value={selectedProp.label ?? ''}
                    onValue={(label) => patchProp(selectedProp.id, { label: label.trim() || undefined })}
                    placeholder="Cake, Signpost, Choice…"
                  />
                </div>
                {selectedProp.kind !== 'svg' && (
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[9px] caps-8 text-dim">
                      {selectedProp.kind === 'text' ? 'Sign / Callout Text' : 'Optional Caption Overlay'}
                    </span>
                    <StoryLinkInput
                      value={selectedProp.text ?? ''}
                      onValue={(text) => patchProp(selectedProp.id, { text: text || undefined })}
                      placeholder={selectedProp.kind === 'text' ? 'Text on stage (supports {{var}})…' : 'Optional label under art…'}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* One concern per tab, right under the prop's name */}
            <div className="flex items-center border-b border-line/40">
              {PROP_TABS.filter((t) => t.value !== 'look' || hasLook).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={cn(
                    '-mb-px inline-flex h-7 items-center gap-1.5 border-b-2 px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                    tab === value ? 'border-accent text-accent' : 'border-transparent text-dim hover:text-ink'
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                  {value === 'click' && selectedProp.interaction && (
                    <span className="h-1.5 w-1.5 bg-accent" title="This prop is clickable" />
                  )}
                </button>
              ))}
            </div>

            {/* SVG content: shape presets + editable markup (sanitized on stage) */}
            {tab === 'look' && selectedProp.kind === 'svg' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className={cn(LABEL_CLS, 'mr-1')}>Shape</span>
                  {SVG_SHAPES.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => patchProp(selectedProp.id, { svg: sh.svg })}
                      className={chipCls(selectedProp.svg === sh.svg)}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={selectedProp.svg ?? ''}
                  onChange={(e) => patchProp(selectedProp.id, { svg: e.target.value || undefined })}
                  spellCheck={false}
                  rows={4}
                  placeholder="Paste SVG markup — use fill/stroke=&quot;currentColor&quot; to follow the color tone…"
                  className="w-full resize-y border border-line/55 tone-well-80 px-2 py-1 font-data text-[10.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
              </div>
            )}

            {/* Typography & box styling (real editable controls layered over the preset) */}
            {tab === 'look' && hasLook && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                    <Type className="h-3 w-3" /> {selectedProp.kind === 'text' ? 'Typography & Box' : 'Color & Box'}
                  </span>
                  {selectedProp.format && (
                    <button
                      type="button"
                      title="Clear custom formatting (back to preset look)"
                      onClick={() => patchProp(selectedProp.id, { format: undefined })}
                      className="inline-flex items-center gap-1 font-ui text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Reset Format
                    </button>
                  )}
                </div>

                {selectedProp.kind === 'text' && (
                  <>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={cn(LABEL_CLS, 'mr-1 w-12')}>Preset</span>
                      {PROP_TEXT_STYLES.map((st) => (
                        <button
                          key={st.value}
                          type="button"
                          onClick={() => patchProp(selectedProp.id, { textStyle: st.value })}
                          className={chipCls((selectedProp.textStyle ?? 'signpost') === st.value)}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={cn(LABEL_CLS, 'mr-1 w-12')}>Font</span>
                      {FONTS.map((f) => (
                        <button
                          key={f.value}
                          type="button"
                          onClick={() =>
                            patchFormat(selectedProp, { font: selectedProp.format?.font === f.value ? undefined : f.value })
                          }
                          className={cn(chipCls(selectedProp.format?.font === f.value), f.cls)}
                        >
                          {f.label}
                        </button>
                      ))}
                      <span className="mx-1 h-4 w-px bg-line/40" />
                      {WEIGHTS.map((w) => (
                        <button
                          key={w.value}
                          type="button"
                          onClick={() =>
                            patchFormat(selectedProp, { weight: selectedProp.format?.weight === w.value ? undefined : w.value })
                          }
                          className={chipCls(selectedProp.format?.weight === w.value)}
                        >
                          {w.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => patchFormat(selectedProp, { italic: selectedProp.format?.italic ? undefined : true })}
                        className={cn(chipCls(Boolean(selectedProp.format?.italic)), 'italic')}
                      >
                        Italic
                      </button>
                      <button
                        type="button"
                        onClick={() => patchFormat(selectedProp, { caps: selectedProp.format?.caps ? undefined : true })}
                        className={chipCls(Boolean(selectedProp.format?.caps))}
                      >
                        CAPS
                      </button>
                      <div className="inline-flex items-center border border-line/45">
                        {ALIGN_OPTS.map(({ value, icon: Icon, title }) => (
                          <button
                            key={value}
                            type="button"
                            title={title}
                            onClick={() =>
                              patchFormat(selectedProp, { align: selectedProp.format?.align === value ? undefined : value })
                            }
                            className={cn(
                              'flex h-6 w-6 items-center justify-center cursor-pointer',
                              selectedProp.format?.align === value ? 'bg-accent/20 text-accent' : 'tone-panel-80 text-dim hover:text-ink'
                            )}
                          >
                            <Icon className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-[3rem_1fr] items-center gap-x-1 gap-y-1.5">
                  <span className={LABEL_CLS}>{selectedProp.kind === 'svg' ? 'Shape' : 'Text'}</span>
                  <ToneSwatches
                    value={selectedProp.format?.tone}
                    onChange={(t) => patchFormat(selectedProp, { tone: t })}
                  />
                  <span className={LABEL_CLS}>Fill</span>
                  <ToneSwatches
                    allowBg
                    value={selectedProp.format?.fillTone}
                    onChange={(fillTone) => patchFormat(selectedProp, { fillTone })}
                  />
                  <span className={LABEL_CLS}>Border</span>
                  <ToneSwatches
                    value={selectedProp.format?.borderTone}
                    onChange={(t) =>
                      patchFormat(selectedProp, { borderTone: t })
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {selectedProp.kind === 'text' && (
                    <NumCell
                      label="Size px"
                      value={selectedProp.format?.sizePx ?? 16}
                      min={8}
                      max={120}
                      onChange={(sizePx) => patchFormat(selectedProp, { sizePx })}
                    />
                  )}
                  <NumCell
                    label="Fill Opacity %"
                    value={Math.round((selectedProp.format?.fillOpacity ?? (selectedProp.format?.fillTone ? 0.85 : 0)) * 100)}
                    min={0}
                    max={100}
                    onChange={(v) => patchFormat(selectedProp, { fillOpacity: v / 100 })}
                  />
                  <NumCell
                    label="Border px"
                    value={selectedProp.format?.borderPx ?? 0}
                    min={0}
                    max={8}
                    onChange={(borderPx) => patchFormat(selectedProp, { borderPx })}
                  />
                  <NumCell
                    label="Padding px"
                    value={selectedProp.format?.padPx ?? 0}
                    min={0}
                    max={48}
                    onChange={(padPx) => patchFormat(selectedProp, { padPx })}
                  />
                  <NumCell
                    label="Corner px"
                    value={selectedProp.format?.radiusPx ?? 0}
                    min={0}
                    max={40}
                    onChange={(radiusPx) => patchFormat(selectedProp, { radiusPx })}
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className={LABEL_CLS}>Shadow</span>
                    <div className="inline-flex gap-0.5">
                      {([
                        ['Preset', undefined],
                        ['On', true],
                        ['Off', false]
                      ] as const).map(([lbl, val]) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => patchFormat(selectedProp, { shadow: val })}
                          className={chipCls(selectedProp.format?.shadow === val)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Position: geometry & layer */}
            {tab === 'place' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <NumCell
                  label="X"
                  unit="%"
                  value={selectedProp.x}
                  min={2}
                  max={98}
                  step={0.5}
                  onChange={(x) => patchProp(selectedProp.id, { x })}
                />
                <NumCell
                  label="Y"
                  unit="%"
                  value={selectedProp.y}
                  min={2}
                  max={98}
                  step={0.5}
                  onChange={(y) => patchProp(selectedProp.id, { y })}
                />
                <NumCell
                  label="Width"
                  unit="%"
                  value={selectedProp.widthPct}
                  min={4}
                  max={95}
                  step={0.5}
                  onChange={(widthPct) => patchProp(selectedProp.id, { widthPct })}
                />
                <NumCell
                  label="Rotate"
                  unit="°"
                  value={selectedProp.rotationDeg ?? 0}
                  min={-180}
                  max={180}
                  defaultValue={0}
                  onChange={(rotationDeg) => patchProp(selectedProp.id, { rotationDeg: rotationDeg || undefined })}
                />
                <NumCell
                  label="Opacity"
                  unit="%"
                  value={Math.round((selectedProp.opacity ?? 1) * 100)}
                  min={5}
                  max={100}
                  defaultValue={100}
                  onChange={(v) => patchProp(selectedProp.id, { opacity: v >= 100 ? undefined : v / 100 })}
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className={LABEL_CLS}>Flip</span>
                  <div className="inline-flex gap-0.5">
                    <button
                      type="button"
                      title="Mirror horizontally"
                      onClick={() => patchProp(selectedProp.id, { flipX: selectedProp.flipX ? undefined : true })}
                      className={cn(chipCls(Boolean(selectedProp.flipX)), 'inline-flex items-center gap-1')}
                    >
                      <FlipHorizontal2 className="h-3 w-3" /> X
                    </button>
                    <button
                      type="button"
                      title="Flip vertically"
                      onClick={() => patchProp(selectedProp.id, { flipY: selectedProp.flipY ? undefined : true })}
                      className={cn(chipCls(Boolean(selectedProp.flipY)), 'inline-flex items-center gap-1')}
                    >
                      <FlipVertical2 className="h-3 w-3" /> Y
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 font-label text-[9px] caps-8 text-dim">Layer</span>
                {Z_BANDS.map((z) => (
                  <button
                    key={z.value}
                    type="button"
                    onClick={() => patchProp(selectedProp.id, { zBand: z.value })}
                    className={cn(
                      'h-6 border px-2 font-ui text-[9.5px] font-semibold cursor-pointer',
                      selectedProp.zBand === z.value
                        ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                        : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            </div>
            )}

            {/* Motion & VFX: when it enters, how it idles, what a cue does, and its looping aura */}
            {tab === 'motion' && (
            <div className="flex flex-col gap-1.5">
              {onPreviewCue && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onPreviewCue}
                    className="inline-flex h-6 items-center gap-1 border border-accent/55 bg-accent/12 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" /> Preview Cue
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 font-label text-[9px] caps-8 text-dim">Enter</span>
                {ENTER_ANIMS.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => {
                      patchProp(selectedProp.id, { enterAnim: a.value === 'none' ? undefined : a.value })
                      onPreviewCue?.()
                    }}
                    className={cn(
                      'h-5 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                      (selectedProp.enterAnim ?? 'none') === a.value
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/40 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {a.label}
                  </button>
                ))}
                {selectedProp.enterAnim && (
                  <div className="ml-1 w-36">
                    <NumCell
                      label="Time"
                      unit="ms"
                      value={selectedProp.enterMs ?? 300}
                      min={80}
                      max={4000}
                      step={10}
                      defaultValue={300}
                      onChange={(enterMs) => patchProp(selectedProp.id, { enterMs: enterMs === 300 ? undefined : enterMs })}
                    />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 font-label text-[9px] caps-8 text-dim">Idle</span>
                {IDLE_ANIMS.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => patchProp(selectedProp.id, { idleAnim: a.value === 'none' ? undefined : a.value })}
                    className={cn(
                      'h-5 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                      (selectedProp.idleAnim ?? 'none') === a.value
                        ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                        : 'border-line/40 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 font-label text-[9px] caps-8 text-dim">Cue</span>
                {CUE_ANIMS.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => {
                      patchProp(selectedProp.id, { cueAnim: a.value === 'none' ? undefined : a.value })
                      onPreviewCue?.()
                    }}
                    className={cn(
                      'h-5 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                      (selectedProp.cueAnim ?? 'none') === a.value
                        ? 'border-accent bg-accent/18 text-accent'
                        : 'border-line/40 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {a.label}
                  </button>
                ))}
                <SfxStrip
                  sfx={selectedProp.cueSfx}
                  onChange={(cueSfx) => patchProp(selectedProp.id, { cueSfx: cueSfx?.length ? cueSfx : undefined })}
                />
              </div>
              {impactDefs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-10 font-label text-[9px] caps-8 text-dim">Impact</span>
                  <button
                    type="button"
                    onClick={() => patchProp(selectedProp.id, { cueEffectId: undefined })}
                    className={chipCls(!selectedProp.cueEffectId)}
                  >
                    None
                  </button>
                  {impactDefs.map((imp) => (
                    <button
                      key={imp.id}
                      type="button"
                      title={imp.description}
                      onClick={() => {
                        patchProp(selectedProp.id, { cueEffectId: imp.id })
                        onPreviewCue?.()
                      }}
                      className={chipCls(selectedProp.cueEffectId === imp.id)}
                    >
                      {imp.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-1 grid grid-cols-1 gap-2 border-t border-line/30 pt-2 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className={LABEL_CLS}>Enter / Cue Burst VFX</span>
                  <VfxPicker
                    value={selectedProp.cueVfxId ?? ''}
                    placeholder="None (e.g. Confetti Burst)"
                    onChange={(cueVfxId) => {
                      patchProp(selectedProp.id, { cueVfxId: cueVfxId || undefined })
                      if (cueVfxId) onPreviewCue?.()
                    }}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className={LABEL_CLS}>Looping Aura VFX</span>
                  <VfxPicker
                    value={selectedProp.vfxPrefabId ?? ''}
                    placeholder="None (e.g. Torch Flame)"
                    onChange={(vfxPrefabId) => patchProp(selectedProp.id, { vfxPrefabId: vfxPrefabId || undefined })}
                  />
                </div>
                <NumCell
                  label="VFX Scale ×"
                  value={selectedProp.vfxScale ?? 1}
                  min={0.2}
                  max={4}
                  step={0.05}
                  onChange={(v) => patchProp(selectedProp.id, { vfxScale: v === 1 ? undefined : v })}
                />
                <NumCell
                  label="VFX Intensity ×"
                  value={selectedProp.vfxIntensity ?? 1}
                  min={0.1}
                  max={2}
                  step={0.05}
                  onChange={(v) => patchProp(selectedProp.id, { vfxIntensity: v === 1 ? undefined : v })}
                />
              </div>
            </div>
            )}

            {/* Click & Output: what clicking does, what it sends and into which variable, then its feedback */}
            {tab === 'click' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={LABEL_CLS}>On click</span>
                <div className="inline-flex items-center gap-0.5">
                  {INTERACTION_MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => patchInteraction(selectedProp.id, m.value)}
                      className={cn(
                        'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                        (selectedProp.interaction?.mode ?? 'none') === m.value
                          ? 'border-accent bg-accent/18 text-accent'
                          : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {!selectedProp.interaction && (
                <p className="text-[10.5px] text-faint">
                  Static props just sit on the stage. Pick Branch Choice to give this node an output wire for it, with a value
                  sent into a variable.
                </p>
              )}

              {selectedProp.interaction && (
                <div className="flex flex-col gap-2 border border-accent/30 tone-well-50 p-2">
                  {selectedProp.interaction.mode === 'branch' && (
                    <OutputSendRow
                      value={selectedProp.interaction.outValue}
                      outVar={selectedProp.interaction.outVar}
                      fallback={selectedProp.label || selectedProp.interaction.hoverCaption || 'this prop'}
                      onChange={(patch) => patchInteraction(selectedProp.id, 'branch', patch)}
                    />
                  )}

                  {selectedProp.interaction.mode === 'run_storyboard' && (
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[9px] caps-8 text-dim">Storyboard to Run (returns to this Chat)</span>
                      <BrowsePick
                        value={selectedProp.interaction.storyboardId ?? null}
                        options={storyboardOptions}
                        placeholder="Pick a storyboard…"
                        onChange={(storyboardId) =>
                          patchInteraction(selectedProp.id, 'run_storyboard', {
                            storyboardId: storyboardId || undefined
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedProp.interaction.mode === 'agent_action' && (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-[9px] caps-8 text-dim">Action Sent to Agent / DM</span>
                      <StoryLinkInput
                        value={selectedProp.interaction.actionText ?? ''}
                        onValue={(actionText) =>
                          patchInteraction(selectedProp.id, 'agent_action', {
                            actionText: actionText || undefined
                          })
                        }
                        placeholder="e.g. Player pokes the suspicious cake…"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-[9px] caps-8 text-dim">Hover Caption</span>
                      <StoryLinkInput
                        value={selectedProp.interaction.hoverCaption ?? ''}
                        onValue={(hoverCaption) =>
                          patchInteraction(selectedProp.id, selectedProp.interaction!.mode, {
                            hoverCaption: hoverCaption.trim() || undefined
                          })
                        }
                        placeholder="Label shown on hover…"
                      />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-[9px] caps-8 text-dim">Hover Effect &amp; Click FX</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {HOVER_EFFECTS.map((he) => (
                          <button
                            key={he.value}
                            type="button"
                            onClick={() =>
                              patchInteraction(selectedProp.id, selectedProp.interaction!.mode, { hoverEffect: he.value })
                            }
                            className={cn(
                              'h-6 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                              (selectedProp.interaction?.hoverEffect ?? 'lift') === he.value
                                ? 'border-accent bg-accent/15 text-accent'
                                : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                            )}
                          >
                            {he.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="font-label text-[9px] caps-8 text-dim">Click Anim</span>
                      {(['none', 'shake_heavy', 'bounce', 'splat', 'flash'] as const).map((ca) => (
                        <button
                          key={ca}
                          type="button"
                          onClick={() =>
                            patchInteraction(selectedProp.id, selectedProp.interaction!.mode, {
                              clickAnim: ca === 'none' ? undefined : ca
                            })
                          }
                          className={cn(
                            'h-5 border px-1.5 font-ui text-[9px] font-semibold cursor-pointer',
                            (selectedProp.interaction?.clickAnim ?? 'none') === ca
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                          )}
                        >
                          {ca === 'none' ? 'None' : ca === 'shake_heavy' ? 'Shake' : ca}
                        </button>
                      ))}
                    </div>
                    {impactDefs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-label text-[9px] caps-8 text-dim">Stage FX</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchInteraction(selectedProp.id, selectedProp.interaction!.mode, {
                              clickEffectId: undefined
                            })
                          }
                          className={cn(
                            'h-5 border px-1.5 font-ui text-[9px] font-semibold cursor-pointer',
                            !selectedProp.interaction.clickEffectId
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                          )}
                        >
                          None
                        </button>
                        {impactDefs.slice(0, 4).map((imp) => (
                          <button
                            key={imp.id}
                            type="button"
                            onClick={() =>
                              patchInteraction(selectedProp.id, selectedProp.interaction!.mode, {
                                clickEffectId: imp.id
                              })
                            }
                            className={cn(
                              'h-5 border px-1.5 font-ui text-[9px] font-semibold cursor-pointer',
                              selectedProp.interaction?.clickEffectId === imp.id
                                ? 'border-accent bg-accent/15 text-accent'
                                : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                            )}
                          >
                            {imp.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        patchInteraction(selectedProp.id, selectedProp.interaction!.mode, {
                          stayOnStage: !selectedProp.interaction?.stayOnStage
                        })
                      }
                      className={cn(
                        'h-5 border px-2 font-ui text-[9.5px] font-semibold cursor-pointer',
                        selectedProp.interaction.stayOnStage
                          ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                          : 'border-line/40 tone-panel-80 text-dim hover:text-ink'
                      )}
                    >
                      {selectedProp.interaction.stayOnStage ? 'Stays on Stage' : 'Advances Stage'}
                    </button>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5 sm:w-1/2">
                    <span className={LABEL_CLS}>On Click Burst VFX</span>
                    <VfxPicker
                      value={selectedProp.interaction.clickVfxId ?? ''}
                      placeholder="None (e.g. Sparkle Pop)"
                      onChange={(clickVfxId) =>
                        patchInteraction(selectedProp.id, selectedProp.interaction!.mode, { clickVfxId: clickVfxId || undefined })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
