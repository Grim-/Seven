import { useState } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  EyeOff,
  ImagePlus,
  Layers,
  MousePointerClick,
  Plus,
  Sparkles,
  Trash2,
  Type,
  X
} from 'lucide-react'
import {
  createDefaultStageProp,
  type StageProp,
  type StagePropCueAnim,
  type StagePropEnterAnim,
  type StagePropHoverEffect,
  type StagePropIdleAnim,
  type StagePropInteraction,
  type StagePropInteractionMode,
  type StagePropTextStyle,
  type StagePropZBand,
  type StageTextAlign,
  type StageTextLayout,
  type StageTextPreset,
  type StageTextStyle
} from '@shared/game/storyboards'
import { visualEffectsByGroup } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../../play/stageVisuals'
import { VfxPicker } from '../../vfx/VfxPicker'
import { SfxStrip } from '../../shell/SfxStrip'
import { SliderNumber } from '../../ui'
import { StoryLinkInput } from './StoryLinkInput'

const TEXT_PRESETS: readonly { value: StageTextPreset; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'free', label: 'Free' },
  { value: 'hidden', label: 'Hidden' }
]

const TEXT_STYLES: readonly { value: StageTextStyle; label: string }[] = [
  { value: 'plaque', label: 'Plaque' },
  { value: 'subtle', label: 'Subtle' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'bubble', label: 'Bubble' },
  { value: 'banner', label: 'Banner' },
  { value: 'minimal', label: 'Minimal' }
]

const Z_BANDS: readonly { value: StagePropZBand; label: string }[] = [
  { value: 'behind_cast', label: 'Behind Cast' },
  { value: 'over_cast', label: 'Over Cast' },
  { value: 'over_ui', label: 'Over UI' }
]

const PROP_TEXT_STYLES: readonly { value: StagePropTextStyle; label: string }[] = [
  { value: 'signpost', label: 'Signpost' },
  { value: 'comic_shout', label: 'Comic' },
  { value: 'plaque', label: 'Plaque' },
  { value: 'floating', label: 'Floating' },
  { value: 'handwritten', label: 'Note' }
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
  { value: 'agent_action', label: 'Send to DM' }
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
  const selectedProp = props.find((p) => p.id === selectedId) ?? props[0] ?? null
  const activeLayout: StageTextLayout = textLayout ?? { preset: 'bottom' }

  const patchLayout = (patch: Partial<StageTextLayout>) => {
    if (!onChangeTextLayout) return
    const next: StageTextLayout = { ...activeLayout, ...patch }
    if (
      next.preset === 'bottom' &&
      !next.style &&
      !next.align &&
      next.x === undefined &&
      next.y === undefined &&
      next.widthPct === undefined
    ) {
      onChangeTextLayout(undefined)
      return
    }
    onChangeTextLayout(next)
  }

  const addProp = (preset: 'image' | 'text' | 'choice_image') => {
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
        <div className="flex flex-col gap-2 border border-line/45 tone-well-50 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
              Text Box Placement &amp; Style
            </span>
            {textLayout && (
              <button
                type="button"
                onClick={() => onChangeTextLayout(undefined)}
                className="font-ui text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                Reset Default
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {TEXT_PRESETS.map((pr) => (
              <button
                key={pr.value}
                type="button"
                onClick={() =>
                  patchLayout({
                    preset: pr.value,
                    ...(pr.value === 'free' && activeLayout.x === undefined ? { x: 50, y: 78 } : {})
                  })
                }
                className={cn(
                  'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                  activeLayout.preset === pr.value
                    ? 'border-accent bg-accent/18 text-accent'
                    : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
                )}
              >
                {pr.label}
              </button>
            ))}
          </div>

          {activeLayout.preset !== 'hidden' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5">
                {TEXT_STYLES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => patchLayout({ style: st.value === 'plaque' ? undefined : st.value })}
                    className={cn(
                      'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                      (activeLayout.style ?? 'plaque') === st.value
                        ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                        : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center border border-line/45">
                {ALIGN_OPTS.map(({ value, icon: Icon, title }) => (
                  <button
                    key={value}
                    type="button"
                    title={title}
                    onClick={() => patchLayout({ align: value === 'left' ? undefined : value })}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center cursor-pointer',
                      (activeLayout.align ?? 'left') === value
                        ? 'bg-accent/20 text-accent'
                        : 'tone-panel-80 text-dim hover:text-ink'
                    )}
                  >
                    <Icon className="h-3 w-3" />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-label text-[9px] caps-8 text-dim">Width%</span>
                <div className="w-20">
                  <SliderNumber
                    value={activeLayout.widthPct ?? 78}
                    min={22}
                    max={96}
                    onChange={(widthPct) => patchLayout({ widthPct })}
                  />
                </div>
              </div>
              {activeLayout.preset === 'free' && (
                <>
                  <div className="flex items-center gap-1">
                    <span className="font-label text-[9px] caps-8 text-dim">X%</span>
                    <div className="w-16">
                      <SliderNumber
                        value={Math.round(activeLayout.x ?? 50)}
                        min={4}
                        max={96}
                        onChange={(x) => patchLayout({ x })}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-label text-[9px] caps-8 text-dim">Y%</span>
                    <div className="w-16">
                      <SliderNumber
                        value={Math.round(activeLayout.y ?? 78)}
                        min={6}
                        max={94}
                        onChange={(y) => patchLayout({ y })}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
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
                    ) : (
                      <ImagePlus className="h-3 w-3 text-dim" />
                    )}
                    <span className="max-w-[110px] truncate">{p.label || p.text || 'Prop'}</span>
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
              </div>
            </div>

            {selectedProp.kind === 'text' && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 font-label text-[9px] caps-8 text-dim">Style</span>
                {PROP_TEXT_STYLES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => patchProp(selectedProp.id, { textStyle: st.value })}
                    className={cn(
                      'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                      (selectedProp.textStyle ?? 'signpost') === st.value
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            {/* Row 2: Geometry & Z-Band (clean responsive grid — zero overlapping sliders!) */}
            <div className="flex flex-col gap-2 border-t border-line/30 pt-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-label text-[9px] caps-8 text-dim">X %</span>
                  <SliderNumber
                    value={Math.round(selectedProp.x)}
                    min={2}
                    max={98}
                    onChange={(x) => patchProp(selectedProp.id, { x })}
                    className="w-full"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-label text-[9px] caps-8 text-dim">Y %</span>
                  <SliderNumber
                    value={Math.round(selectedProp.y)}
                    min={2}
                    max={98}
                    onChange={(y) => patchProp(selectedProp.id, { y })}
                    className="w-full"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-label text-[9px] caps-8 text-dim">Width %</span>
                  <SliderNumber
                    value={Math.round(selectedProp.widthPct)}
                    min={4}
                    max={95}
                    onChange={(widthPct) => patchProp(selectedProp.id, { widthPct })}
                    className="w-full"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-label text-[9px] caps-8 text-dim">Rotate °</span>
                  <SliderNumber
                    value={Math.round(selectedProp.rotationDeg ?? 0)}
                    min={-180}
                    max={180}
                    onChange={(rotationDeg) => patchProp(selectedProp.id, { rotationDeg: rotationDeg || undefined })}
                    className="w-full"
                  />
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

            {/* Row 3: Animations (Enter · Idle · Cue Shake/Bounce) & Cue SFX/Impact */}
            <div className="flex flex-col gap-1.5 border-t border-line/30 pt-2">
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

              {/* GPU VFX Prefabs anchored to this prop (Looping Aura + One-Shot Cue Burst) */}
              <div className="grid grid-cols-1 gap-2 border-t border-line/25 pt-1.5 sm:grid-cols-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[8.5px] caps-8 text-dim">Looping Prop VFX</span>
                  <VfxPicker
                    value={selectedProp.vfxPrefabId ?? ''}
                    placeholder="None (e.g. Torch Flame)"
                    onChange={(vfxPrefabId) => patchProp(selectedProp.id, { vfxPrefabId })}
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[8.5px] caps-8 text-dim">Cue Burst VFX</span>
                  <VfxPicker
                    value={selectedProp.cueVfxId ?? ''}
                    placeholder="None (e.g. Confetti Burst)"
                    onChange={(cueVfxId) => {
                      patchProp(selectedProp.id, { cueVfxId })
                      if (cueVfxId) onPreviewCue?.()
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Row 4: Clickable Interaction (Choice Branch / FX Click / Send to Agent DM) */}
            <div className="flex flex-col gap-2 border-t border-line/30 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                  <Sparkles className="h-3 w-3" /> Click Interaction
                </span>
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

              {selectedProp.interaction && (
                <div className="flex flex-col gap-2 border border-accent/30 tone-well-50 p-2">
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
                      <span className="font-label text-[9px] caps-8 text-dim">Click Burst VFX</span>
                      <VfxPicker
                        value={selectedProp.interaction.clickVfxId ?? ''}
                        placeholder="None (e.g. Confetti Burst)"
                        onChange={(clickVfxId) =>
                          patchInteraction(selectedProp.id, selectedProp.interaction!.mode, { clickVfxId })
                        }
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
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
