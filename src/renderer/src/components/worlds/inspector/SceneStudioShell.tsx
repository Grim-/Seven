import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Camera,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Eye,
  FileText,
  Film,
  ImagePlus,
  Layers,
  MousePointerClick,
  Music,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap
} from 'lucide-react'
import { hasStageAudioPatch, resolveLegacyAudioPatch } from '@shared/audio'
import type { StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { isDefaultStageCamera, resolveStageCamera } from '@shared/stageCamera'
import { resolveActiveEffects, visualEffectDef } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { CameraDirectorPanel } from '../../backdrop/CameraDirectorPanel'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { VisualEffectsPicker } from '../../backdrop/VisualEffectsPicker'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../../play/stageVisuals'
import { DEFAULT_ENTER_FX, enterFxOf, fxDuration } from '../../play/storyboard/fx/registry'
import '../../play/storyboard/fx/all'
import { stageLayouts } from '../../play/storyboard/layouts'
import '../../play/storyboard/layouts/all'
import { AudioCuePanel } from '../../shell/AudioCuePanel'
import {
  StoryNodeVisualPreview,
  type PreviewTransitionSignal
} from '../StoryNodeVisualPreview'
import {
  NODE_SECTION_LABELS,
  useStageClipboard,
  type NodeSectionKey
} from '../storyboardEditor/stageClipboard'
import { applyArtPresetToPatch, useArtLayerPresets } from '../storyboardEditor/useArtLayerPresets'
import { StagePropsEditorPanel } from './StagePropsEditorPanel'
import { VisualTransitionPicker } from './VisualTransitionPicker'

type StudioTab = 'content' | 'stage' | 'audio'
type StageSubTab = 'art' | 'props' | 'fx' | 'camera' | 'transitions'

const ART_SLOTS: readonly {
  key: 'image' | 'overlayImage' | 'frameImage'
  label: string
  hint: string
}[] = [
  { key: 'image', label: 'Backdrop', hint: 'Main scene illustration' },
  { key: 'overlayImage', label: 'Overlay', hint: 'Foreground glass, fog, or crest' },
  { key: 'frameImage', label: 'Frame', hint: 'Decorative stage border' }
]

const AUTO_ADVANCE_PRESETS: readonly { label: string; ms: number }[] = [
  { label: 'Wait', ms: 0 },
  { label: '2s', ms: 2000 },
  { label: '4s', ms: 4000 },
  { label: '8s', ms: 8000 }
]

const TYPE_SPEED_PRESETS: readonly { label: string; ms: number }[] = [
  { label: 'Fast', ms: 10 },
  { label: 'Normal', ms: 18 },
  { label: 'Slow', ms: 38 }
]

function SectionCopyPasteControls({
  section,
  data,
  fromTitle,
  onPaste
}: {
  section: NodeSectionKey
  data: StoryNodeData
  fromTitle: string
  onPaste: (patch: Partial<StoryNodeData>) => void
}) {
  const entry = useStageClipboard((s) => s.sections[section])
  const copySection = useStageClipboard((s) => s.copySection)
  const label = NODE_SECTION_LABELS[section]
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        title={`Copy ${label} from "${fromTitle}"`}
        onClick={() => {
          copySection(section, data, fromTitle)
          toast.info(`Copied ${label}`, `Copied from "${fromTitle}"`)
        }}
        className="inline-flex h-6 items-center gap-1 border border-line/50 tone-panel-80 px-2 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
      >
        <Copy className="h-3 w-3 text-accent" />
        <span>Copy {label}</span>
      </button>
      {entry && (
        <button
          type="button"
          title={`Paste ${label} copied from "${entry.fromTitle}"`}
          onClick={() => {
            onPaste(structuredClone(entry.patch))
            toast.success(`Pasted ${label}`, `Applied from "${entry.fromTitle}"`)
          }}
          className="inline-flex h-6 items-center gap-1 border border-accent/55 bg-accent/12 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
        >
          <ClipboardPaste className="h-3 w-3" />
          <span>Paste</span>
        </button>
      )}
    </div>
  )
}

/**
 * Full-width Stage Studio shell for all stage nodes.
 * - Splits `Stage & FX` into 4 focused sub-tabs: `Art & Layers`, `Visual FX`, `Camera`, and `Transitions & Pacing`.
 * - Integrates vault-persisted Art Layer Presets (`paths.data/art-layer-presets`) and per-section Copy/Paste.
 */
export function SceneStudioShell({
  node,
  boardTitle,
  focusIndex,
  impactReplayTick,
  onTriggerImpactReplay,
  onPatchData,
  contentSlot
}: {
  node: StoryNode
  boardTitle: string
  focusIndex: number
  impactReplayTick: number
  onTriggerImpactReplay: () => void
  onPatchData: (patch: Partial<StoryNodeData>) => void
  contentSlot: ReactNode
}) {
  const [tab, setTab] = useState<StudioTab>('content')
  const [stageSubTab, setStageSubTab] = useState<StageSubTab>('art')
  const [savingPreset, setSavingPreset] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [hoverPreview, setHoverPreview] = useState(false)
  const [pinnedPreview, setPinnedPreview] = useState(false)
  const [peekPreview, setPeekPreview] = useState(false)
  const peekTimerRef = useRef<number | null>(null)
  const [transitionSignal, setTransitionSignal] = useState<PreviewTransitionSignal | null>(null)
  const { presets, saveFromNode, removePreset } = useArtLayerPresets()

  useEffect(() => {
    return () => {
      if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current)
    }
  }, [])

  const showPreviewOverlay = hoverPreview || pinnedPreview || peekPreview

  const flashPreviewOverlay = (durationMs = 1500) => {
    setPeekPreview(true)
    if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current)
    peekTimerRef.current = window.setTimeout(() => {
      setPeekPreview(false)
      peekTimerRef.current = null
    }, Math.max(900, durationMs + 500))
  }

  const d = node.data
  const layouts = stageLayouts(node.kind)
  const contentTabLabel = node.kind === 'scene_line' ? 'Script' : 'Content'

  const activeEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: d.weather,
        moodPreset: d.moodPreset,
        moodStrength: d.moodStrength,
        effects: d.effects
      }),
    [d.weather, d.moodPreset, d.moodStrength, d.effects]
  )

  const resolvedCamera = useMemo(
    () => resolveStageCamera(d.camera, d.cameraMove),
    [d.camera, d.cameraMove]
  )
  const audioValue = useMemo(
    () => resolveLegacyAudioPatch(d.audio, d.ambientTrack, d.audioAction),
    [d.audio, d.ambientTrack, d.audioAction]
  )

  const hasImpactFx = useMemo(() => {
    if (activeEffects.some((e) => visualEffectDef(e.id)?.mode === 'oneshot')) return true
    if (node.kind === 'scene_line') {
      const line = d.lines?.[focusIndex]
      if (line?.effects?.some((e) => visualEffectDef(e.id)?.mode === 'oneshot')) return true
    }
    return false
  }, [activeEffects, node.kind, d.lines, focusIndex])

  const artCount = (d.image ? 1 : 0) + (d.overlayImage ? 1 : 0) + (d.frameImage ? 1 : 0)
  const propCount = d.props?.length ?? 0
  const cameraActive = Boolean(resolvedCamera && !isDefaultStageCamera(resolvedCamera))
  const transActive = Boolean(d.enterFx || d.exitFx || d.letterbox || d.typewriter || d.autoAdvanceMs)
  const stageBadgeCount =
    activeEffects.length +
    propCount +
    (d.overlayImage ? 1 : 0) +
    (d.frameImage ? 1 : 0) +
    (cameraActive ? 1 : 0) +
    (d.letterbox ? 1 : 0) +
    (d.textLayout ? 1 : 0)
  const audioActive = hasStageAudioPatch(audioValue)

  const replayTransition = (side: 'in' | 'out', fxId: string, ms: number) => {
    setTransitionSignal((prev) => ({ side, fxId, ms, tick: (prev?.tick ?? 0) + 1 }))
    flashPreviewOverlay(ms)
  }

  const replayNodeEnter = () => {
    const def = enterFxOf(node)
    const fxId = d.enterFx || DEFAULT_ENTER_FX
    const ms = fxDuration(d.enterMs, def) || (def?.defaultMs ?? 300)
    replayTransition('in', fxId, ms)
  }

  const focusedBackdrop =
    (node.kind === 'scene_line' ? d.lines?.[focusIndex]?.image : undefined) ??
    d.image

  const STAGE_SUBTABS: readonly { id: StageSubTab; label: string; icon: ReactNode; count?: number; activeDot?: boolean }[] = [
    { id: 'art', label: 'Art & Layers', icon: <Layers className="h-3 w-3" />, count: artCount },
    { id: 'props', label: 'Props & Text', icon: <MousePointerClick className="h-3 w-3" />, count: propCount, activeDot: Boolean(d.textLayout) },
    { id: 'fx', label: 'Visual FX', icon: <Sparkles className="h-3 w-3" />, count: activeEffects.length },
    { id: 'camera', label: 'Camera', icon: <Camera className="h-3 w-3" />, activeDot: cameraActive },
    { id: 'transitions', label: 'Transitions', icon: <Clapperboard className="h-3 w-3" />, activeDot: transActive }
  ]

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Subtle Full-Bleed Scene Backdrop */}
      {focusedBackdrop && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <AssetMedia id={focusedBackdrop} className="h-full w-full object-cover opacity-[0.16] blur-[2px] scale-105" />
          <div className="absolute inset-0 bg-gradient-to-b from-bg/75 via-bg/85 to-bg/95" />
        </div>
      )}
      {activeEffects.length > 0 && (
        <VisualEffectsLayer
          effects={activeEffects}
          lightingZ="z-[1]"
          atmosphereZ={null}
          impactZ={null}
          listenBus={false}
        />
      )}

      {/* Compact Top Tab Bar + Direct Backdrop & Hover Preview */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/45 pb-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('content')}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold transition-colors cursor-pointer',
              tab === 'content'
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            <FileText className="h-3.5 w-3.5 text-accent" />
            <span>{contentTabLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('stage')}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold transition-colors cursor-pointer',
              tab === 'stage'
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>Stage &amp; FX</span>
            {stageBadgeCount > 0 && <span className="font-data text-[10px] text-accent">{stageBadgeCount}</span>}
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold transition-colors cursor-pointer',
              tab === 'audio'
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            <Music className="h-3.5 w-3.5 text-accent" />
            <span>Audio</span>
            {audioActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center border border-line/50 tone-panel-80">
            <button
              type="button"
              title={d.image ? 'Change scene backdrop art' : 'Set scene backdrop art'}
              onClick={(e) =>
                openArtMenu(e, {
                  title: `Backdrop — ${node.title}`,
                  prompt: d.text || d.caption || `${boardTitle} — ${node.title}`,
                  currentImage: d.image || null,
                  onPicked: (assetId) => onPatchData({ image: assetId || undefined })
                })
              }
              className="inline-flex h-6 items-center gap-1.5 px-2 font-ui text-[10.5px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              {d.image ? (
                <span className="h-4 w-6 overflow-hidden border border-line/50">
                  <AssetMedia id={d.image} className="h-full w-full object-cover" />
                </span>
              ) : (
                <ImagePlus className="h-3 w-3 text-accent" />
              )}
              <span>Backdrop</span>
            </button>
            {d.image && (
              <button
                type="button"
                title="Clear scene backdrop"
                onClick={() => onPatchData({ image: undefined })}
                className="flex h-6 w-5 items-center justify-center border-l border-line/40 text-dim hover:text-alert cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div
            className="relative"
            onMouseEnter={() => setHoverPreview(true)}
            onMouseLeave={() => setHoverPreview(false)}
          >
            <button
              type="button"
              onClick={() => setPinnedPreview((v) => !v)}
              title="Hover to preview stage · Click to pin open"
              className={cn(
                'inline-flex h-6 items-center gap-1.5 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                pinnedPreview || showPreviewOverlay
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/50 tone-panel-80 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <Eye className="h-3 w-3 text-accent" />
              <span>Preview</span>
            </button>

            {showPreviewOverlay && (
              <div className="shell-slate absolute right-0 top-full z-40 mt-1.5 flex w-[380px] max-w-[82vw] flex-col gap-1.5 border border-accent/50 p-2 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[9px] font-bold caps-8 text-accent">Live Stage Preview</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={replayNodeEnter}
                      title="Replay enter transition"
                      className="inline-flex h-5 items-center gap-1 border border-line/55 tone-panel-80 px-1.5 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
                    >
                      <Play className="h-2.5 w-2.5 text-accent fill-current" />
                      Replay
                    </button>
                    {hasImpactFx && (
                      <button
                        type="button"
                        onClick={() => {
                          onTriggerImpactReplay()
                          flashPreviewOverlay(1200)
                        }}
                        title="Test one-shot impact FX"
                        className="inline-flex h-5 items-center gap-1 border border-accent/55 bg-accent/12 px-1.5 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                      >
                        <Zap className="h-2.5 w-2.5" />
                        Impact
                      </button>
                    )}
                    {pinnedPreview && (
                      <button
                        type="button"
                        title="Close pinned preview"
                        onClick={() => setPinnedPreview(false)}
                        className="flex h-5 w-5 items-center justify-center text-dim hover:text-ink cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="aspect-video w-full overflow-hidden border border-line/55 bg-bg">
                  <StoryNodeVisualPreview
                    node={node}
                    variant="inspector"
                    focusIndex={focusIndex}
                    impactReplayTick={impactReplayTick}
                    transitionSignal={transitionSignal}
                    onPickArt={(e) =>
                      openArtMenu(e, {
                        title: `Backdrop — ${node.title}`,
                        prompt: d.text || d.caption || `${boardTitle} — ${node.title}`,
                        currentImage: d.image || null,
                        onPicked: (assetId) => onPatchData({ image: assetId || undefined })
                      })
                    }
                    onClearArt={() => onPatchData({ image: undefined })}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FULL-WIDTH TAB CONTENT */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
        {/* TAB 1: Script / Content */}
        {tab === 'content' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">{contentSlot}</div>
        )}

        {/* TAB 2: Stage & FX — 4 Focused Sub-Tabs (Zero Scroll Wall!) */}
        {tab === 'stage' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            {/* Sub-Tab Bar + Copy/Paste All Stage & FX */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-line/35 pb-2">
              <div className="flex flex-wrap items-center gap-1">
                {STAGE_SUBTABS.map((st) => {
                  const active = stageSubTab === st.id
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStageSubTab(st.id)}
                      className={cn(
                        'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent/18 text-ink'
                          : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                      )}
                    >
                      <span className={active ? 'text-accent' : 'text-dim'}>{st.icon}</span>
                      <span>{st.label}</span>
                      {st.count ? <span className="font-data text-[9.5px] text-accent">{st.count}</span> : null}
                      {st.activeDot ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : null}
                    </button>
                  )
                })}
              </div>
              <SectionCopyPasteControls section="stage_all" data={d} fromTitle={node.title} onPaste={onPatchData} />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
              {/* SUB-TAB 1: ART & LAYERS + VAULT PRESETS */}
              {stageSubTab === 'art' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Art Layer Presets</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSavingPreset((v) => !v)}
                        className="inline-flex h-6 items-center gap-1 border border-tint-cyan/50 bg-tint-cyan/10 px-2 font-ui text-[10px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Save Current Preset
                      </button>
                      <SectionCopyPasteControls section="art" data={d} fromTitle={node.title} onPaste={onPatchData} />
                    </div>
                  </div>

                  {savingPreset && (
                    <div className="flex items-center gap-1.5 border border-tint-cyan/45 tone-well-70 p-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && presetName.trim()) {
                            void saveFromNode(presetName, d, true).then(() => {
                              setPresetName('')
                              setSavingPreset(false)
                            })
                          }
                          if (e.key === 'Escape') setSavingPreset(false)
                        }}
                        placeholder="Preset name (saved to vault)…"
                        className="h-7 flex-1 border border-line/50 tone-panel-80 px-2 font-ui text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!presetName.trim()}
                        onClick={() => {
                          void saveFromNode(presetName, d, true).then(() => {
                            setPresetName('')
                            setSavingPreset(false)
                          })
                        }}
                        className="h-7 border border-accent bg-accent/18 px-2.5 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-40 cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}

                  {/* Preset Thumbnail Strip */}
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((preset) => (
                      <div
                        key={preset.id}
                        className="group/pr inline-flex items-center border border-line/45 tone-well-60 hover:border-accent"
                      >
                        <button
                          type="button"
                          title={`Apply preset "${preset.name}"`}
                          onClick={() => {
                            onPatchData(applyArtPresetToPatch(preset))
                            toast.success('Preset Applied', `Applied "${preset.name}"`)
                          }}
                          className="inline-flex items-center gap-1.5 px-2 py-1 text-left cursor-pointer"
                        >
                          {preset.image ? (
                            <span className="h-4 w-6 shrink-0 overflow-hidden border border-line/40">
                              <AssetMedia id={preset.image} className="h-full w-full object-cover" />
                            </span>
                          ) : (
                            <Layers className="h-3 w-3 text-accent" />
                          )}
                          <span className="font-ui text-[10.5px] font-semibold text-ink">{preset.name}</span>
                        </button>
                        {!preset.builtin && (
                          <button
                            type="button"
                            title={`Delete "${preset.name}"`}
                            onClick={() => void removePreset(preset.id, preset.name)}
                            className="px-1 text-dim hover:text-alert cursor-pointer"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 3-Card Art Layer Slots */}
                  <div className="grid grid-cols-3 gap-2 border-t border-line/35 pt-2.5">
                    {ART_SLOTS.map((slot) => {
                      const val = d[slot.key]
                      return (
                        <div key={slot.key} className="flex flex-col gap-1 border border-line/45 tone-well-60 p-1.5">
                          <div className="relative aspect-video w-full overflow-hidden border border-line/40 bg-bg">
                            <button
                              type="button"
                              title={val ? `Change ${slot.label}` : `Pick or generate ${slot.label}`}
                              onClick={(e) =>
                                openArtMenu(e, {
                                  title: `${slot.label} — ${node.title}`,
                                  prompt: d.text || d.caption || `${boardTitle} — ${node.title}`,
                                  currentImage: val || null,
                                  onPicked: (assetId) => onPatchData({ [slot.key]: assetId || undefined })
                                })
                              }
                              className="flex h-full w-full items-center justify-center cursor-pointer hover:brightness-110"
                            >
                              {val ? <AssetMedia id={val} className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4 text-faint" />}
                            </button>
                            {val && (
                              <button
                                type="button"
                                title={`Clear ${slot.label}`}
                                onClick={() => onPatchData({ [slot.key]: undefined })}
                                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center border border-line/60 tone-panel-90 text-dim hover:border-alert hover:text-alert cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <span className="font-ui text-[10.5px] font-semibold text-ink">{slot.label}</span>
                          <span className="line-clamp-1 font-ui text-[9.5px] text-faint">{slot.hint}</span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Layout Skins */}
                  {layouts.length > 1 && (
                    <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2.5">
                      <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Layout Style</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {layouts.map((l) => {
                          const active = (d.layout || layouts[0].id) === l.id
                          return (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => onPatchData({ layout: l.id })}
                              className={cn(
                                'flex flex-col gap-0.5 border p-2 text-left transition-colors cursor-pointer',
                                active
                                  ? 'border-accent bg-accent/12 text-ink'
                                  : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                              )}
                            >
                              <span className="font-display text-[11.5px] font-bold text-ink">{l.label}</span>
                              <span className="line-clamp-2 font-ui text-[10px] text-dim">{l.description}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* SUB-TAB 2: PROPS, TEXT PLACEMENT & CLICKABLE IMAGE CHOICES */}
              {stageSubTab === 'props' && (
                <StagePropsEditorPanel
                  titleContext={node.title}
                  props={d.props ?? []}
                  textLayout={d.textLayout}
                  showTextLayout={node.kind === 'scene_line'}
                  onChangeProps={(next) => onPatchData({ props: next.length ? next : undefined })}
                  onChangeTextLayout={(textLayout) => onPatchData({ textLayout })}
                  onPreviewCue={() => {
                    onTriggerImpactReplay()
                    flashPreviewOverlay(1000)
                  }}
                />
              )}

              {/* SUB-TAB 3: VISUAL FX */}
              {stageSubTab === 'fx' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                      Visual Effects Stack
                    </span>
                    <SectionCopyPasteControls section="fx" data={d} fromTitle={node.title} onPaste={onPatchData} />
                  </div>
                  <VisualEffectsPicker
                    effects={activeEffects}
                    compact
                    onChange={(effects) =>
                      onPatchData({
                        effects: effects.length ? effects : undefined,
                        weather: undefined,
                        moodPreset: undefined,
                        moodStrength: undefined
                      })
                    }
                    onPreviewImpact={() => {
                      onTriggerImpactReplay()
                      flashPreviewOverlay(1200)
                    }}
                  />
                </div>
              )}

              {/* SUB-TAB 3: CAMERA */}
              {stageSubTab === 'camera' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                      <Camera className="h-3 w-3" /> Camera &amp; Framing
                    </span>
                    <SectionCopyPasteControls section="camera" data={d} fromTitle={node.title} onPaste={onPatchData} />
                  </div>
                  <CameraDirectorPanel
                    value={resolvedCamera}
                    backdropImage={d.image}
                    onChange={(camera) =>
                      onPatchData({
                        camera,
                        cameraMove: undefined
                      })
                    }
                  />
                </div>
              )}

              {/* SUB-TAB 4: TRANSITIONS & PACING */}
              {stageSubTab === 'transitions' && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                      <Clapperboard className="h-3 w-3" /> Enter / Exit Transitions
                    </span>
                    <SectionCopyPasteControls section="transitions" data={d} fromTitle={node.title} onPaste={onPatchData} />
                  </div>
                  <VisualTransitionPicker
                    enterFx={d.enterFx}
                    enterMs={d.enterMs}
                    exitFx={d.exitFx}
                    exitMs={d.exitMs}
                    onChange={(patch) => onPatchData(patch)}
                    onReplay={replayTransition}
                  />

                  <div className="flex flex-col gap-2 border-t border-line/35 pt-3">
                    <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                      <Film className="h-3 w-3" /> Framing &amp; Pacing
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPatchData({ letterbox: !d.letterbox })}
                        className={cn(
                          'border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
                          d.letterbox
                            ? 'border-accent bg-accent/15 text-ink'
                            : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                        )}
                      >
                        Letterbox Bars
                      </button>
                      <button
                        type="button"
                        onClick={() => onPatchData({ typewriter: !d.typewriter })}
                        className={cn(
                          'border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
                          d.typewriter
                            ? 'border-accent bg-accent/15 text-ink'
                            : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                        )}
                      >
                        Typewriter Text
                      </button>
                      {d.typewriter && (
                        <div className="inline-flex items-center gap-1 pl-1">
                          {TYPE_SPEED_PRESETS.map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => onPatchData({ typeSpeedMs: p.ms })}
                              className={cn(
                                'border px-1.5 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                                (d.typeSpeedMs ?? 18) === p.ms
                                  ? 'border-accent bg-accent/15 text-accent'
                                  : 'border-line/45 text-dim hover:text-ink'
                              )}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-ui text-[10.5px] text-dim">Auto-advance</span>
                      <div className="inline-flex items-center gap-1">
                        {AUTO_ADVANCE_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => onPatchData({ autoAdvanceMs: p.ms || undefined })}
                            className={cn(
                              'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                              (d.autoAdvanceMs ?? 0) === p.ms
                                ? 'border-accent bg-accent/15 text-accent'
                                : 'border-line/45 text-dim hover:text-ink'
                            )}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Shared 3-Channel Audio */}
        {tab === 'audio' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
              <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Scene Audio</span>
              <SectionCopyPasteControls section="audio" data={d} fromTitle={node.title} onPaste={onPatchData} />
            </div>
            <AudioCuePanel
              value={audioValue}
              onChange={(audio) =>
                onPatchData({
                  audio,
                  ambientTrack: undefined,
                  audioAction: undefined
                })
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
