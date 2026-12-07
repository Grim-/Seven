import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Layers,
  MousePointerClick,
  Music,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap
} from 'lucide-react'
import {
  hasStageAudioPatch,
  resolveLegacyAudioPatch
} from '@shared/audio'
import {
  DYNAMIC_ACTOR_DEFS,
  isDynamicActorRef,
  type DynamicActorDef,
  type ResolvedStageSlots,
  type SceneCastMember,
  type StageProp,
  type StagePropCueAnim,
  type StageSlotSide,
  type StoryDialogueLine,
  type StoryNode,
  type StoryNodeData
} from '@shared/game/storyboards'
import { isDefaultStageCamera, resolveStageCamera, type StageCamera } from '@shared/stageCamera'
import { POSE_OPTIONS } from '@shared/moods'
import { resolveActiveEffects, visualEffectDef, type VisualEffectInstance } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { useViewPlace } from '../../../lib/viewPlace'
import { toast } from '../../../store/toasts'
import { CameraDirectorPanel } from '../../backdrop/CameraDirectorPanel'
import { VisualEffectsPicker } from '../../backdrop/VisualEffectsPicker'
import { CharacterAvatar } from '../../chat/CharacterAvatar'
import { useSheetVisuals } from '../../data/sheet/useSheetVisuals'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu } from '../../play/stageVisuals'
import { AudioCuePanel } from '../../shell/AudioCuePanel'
import { SfxStrip } from '../../shell/SfxStrip'
import { StoryLinkInput } from '../inspector/StoryLinkInput'
import { StagePropsEditorPanel } from '../inspector/StagePropsEditorPanel'
import { VisualTransitionPicker } from '../inspector/VisualTransitionPicker'
import {
  NODE_SECTION_LABELS,
  useStageClipboard,
  type NodeSectionKey
} from '../storyboardEditor/stageClipboard'
import { applyArtPresetToPatch, useArtLayerPresets } from '../storyboardEditor/useArtLayerPresets'
import { StageSlotGridPicker } from './StageSlotGridPicker'

export type VnDirectorToolModal = 'cast' | 'props' | 'line_fx' | 'scene_fx' | 'camera' | 'audio'

type DockTab = 'staging' | 'line_fx' | 'scene_fx' | 'audio'
type StageSubTab = 'art' | 'props' | 'fx' | 'camera' | 'transitions'
type LineSubTab = 'fx' | 'props' | 'camera' | 'overrides'
type CueSubTab = 'fx' | 'props' | 'camera'

export interface DirectorCharacterChoice {
  id: string
  name: string
  image?: string
}

const SPEAKABLE_DYNAMIC = DYNAMIC_ACTOR_DEFS.filter((d) => d.canSpeak)
const SLOTS: readonly StageSlotSide[] = ['left', 'center', 'right', 'back_left', 'back_center', 'back_right']
const SLOT_LONG: Record<StageSlotSide, string> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  back_left: 'Back L',
  back_center: 'Back C',
  back_right: 'Back R'
}
const CUE_HOLD_PRESETS: readonly { label: string; title: string; ms: number }[] = [
  { label: 'Click', title: 'No timer — hold shot/FX until player clicks or presses Space', ms: -1 },
  { label: 'Instant', title: 'Apply camera/FX/SFX immediately and flow straight into next line', ms: 0 },
  { label: '0.5s', title: 'Auto-advance after 0.5 seconds', ms: 500 },
  { label: '1.0s', title: 'Auto-advance after 1.0 second', ms: 1000 },
  { label: '2.0s', title: 'Auto-advance after 2.0 seconds', ms: 2000 }
]
const QUICK_CAMERA_SHOTS: readonly { id: string; label: string; camera: StageCamera }[] = [
  { id: 'face_left', label: 'Face Left', camera: { focusX: 19, focusY: 27, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } },
  { id: 'face_center', label: 'Face Center', camera: { focusX: 50, focusY: 26, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } },
  { id: 'face_right', label: 'Face Right', camera: { focusX: 81, focusY: 27, zoom: 1.9, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true } }
]
const ART_SLOTS: readonly { key: 'image' | 'overlayImage' | 'frameImage'; label: string; hint: string }[] = [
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

function DockSectionCopyPaste({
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

function ChipAvatar({
  member,
  size = 20
}: {
  member: Pick<SceneCastMember, 'sheetId' | 'portrait' | 'name'>
  size?: number
}) {
  if (member.portrait) {
    return (
      <div style={{ width: size, height: size }} className="shrink-0 overflow-hidden border border-line/50 bg-bg">
        <AssetMedia id={member.portrait} className="h-full w-full object-cover object-top" />
      </div>
    )
  }
  if (member.sheetId && isDynamicActorRef(member.sheetId)) {
    const isPlayer = member.sheetId === '@player'
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          'flex shrink-0 items-center justify-center border',
          isPlayer
            ? 'border-accent/60 bg-accent/15 text-accent'
            : 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
        )}
      >
        {isPlayer ? <UserCheck className="h-3 w-3" /> : <Users className="h-3 w-3" />}
      </div>
    )
  }
  if (member.sheetId) return <CharacterAvatar sheetId={member.sheetId} size={size} />
  return (
    <div style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center border border-line/50 tone-well-80 text-dim">
      <UserPlus className="h-3 w-3" />
    </div>
  )
}

/**
 * Full-width Bottom Visual Director Dock for the Visual Novel Scene Director.
 * - Always-visible 1-click Speaker & Cast Bar right above the dock tabs
 * - Zero dropdowns: direct visual portrait grid, expression memory, VFX pickers, camera rig, transitions, and 3-channel audio
 */
export function VnDirectorDock({
  node,
  boardTitle,
  line,
  lineIndex,
  activeMember,
  cast,
  characters,
  savedPortraits,
  hasPortraitOverride,
  inheritedContinuousEffects,
  inheritedProps = [],
  selectedPropId = null,
  onSelectProp,
  onCueInheritedProp,
  cameraInherited,
  effectiveCamera,
  onPatchNodeData,
  onUpdateLine,
  onPickNarrator,
  onPickDynamicActor,
  onPickCastMember,
  onPickCharacter,
  onCreateCustomSpeaker,
  onClearPortrait,
  onToggleExitSlot,
  onTriggerImpactReplay,
  stageSlots,
  modalSection
}: {
  node: StoryNode
  boardTitle: string
  line: StoryDialogueLine
  lineIndex: number
  activeMember: SceneCastMember | null
  cast: readonly SceneCastMember[]
  characters: readonly DirectorCharacterChoice[]
  savedPortraits: readonly string[]
  hasPortraitOverride: boolean
  inheritedContinuousEffects: readonly VisualEffectInstance[]
  inheritedProps?: readonly StageProp[]
  selectedPropId?: string | null
  onSelectProp?: (id: string | null) => void
  onCueInheritedProp?: (prop: StageProp, cueAnim: StagePropCueAnim) => void
  cameraInherited: boolean
  effectiveCamera: StageCamera | null
  onPatchNodeData: (patch: Partial<StoryNodeData>) => void
  onUpdateLine: (patch: Partial<StoryDialogueLine>) => void
  onPickNarrator: () => void
  onPickDynamicActor: (actor: DynamicActorDef) => void
  onPickCastMember: (member: SceneCastMember) => void
  onPickCharacter: (ch: DirectorCharacterChoice) => void
  onCreateCustomSpeaker: (custom: { name: string; portrait?: string; defaultSide: StageSlotSide }) => void
  onClearPortrait: () => void
  onToggleExitSlot: (side: StageSlotSide) => void
  onTriggerImpactReplay: () => void
  stageSlots?: ResolvedStageSlots | null
  /** When set, renders cleanly inside a focused floating stage Slate instead of a docked bottom panel. */
  modalSection?: VnDirectorToolModal
}) {
  const isModal = Boolean(modalSection)
  const [tab, setTab] = useState<DockTab>('staging')
  const [stageSubTab, setStageSubTab] = useState<StageSubTab>('art')
  const [lineSubTab, setLineSubTab] = useState<LineSubTab>('fx')
  const [cueSubTab, setCueSubTab] = useState<CueSubTab>('fx')
  const isCueOnly = Boolean(line.cueOnly)

  useEffect(() => {
    if (!modalSection) return
    if (modalSection === 'cast') {
      setTab('staging')
    } else if (modalSection === 'props') {
      if (isCueOnly) {
        setTab('staging')
        setCueSubTab('props')
      } else {
        setTab('line_fx')
        setLineSubTab('props')
      }
    } else if (modalSection === 'camera') {
      if (isCueOnly) {
        setTab('staging')
        setCueSubTab('camera')
      } else {
        setTab('line_fx')
        setLineSubTab('camera')
      }
    } else if (modalSection === 'line_fx') {
      if (isCueOnly) {
        setTab('staging')
        setCueSubTab('fx')
      } else {
        setTab('line_fx')
        setLineSubTab('fx')
      }
    } else if (modalSection === 'scene_fx') {
      setTab('scene_fx')
      setStageSubTab('fx')
    } else if (modalSection === 'audio') {
      setTab('audio')
    }
  }, [modalSection, isCueOnly])
  const [savingPreset, setSavingPreset] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [savedDockHeight, setSavedDockHeight] = useViewPlace<number>('vnDirector.dockHeight', 272)
  const [dockCollapsed, setDockCollapsed] = useViewPlace<boolean>('vnDirector.dockCollapsed', false)
  const [liveDockHeight, setLiveDockHeight] = useState<number | null>(null)
  const [charQuery, setCharQuery] = useState('')
  const [customName, setCustomName] = useState('')
  const [customPortrait, setCustomPortrait] = useState<string | undefined>(undefined)
  const { presets, saveFromNode, removePreset } = useArtLayerPresets()

  const dockHeight = liveDockHeight ?? Math.max(140, Math.min(640, savedDockHeight))

  const toggleDockCollapsed = () => {
    setDockCollapsed(!dockCollapsed)
  }

  const startResizeDock = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    if (dockCollapsed) setDockCollapsed(false)
    const startY = e.clientY
    const startH = dockHeight
    let latest = startH
    const maxH = Math.round(window.innerHeight * 0.65)
    const onMove = (ev: PointerEvent) => {
      latest = Math.max(140, Math.min(maxH, Math.round(startH + (startY - ev.clientY))))
      setLiveDockHeight(latest)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setLiveDockHeight(null)
      setSavedDockHeight(latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const d = node.data
  const effectiveSheet = activeMember?.sheetId ?? line.speakerSheet?.trim()
  const activeSheetVisuals = useSheetVisuals(effectiveSheet && !isDynamicActorRef(effectiveSheet) ? effectiveSheet : null)
  const expressionStates = useMemo(() => {
    const map = activeSheetVisuals?.expressions ?? {}
    const list: { key: string; label: string; hasMedia: boolean; assetId?: string }[] = POSE_OPTIONS.map((p) => ({
      key: p.value,
      label: p.label,
      hasMedia: Boolean(map[p.value]?.assetId),
      assetId: map[p.value]?.assetId
    }))
    const seen = new Set(list.map((x) => x.key))
    for (const [k, v] of Object.entries(map)) {
      if (!seen.has(k)) {
        seen.add(k)
        list.push({ key: k, label: k.replace(/[_-]+/g, ' '), hasMedia: Boolean(v.assetId), assetId: v.assetId })
      }
    }
    return list
  }, [activeSheetVisuals])
  const hasAnySpeaker = !isCueOnly && Boolean(activeMember || effectiveSheet || line.speakerName?.trim() || line.speakerImage?.trim())
  const effectiveSide: StageSlotSide = line.standeeSide ?? activeMember?.defaultSide ?? 'left'

  const filteredChars = useMemo(() => {
    const q = charQuery.trim().toLowerCase()
    if (!q) return characters
    return characters.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
  }, [characters, charQuery])

  const sceneEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: d.weather,
        moodPreset: d.moodPreset,
        moodStrength: d.moodStrength,
        effects: d.effects
      }),
    [d.weather, d.moodPreset, d.moodStrength, d.effects]
  )
  const sceneCamera = useMemo(() => resolveStageCamera(d.camera, d.cameraMove), [d.camera, d.cameraMove])
  const audioValue = useMemo(
    () => resolveLegacyAudioPatch(d.audio, d.ambientTrack, d.audioAction),
    [d.audio, d.ambientTrack, d.audioAction]
  )

  const lineFxBadge =
    (line.effects?.length ?? 0) +
    (line.sfx?.length ?? 0) +
    (line.image ? 1 : 0) +
    (line.removeEffects?.length ?? 0) +
    (line.clearEffects ? 1 : 0) +
    (line.cameraReset || (line.camera && !isDefaultStageCamera(line.camera)) ? 1 : 0)

  const turnOffInheritedEffect = (effectId: string) => {
    const cur = line.removeEffects ?? []
    if (cur.includes(effectId)) return
    onUpdateLine({ removeEffects: [...cur, effectId] })
  }

  const undoRemoveEffect = (effectId: string) => {
    const next = (line.removeEffects ?? []).filter((id) => id !== effectId)
    onUpdateLine({ removeEffects: next.length ? next : undefined })
  }

  const renderCameraControls = (heading: string) => {
    const isResetActive = Boolean(line.cameraReset)
    const activeCam = line.camera ?? (cameraInherited ? effectiveCamera : undefined)
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 font-label text-[9px] font-bold caps-10 text-accent-soft">
            <Camera className="h-3 w-3" /> {heading}
            {cameraInherited && !line.camera && !line.cameraReset && (
              <span className="font-data text-[8.5px] normal-case text-tint-cyan">
                (holding {(effectiveCamera?.zoom ?? 1).toFixed(2)}×)
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              title="Smoothly zoom back out / reset camera to Wide Shot"
              onClick={() =>
                onUpdateLine({
                  camera: undefined,
                  cameraReset: !isResetActive || undefined
                })
              }
              className={cn(
                'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                isResetActive
                  ? 'border-tint-cyan bg-tint-cyan/20 text-tint-cyan'
                  : 'border-line/50 tone-well-60 text-dim hover:border-tint-cyan hover:text-ink'
              )}
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Wide / Reset</span>
            </button>
            {QUICK_CAMERA_SHOTS.map((shot) => (
              <button
                key={shot.id}
                type="button"
                title={`Zoom camera onto ${shot.label} (persists until changed or reset)`}
                onClick={() => onUpdateLine({ camera: shot.camera, cameraReset: undefined })}
                className={cn(
                  'h-5 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                  line.camera &&
                    Math.abs((line.camera.focusX ?? 50) - (shot.camera.focusX ?? 50)) < 3 &&
                    (line.camera.zoom ?? 1) >= 1.7
                    ? 'border-accent bg-accent/18 text-accent'
                    : 'border-line/50 tone-well-60 text-dim hover:border-accent hover:text-ink'
                )}
              >
                {shot.label}
              </button>
            ))}
          </div>
        </div>
        <CameraDirectorPanel
          value={activeCam}
          backdropImage={line.image ?? d.image}
          onChange={(camera) => onUpdateLine({ camera, cameraReset: undefined })}
        />
      </div>
    )
  }

  const renderHeldFxStrip = () => {
    const removed = line.removeEffects ?? []
    if (!inheritedContinuousEffects.length && !removed.length && !line.clearEffects) return null
    return (
      <div className="flex flex-wrap items-center gap-1 border border-line/40 tone-well-60 px-2 py-1">
        {inheritedContinuousEffects.length > 0 && (
          <>
            <span className="font-label text-[8.5px] font-bold caps-8 text-tint-cyan">Holding:</span>
            {inheritedContinuousEffects.map((ef) => (
              <span
                key={ef.id}
                className="inline-flex items-center gap-1 border border-tint-cyan/45 tone-panel-80 px-1.5 py-0.5 font-ui text-[9.5px] text-ink"
              >
                {visualEffectDef(ef.id)?.label ?? ef.id}
                <button
                  type="button"
                  title={`Turn off ${visualEffectDef(ef.id)?.label ?? ef.id} starting on this line`}
                  onClick={() => turnOffInheritedEffect(ef.id)}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </>
        )}
        {removed.map((id) => (
          <span
            key={`off-${id}`}
            className="inline-flex items-center gap-1 border border-alert/45 bg-alert/10 px-1.5 py-0.5 font-ui text-[9.5px] text-alert"
          >
            Off: {visualEffectDef(id)?.label ?? id}
            <button
              type="button"
              title="Keep this effect on instead"
              onClick={() => undoRemoveEffect(id)}
              className="hover:text-ink cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <button
          type="button"
          title="Clear all held Beat/scene continuous FX starting here"
          onClick={() => onUpdateLine({ clearEffects: !line.clearEffects || undefined })}
          className={cn(
            'ml-auto border px-1.5 py-0.5 font-ui text-[9px] font-semibold cursor-pointer',
            line.clearEffects
              ? 'border-alert bg-alert/15 text-alert'
              : 'border-line/45 tone-panel-80 text-dim hover:border-alert hover:text-alert'
          )}
        >
          {line.clearEffects ? 'Clearing All FX' : 'Clear All FX'}
        </button>
      </div>
    )
  }

  const artCount = (d.image ? 1 : 0) + (d.overlayImage ? 1 : 0) + (d.frameImage ? 1 : 0)
  const scenePropCount = d.props?.length ?? 0
  const linePropCount = (line.props?.length ?? 0) + (line.removePropIds?.length ?? 0)
  const cameraActive = Boolean(sceneCamera && !isDefaultStageCamera(sceneCamera))
  const transActive = Boolean(d.enterFx || d.exitFx || d.letterbox || d.typewriter || d.autoAdvanceMs)
  const sceneFxBadge =
    sceneEffects.length +
    scenePropCount +
    (d.overlayImage ? 1 : 0) +
    (d.frameImage ? 1 : 0) +
    (cameraActive ? 1 : 0) +
    (d.letterbox ? 1 : 0) +
    (d.textLayout ? 1 : 0)

  const lineFxCount =
    (line.effects?.length ?? 0) +
    (line.sfx?.length ?? 0) +
    (line.removeEffects?.length ?? 0) +
    (line.clearEffects ? 1 : 0) +
    linePropCount
  const lineCameraActive = Boolean(line.cameraReset || (line.camera && !isDefaultStageCamera(line.camera)))
  const lineOverrideCount = (line.speakerName?.trim() ? 1 : 0) + (line.image ? 1 : 0)

  const STAGE_SUBTABS: readonly { id: StageSubTab; label: string; icon: ReactNode; count?: number; activeDot?: boolean }[] = [
    { id: 'art', label: 'Art & Layers', icon: <Layers className="h-3 w-3" />, count: artCount },
    { id: 'props', label: 'Props & Text', icon: <MousePointerClick className="h-3 w-3" />, count: scenePropCount, activeDot: Boolean(d.textLayout) },
    { id: 'fx', label: 'Visual FX', icon: <Sparkles className="h-3 w-3" />, count: sceneEffects.length },
    { id: 'camera', label: 'Camera', icon: <Camera className="h-3 w-3" />, activeDot: cameraActive },
    { id: 'transitions', label: 'Transitions & Pacing', icon: <Clapperboard className="h-3 w-3" />, activeDot: transActive }
  ]

  const toggleRemoveInheritedProp = (propId: string) => {
    const cur = line.removePropIds ?? []
    const next = cur.includes(propId) ? cur.filter((x) => x !== propId) : [...cur, propId]
    onUpdateLine({ removePropIds: next.length ? next : undefined })
  }

  const effectiveCollapsed = isModal ? false : dockCollapsed

  return (
    <div
      style={isModal || effectiveCollapsed ? undefined : { height: dockHeight }}
      className={cn(
        'relative flex flex-col',
        isModal
          ? 'min-h-0 flex-1'
          : 'shrink-0 border-t border-line/60 tone-panel-85'
      )}
    >
      {/* Top Drag-Resize Sash (dock mode only) */}
      {!isModal && (
        <div
          title="Drag to resize bottom panel"
          onPointerDown={startResizeDock}
          className="absolute inset-x-0 -top-0.5 z-20 h-1.5 cursor-row-resize hover:bg-accent/55"
        />
      )}

      {/* Dock Header: Full mode tabs in dock mode; ultra-focused scope toggle inside floating Slate */}
      {!isModal ? (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/45 tone-well-70 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={effectiveCollapsed ? 'Expand bottom director panel' : 'Collapse bottom director panel'}
            onClick={toggleDockCollapsed}
            className="flex h-6 w-6 items-center justify-center border border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-accent cursor-pointer"
          >
            {effectiveCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title={isCueOnly ? 'Edit cue timing, FX & camera' : 'Pick speaker, portrait & stage slot'}
            onClick={() => {
              setTab('staging')
              if (effectiveCollapsed) toggleDockCollapsed()
            }}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              tab === 'staging' && !effectiveCollapsed
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            {isCueOnly ? <Zap className="h-3.5 w-3.5 text-accent" /> : <Users className="h-3.5 w-3.5 text-accent" />}
            <span>{isCueOnly ? 'Cue VFX & Cam' : 'Cast & Expressions'}</span>
          </button>
          {!isCueOnly && (
            <button
              type="button"
              title="Per-line visual FX, SFX & camera shot"
              onClick={() => {
                setTab('line_fx')
                if (effectiveCollapsed) toggleDockCollapsed()
              }}
              className={cn(
                'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
                tab === 'line_fx' && !effectiveCollapsed
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
              )}
            >
              <Zap className="h-3.5 w-3.5 text-accent" />
              <span>Line FX &amp; Cam</span>
              {lineFxBadge > 0 && <span className="font-data text-[9.5px] text-accent">{lineFxBadge}</span>}
            </button>
          )}
          <button
            type="button"
            title="Scene-wide backdrop, FX, camera & transitions"
            onClick={() => {
              setTab('scene_fx')
              if (effectiveCollapsed) toggleDockCollapsed()
            }}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              tab === 'scene_fx' && !effectiveCollapsed
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>Scene Stage &amp; FX</span>
            {sceneFxBadge > 0 && <span className="font-data text-[9.5px] text-accent">{sceneFxBadge}</span>}
          </button>
          <button
            type="button"
            title="Scene music, ambience & one-shot SFX"
            onClick={() => {
              setTab('audio')
              if (effectiveCollapsed) toggleDockCollapsed()
            }}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              tab === 'audio' && !effectiveCollapsed
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
            )}
          >
            <Music className="h-3.5 w-3.5 text-accent" />
            <span>Scene Audio</span>
            {hasStageAudioPatch(audioValue) && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
          </button>
        </div>

        {/* Always-Visible 1-Click Speaker Switcher Strip */}
        {!isCueOnly && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onPickNarrator}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                !hasAnySpeaker
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <BookOpen className="h-3 w-3" />
              <span>Narrator</span>
            </button>
            {SPEAKABLE_DYNAMIC.slice(0, 2).map((actor) => {
              const active = effectiveSheet === actor.token
              return (
                <button
                  key={actor.token}
                  type="button"
                  title={actor.hint}
                  onClick={() => onPickDynamicActor(actor)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                    active
                      ? 'border-tint-cyan bg-tint-cyan/18 text-ink'
                      : 'border-line/45 tone-panel-80 text-tint-cyan hover:border-tint-cyan'
                  )}
                >
                  {actor.token === '@player' ? <UserCheck className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                  <span>{actor.shortLabel}</span>
                </button>
              )
            })}
            {cast
              .filter((m) => m.sheetId !== '@player' && m.sheetId !== '@party:companion')
              .slice(0, 5)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onPickCastMember(m)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border pl-0.5 pr-2 font-ui text-[10px] font-semibold cursor-pointer',
                    activeMember?.id === m.id
                      ? 'border-accent bg-accent/15 text-ink'
                      : 'border-line/45 tone-panel-80 text-ink hover:border-accent'
                  )}
                >
                  <ChipAvatar member={m} size={18} />
                  <span className="max-w-[90px] truncate">{m.name}</span>
                </button>
              ))}
          </div>
        )}
      </div>
      ) : modalSection === 'camera' || modalSection === 'props' ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/45 tone-well-70 px-3 py-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (isCueOnly) {
                  setTab('staging')
                  setCueSubTab(modalSection === 'camera' ? 'camera' : 'props')
                } else {
                  setTab('line_fx')
                  setLineSubTab(modalSection === 'camera' ? 'camera' : 'props')
                }
              }}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                tab !== 'scene_fx'
                  ? 'border-accent bg-accent/18 text-ink'
                  : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <span>Line #{lineIndex + 1}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('scene_fx')
                setStageSubTab(modalSection === 'camera' ? 'camera' : 'props')
              }}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                tab === 'scene_fx'
                  ? 'border-accent bg-accent/18 text-ink'
                  : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <span>Scene-Wide Base</span>
            </button>
          </div>
          <span className="font-ui text-[10px] text-faint">Drag header to move · Live preview</span>
        </div>
      ) : modalSection === 'cast' && !isCueOnly ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-line/45 tone-well-70 px-3 py-1.5">
          <button
            type="button"
            onClick={onPickNarrator}
            className={cn(
              'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
              !hasAnySpeaker
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
            )}
          >
            <BookOpen className="h-3 w-3" />
            <span>Narrator</span>
          </button>
          {SPEAKABLE_DYNAMIC.slice(0, 2).map((actor) => {
            const active = effectiveSheet === actor.token
            return (
              <button
                key={actor.token}
                type="button"
                onClick={() => onPickDynamicActor(actor)}
                className={cn(
                  'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                )}
              >
                {actor.token === '@player' ? <UserCheck className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                <span>{actor.shortLabel}</span>
              </button>
            )
          })}
          {cast
            .filter((m) => m.sheetId !== '@player' && m.sheetId !== '@party:companion')
            .slice(0, 6)
            .map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onPickCastMember(m)}
                className={cn(
                  'inline-flex h-6 items-center gap-1 border pl-0.5 pr-2 font-ui text-[10px] font-semibold cursor-pointer',
                  activeMember?.id === m.id
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-panel-80 text-ink hover:border-accent'
                )}
              >
                <ChipAvatar member={m} size={18} />
                <span className="max-w-[90px] truncate">{m.name}</span>
              </button>
            ))}
        </div>
      ) : null}

      {/* Dock Body (hidden cleanly when collapsed) */}
      {!effectiveCollapsed && (
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {/* TAB 1A: STAGE CUE CONTROLS — Split cleanly into Timing & FX | Camera Shot */}
        {tab === 'staging' && isCueOnly && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCueSubTab('fx')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    cueSubTab === 'fx'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <Sparkles className={cn('h-3 w-3', cueSubTab === 'fx' ? 'text-accent' : 'text-dim')} />
                  <span>Timing &amp; FX</span>
                  {lineFxCount > 0 && <span className="font-data text-[9.5px] text-accent">{lineFxCount}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setCueSubTab('props')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    cueSubTab === 'props'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <MousePointerClick className={cn('h-3 w-3', cueSubTab === 'props' ? 'text-accent' : 'text-dim')} />
                  <span>Props</span>
                  {linePropCount > 0 && <span className="font-data text-[9.5px] text-accent">{linePropCount}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setCueSubTab('camera')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    cueSubTab === 'camera'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <Camera className={cn('h-3 w-3', cueSubTab === 'camera' ? 'text-accent' : 'text-dim')} />
                  <span>Camera Shot</span>
                  {lineCameraActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-label text-[9px] font-bold caps-8 text-accent">Advance</span>
                <div className="inline-flex gap-1">
                  {CUE_HOLD_PRESETS.map((p) => (
                    <button
                      key={p.ms}
                      type="button"
                      title={p.title}
                      onClick={() => onUpdateLine({ cueHoldMs: p.ms })}
                      className={cn(
                        'h-6 border px-2 font-data text-[10px] font-semibold cursor-pointer',
                        (line.cueHoldMs ?? -1) === p.ms
                          ? 'border-accent bg-accent/20 text-accent'
                          : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {cueSubTab === 'fx' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-faint">
                    Continuous FX (Vignette, Rain, Lighting) stay active for the whole Beat until turned off.
                  </span>
                  <SfxStrip sfx={line.sfx} onChange={(sfx) => onUpdateLine({ sfx })} />
                </div>
                {renderHeldFxStrip()}
                <VisualEffectsPicker
                  effects={line.effects ?? []}
                  compact
                  onChange={(effects) => onUpdateLine({ effects: effects.length ? effects : undefined })}
                  onPreviewImpact={onTriggerImpactReplay}
                />
              </div>
            )}

            {cueSubTab === 'props' && (
              <StagePropsEditorPanel
                titleContext={`${node.title} · Cue #${lineIndex + 1}`}
                props={line.props ?? []}
                inheritedProps={inheritedProps}
                removedPropIds={line.removePropIds ?? []}
                showTextLayout={false}
                selectedPropId={selectedPropId}
                onSelectProp={onSelectProp}
                onChangeProps={(next) => onUpdateLine({ props: next.length ? next : undefined })}
                onToggleRemoveInherited={toggleRemoveInheritedProp}
                onCueInheritedProp={onCueInheritedProp}
                onPreviewCue={onTriggerImpactReplay}
              />
            )}

            {cueSubTab === 'camera' && renderCameraControls('Cue Camera Shot (Holds Until Changed / Reset)')}
          </div>
        )}

        {/* TAB 1B: VISUAL CAST & EXPRESSIONS PICKER (Zero Dropdowns!) */}
        {tab === 'staging' && !isCueOnly && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_270px]">
            {/* Left: Visual Character Portrait Grid (Click ANY character to assign immediately) */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex w-60 items-center gap-1.5 border border-line/55 tone-well-80 px-2 py-1">
                  <Search className="h-3 w-3 shrink-0 text-dim" />
                  <input
                    type="text"
                    value={charQuery}
                    onChange={(e) => setCharQuery(e.target.value)}
                    placeholder="Filter characters & NPCs…"
                    className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
                  />
                  {charQuery && (
                    <button type="button" onClick={() => setCharQuery('')} className="text-dim hover:text-ink cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Live Party Slot Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {SPEAKABLE_DYNAMIC.slice(2).map((actor) => (
                    <button
                      key={actor.token}
                      type="button"
                      title={actor.hint}
                      onClick={() => onPickDynamicActor(actor)}
                      className={cn(
                        'inline-flex h-6 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                        effectiveSheet === actor.token
                          ? 'border-tint-cyan bg-tint-cyan/18 text-ink'
                          : 'border-line/45 tone-well-60 text-dim hover:border-tint-cyan hover:text-ink'
                      )}
                    >
                      <Users className="h-2.5 w-2.5 text-tint-cyan" />
                      <span>{actor.shortLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 xl:grid-cols-7">
                {filteredChars.map((ch) => {
                  const active = effectiveSheet === ch.id
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onPickCharacter(ch)}
                      className={cn(
                        'flex flex-col items-center gap-1 border p-1 text-center transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent/15'
                          : 'border-line/45 tone-well-60 hover:border-accent'
                      )}
                    >
                      <div className="h-12 w-12 overflow-hidden border border-line/40 bg-bg">
                        {ch.image ? (
                          <AssetMedia id={ch.image} className="h-full w-full object-cover object-top" />
                        ) : (
                          <CharacterAvatar sheetId={ch.id} size={48} />
                        )}
                      </div>
                      <span className="line-clamp-1 w-full font-display text-[9.5px] font-bold text-ink">
                        {ch.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Right: Active Speaker (OR Narrator!) Portrait, Slot, Flip & Expressions + Custom Voice */}
            <div className="flex flex-col gap-2.5 border-l border-line/40 pl-3">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-label text-[9px] font-bold caps-10 text-accent">
                    {hasAnySpeaker ? `Line #${lineIndex + 1} Portrait & Slot` : `Narrator Portrait & Slot`}
                  </span>
                  <StageSlotGridPicker
                    value={effectiveSide}
                    slots={stageSlots}
                    onChange={(s) => onUpdateLine({ standeeSide: s })}
                    side="bottom"
                    align="end"
                    compact
                  />
                </div>

                  {/* Scene Expression Memory Tiles */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {savedPortraits.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onUpdateLine({ speakerImage: pid })}
                        className={cn(
                          'h-10 w-10 overflow-hidden border cursor-pointer',
                          line.speakerImage === pid ? 'border-accent ring-1 ring-accent' : 'border-line/50 hover:border-accent'
                        )}
                      >
                        <AssetMedia id={pid} className="h-full w-full object-cover object-top" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={(e) =>
                        openArtMenu(e, {
                          title: `${hasAnySpeaker ? 'Portrait' : 'Narrator Portrait'} — Line #${lineIndex + 1}`,
                          prompt: `${line.speakerName || activeMember?.name || node.title} portrait`.trim(),
                          currentImage: line.speakerImage || activeMember?.portrait || null,
                          onPicked: (assetId) => onUpdateLine({ speakerImage: assetId || undefined })
                        })
                      }
                      className="inline-flex h-10 items-center gap-1 border border-dashed border-accent/60 tone-well-60 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent/12 cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Portrait…</span>
                    </button>
                    {hasPortraitOverride && (
                      <button
                        type="button"
                        onClick={onClearPortrait}
                        className="inline-flex h-10 items-center gap-1 border border-alert/45 bg-alert/10 px-2 font-ui text-[10px] font-semibold text-alert hover:bg-alert/20 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {/* Sheet Mood / Expression States & Mirror/Flip */}
                  <div className="flex flex-col gap-1 border-t border-line/30 pt-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-label text-[8.5px] font-bold caps-8 text-dim">
                        Mood / Expression
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          title="Mirror speaker horizontally on this line"
                          onClick={() => onUpdateLine({ speakerFlipX: !line.speakerFlipX })}
                          className={cn(
                            'inline-flex h-5 items-center gap-0.5 border px-1.5 font-ui text-[9px] font-semibold cursor-pointer',
                            line.speakerFlipX
                              ? 'border-accent bg-accent/18 text-accent'
                              : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
                          )}
                        >
                          <FlipHorizontal2 className="h-2.5 w-2.5" />
                          <span>Flip X</span>
                        </button>
                        <button
                          type="button"
                          title="Flip speaker vertically on this line"
                          onClick={() => onUpdateLine({ speakerFlipY: !line.speakerFlipY })}
                          className={cn(
                            'inline-flex h-5 items-center gap-0.5 border px-1.5 font-ui text-[9px] font-semibold cursor-pointer',
                            line.speakerFlipY
                              ? 'border-accent bg-accent/18 text-accent'
                              : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
                          )}
                        >
                          <FlipVertical2 className="h-2.5 w-2.5" />
                          <span>Flip Y</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateLine({ speakerExpression: undefined })}
                        className={cn(
                          'h-5 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                          !line.speakerExpression
                            ? 'border-accent bg-accent/18 text-accent'
                            : 'border-line/45 tone-well-60 text-dim hover:border-accent hover:text-ink'
                        )}
                      >
                        Default
                      </button>
                      {expressionStates.map((st) => {
                        const active = line.speakerExpression === st.key
                        return (
                          <button
                            key={st.key}
                            type="button"
                            title={
                              st.hasMedia
                                ? `Use "${st.label}" override media from Character Sheet`
                                : `Set mood "${st.label}" (uses Character Sheet override if configured)`
                            }
                            onClick={() =>
                              onUpdateLine({
                                speakerExpression: active ? undefined : st.key,
                                ...(st.hasMedia ? { speakerImage: undefined } : {})
                              })
                            }
                            className={cn(
                              'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold capitalize cursor-pointer',
                              active
                                ? 'border-accent bg-accent/20 text-accent'
                                : st.hasMedia
                                  ? 'border-tint-cyan/55 bg-tint-cyan/10 text-ink hover:border-accent'
                                  : 'border-line/40 tone-well-60 text-dim hover:border-accent hover:text-ink'
                            )}
                          >
                            {st.hasMedia && <span className="h-1.5 w-1.5 rounded-full bg-tint-cyan" />}
                            <span>{st.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Dismiss Stage Slot Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-ui text-[9.5px] text-faint">Exit slot:</span>
                    {SLOTS.map((s) => {
                      const exiting = (line.exitSlots ?? []).includes(s)
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => onToggleExitSlot(s)}
                          className={cn(
                            'border px-1.5 py-0.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                            exiting
                              ? 'border-alert bg-alert/15 text-alert'
                              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                          )}
                        >
                          {SLOT_LONG[s]}
                        </button>
                      )
                    })}
                  </div>
                </div>

              {/* Quick Custom / Non-Character Voice Adder */}
              <form
                className="flex flex-col gap-1.5 border-t border-line/35 pt-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const clean = customName.trim()
                  if (!clean) return
                  onCreateCustomSpeaker({
                    name: clean,
                    ...(customPortrait ? { portrait: customPortrait } : {}),
                    defaultSide: effectiveSide
                  })
                  setCustomName('')
                  setCustomPortrait(undefined)
                }}
              >
                <span className="font-label text-[9px] font-bold caps-10 text-faint">Custom Voice (No Sheet)</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Optional portrait for custom voice"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `Custom Voice Portrait`,
                        prompt: customName || 'RPG character portrait',
                        currentImage: customPortrait ?? null,
                        onPicked: (assetId) => setCustomPortrait(assetId || undefined)
                      })
                    }
                    className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border border-line/55 tone-well-80 hover:border-accent cursor-pointer"
                  >
                    {customPortrait ? (
                      <AssetMedia id={customPortrait} className="h-full w-full object-cover object-top" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-faint" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Guard, Whisper, God…"
                    className="h-7 min-w-0 flex-1 border border-line/55 tone-well-80 px-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!customName.trim()}
                    className="h-7 border border-accent bg-accent/15 px-2 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-35 cursor-pointer"
                  >
                    Use
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: LINE FX, CAMERA & OVERRIDES — Split cleanly into 3 Sub-Tabs */}
        {tab === 'line_fx' && !isCueOnly && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setLineSubTab('fx')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    lineSubTab === 'fx'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <Sparkles className={cn('h-3 w-3', lineSubTab === 'fx' ? 'text-accent' : 'text-dim')} />
                  <span>Visual FX &amp; SFX</span>
                  {lineFxCount > 0 && <span className="font-data text-[9.5px] text-accent">{lineFxCount}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setLineSubTab('props')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    lineSubTab === 'props'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <MousePointerClick className={cn('h-3 w-3', lineSubTab === 'props' ? 'text-accent' : 'text-dim')} />
                  <span>Props &amp; Text</span>
                  {linePropCount > 0 && <span className="font-data text-[9.5px] text-accent">{linePropCount}</span>}
                  {line.textLayout && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLineSubTab('camera')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    lineSubTab === 'camera'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <Camera className={cn('h-3 w-3', lineSubTab === 'camera' ? 'text-accent' : 'text-dim')} />
                  <span>Camera &amp; Framing</span>
                  {lineCameraActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLineSubTab('overrides')}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                    lineSubTab === 'overrides'
                      ? 'border-accent bg-accent/18 text-ink'
                      : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <SlidersHorizontal className={cn('h-3 w-3', lineSubTab === 'overrides' ? 'text-accent' : 'text-dim')} />
                  <span>Line Overrides</span>
                  {lineOverrideCount > 0 && <span className="font-data text-[9.5px] text-accent">{lineOverrideCount}</span>}
                </button>
              </div>
              {lineSubTab === 'fx' && <SfxStrip sfx={line.sfx} onChange={(sfx) => onUpdateLine({ sfx })} />}
            </div>

            {lineSubTab === 'fx' && (
              <div className="flex flex-col gap-2">
                {renderHeldFxStrip()}
                <VisualEffectsPicker
                  effects={line.effects ?? []}
                  compact
                  onChange={(effects) => onUpdateLine({ effects: effects.length ? effects : undefined })}
                  onPreviewImpact={onTriggerImpactReplay}
                />
              </div>
            )}

            {lineSubTab === 'props' && (
              <StagePropsEditorPanel
                titleContext={`${node.title} · Line #${lineIndex + 1}`}
                props={line.props ?? []}
                inheritedProps={inheritedProps}
                removedPropIds={line.removePropIds ?? []}
                textLayout={line.textLayout}
                showTextLayout
                selectedPropId={selectedPropId}
                onSelectProp={onSelectProp}
                onChangeProps={(next) => onUpdateLine({ props: next.length ? next : undefined })}
                onToggleRemoveInherited={toggleRemoveInheritedProp}
                onCueInheritedProp={onCueInheritedProp}
                onChangeTextLayout={(textLayout) => onUpdateLine({ textLayout })}
                onPreviewCue={onTriggerImpactReplay}
              />
            )}

            {lineSubTab === 'camera' && renderCameraControls('Line Camera Shot (Holds For Beat Until Changed / Reset)')}

            {lineSubTab === 'overrides' && (
              <div className="flex flex-wrap items-start gap-4">
                <div className="flex w-64 flex-col gap-1">
                  <span className="font-label text-[9px] font-bold caps-10 text-accent-soft">Speaker Display Name</span>
                  <StoryLinkInput
                    value={line.speakerName ?? ''}
                    onValue={(next) => onUpdateLine({ speakerName: next.trim() ? next : undefined })}
                    placeholder="Override speaker name or {{var}}…"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[9px] font-bold caps-10 text-accent-soft">Line Backdrop Override</span>
                  <div className="inline-flex items-center border border-line/50 tone-well-70">
                    <button
                      type="button"
                      title="Override the scene backdrop for this line"
                      onClick={(e) =>
                        openArtMenu(e, {
                          title: `Backdrop Override — Line #${lineIndex + 1}`,
                          prompt: line.text || `${boardTitle} — ${node.title}`,
                          currentImage: line.image || null,
                          onPicked: (assetId) => onUpdateLine({ image: assetId || undefined })
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 px-2.5 font-ui text-[10.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                    >
                      {line.image ? (
                        <span className="h-5 w-8 overflow-hidden border border-line/50">
                          <AssetMedia id={line.image} className="h-full w-full object-cover" />
                        </span>
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5 text-accent" />
                      )}
                      <span>{line.image ? 'Change Line Backdrop' : 'Set Line Backdrop'}</span>
                    </button>
                    {line.image && (
                      <button
                        type="button"
                        title="Clear line backdrop override"
                        onClick={() => onUpdateLine({ image: undefined })}
                        className="flex h-8 w-6 items-center justify-center border-l border-line/40 text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SCENE STAGE & FX — 4 Focused Sub-Tabs matching SceneStudioShell (Zero Wall of Controls!) */}
        {tab === 'scene_fx' && (
          <div className="flex flex-col gap-2.5">
            {/* Sub-Tab Bar + Copy/Paste All Stage & FX */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/35 pb-2">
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
              <DockSectionCopyPaste section="stage_all" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
            </div>

            {/* SUB-TAB 1: ART & LAYERS + VAULT PRESETS */}
            {stageSubTab === 'art' && (
              <div className="flex flex-col gap-2.5">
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
                    <DockSectionCopyPaste section="art" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
                  </div>
                </div>

                {savingPreset && (
                  <div className="flex max-w-md items-center gap-1.5 border border-tint-cyan/45 tone-well-70 p-1.5">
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

                <div className="flex flex-wrap gap-1.5">
                  {presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="inline-flex items-center border border-line/45 tone-well-60 hover:border-accent"
                    >
                      <button
                        type="button"
                        title={`Apply preset "${preset.name}"`}
                        onClick={() => {
                          onPatchNodeData(applyArtPresetToPatch(preset))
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

                <div className="grid max-w-2xl grid-cols-3 gap-2 border-t border-line/35 pt-2">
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
                                prompt: d.text || `${boardTitle} — ${node.title}`,
                                currentImage: val || null,
                                onPicked: (assetId) => onPatchNodeData({ [slot.key]: assetId || undefined })
                              })
                            }
                            className="flex h-full w-full items-center justify-center cursor-pointer hover:brightness-110"
                          >
                            {val ? (
                              <AssetMedia id={val} className="h-full w-full object-cover" />
                            ) : (
                              <ImagePlus className="h-4 w-4 text-faint" />
                            )}
                          </button>
                          {val && (
                            <button
                              type="button"
                              title={`Clear ${slot.label}`}
                              onClick={() => onPatchNodeData({ [slot.key]: undefined })}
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
              </div>
            )}

            {/* SUB-TAB 2: SCENE PROPS, TEXT PLACEMENT & CLICKABLE IMAGE CHOICES */}
            {stageSubTab === 'props' && (
              <StagePropsEditorPanel
                titleContext={node.title}
                props={d.props ?? []}
                textLayout={d.textLayout}
                showTextLayout
                selectedPropId={selectedPropId}
                onSelectProp={onSelectProp}
                onChangeProps={(next) => onPatchNodeData({ props: next.length ? next : undefined })}
                onChangeTextLayout={(textLayout) => onPatchNodeData({ textLayout })}
                onPreviewCue={onTriggerImpactReplay}
              />
            )}

            {/* SUB-TAB 3: VISUAL FX */}
            {stageSubTab === 'fx' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                    Scene Visual Effects Stack
                  </span>
                  <DockSectionCopyPaste section="fx" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
                </div>
                <VisualEffectsPicker
                  effects={sceneEffects}
                  compact
                  onChange={(effects) =>
                    onPatchNodeData({
                      effects: effects.length ? effects : undefined,
                      weather: undefined,
                      moodPreset: undefined,
                      moodStrength: undefined
                    })
                  }
                  onPreviewImpact={onTriggerImpactReplay}
                />
              </div>
            )}

            {/* SUB-TAB 3: CAMERA */}
            {stageSubTab === 'camera' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                    <Camera className="h-3 w-3" /> Scene Camera &amp; Framing
                  </span>
                  <DockSectionCopyPaste section="camera" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
                </div>
                <CameraDirectorPanel
                  value={sceneCamera}
                  backdropImage={d.image}
                  onChange={(camera) => onPatchNodeData({ camera, cameraMove: undefined })}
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
                  <DockSectionCopyPaste section="transitions" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
                </div>
                <VisualTransitionPicker
                  enterFx={d.enterFx}
                  enterMs={d.enterMs}
                  exitFx={d.exitFx}
                  exitMs={d.exitMs}
                  onChange={(patch) => onPatchNodeData(patch)}
                />

                <div className="flex flex-col gap-2 border-t border-line/35 pt-2.5">
                  <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                    <Film className="h-3 w-3" /> Framing &amp; Pacing
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPatchNodeData({ letterbox: !d.letterbox })}
                      className={cn(
                        'h-7 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                        d.letterbox ? 'border-accent bg-accent/15 text-ink' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      Letterbox
                    </button>
                    <button
                      type="button"
                      onClick={() => onPatchNodeData({ typewriter: !d.typewriter })}
                      className={cn(
                        'h-7 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                        d.typewriter ? 'border-accent bg-accent/15 text-ink' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      Typewriter
                    </button>
                    {d.typewriter && (
                      <div className="inline-flex items-center gap-0.5">
                        {TYPE_SPEED_PRESETS.map((sp) => (
                          <button
                            key={sp.label}
                            type="button"
                            onClick={() => onPatchNodeData({ typeSpeedMs: sp.ms })}
                            className={cn(
                              'h-7 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                              (d.typeSpeedMs ?? 18) === sp.ms
                                ? 'border-accent bg-accent/15 text-accent'
                                : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                            )}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="inline-flex items-center gap-0.5">
                      {AUTO_ADVANCE_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => onPatchNodeData({ autoAdvanceMs: p.ms || undefined })}
                          className={cn(
                            'h-7 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                            (d.autoAdvanceMs ?? 0) === p.ms
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 border-t border-line/35 pt-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
                      <Sparkles className="h-3 w-3" /> Player Custom Response (Agent / DM)
                    </span>
                    <button
                      type="button"
                      onClick={() => onPatchNodeData({ allowDmImprov: !d.allowDmImprov })}
                      className={cn(
                        'inline-flex h-7 items-center gap-1.5 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                        d.allowDmImprov
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                      )}
                    >
                      {d.allowDmImprov && <Check className="h-3 w-3" />}
                      Allow custom response
                    </button>
                  </div>
                  {d.allowDmImprov && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex w-44 flex-col gap-1">
                        <span className="font-label text-[9px] font-bold caps-10 text-dim">Save to {`{{var}}`}</span>
                        <StoryLinkInput
                          value={d.varName ?? 'own_words'}
                          onValue={(v) => onPatchNodeData({ varName: v.trim() || undefined })}
                          placeholder="own_words"
                        />
                      </div>
                      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                        <span className="font-label text-[9px] font-bold caps-10 text-dim">Prompt Placeholder</span>
                        <StoryLinkInput
                          value={d.promptPlaceholder ?? ''}
                          onValue={(v) => onPatchNodeData({ promptPlaceholder: v.trim() ? v : undefined })}
                          placeholder="Say or do anything — sent to the agent / DM…"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SCENE 3-CHANNEL AUDIO */}
        {tab === 'audio' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Scene Audio</span>
              <DockSectionCopyPaste section="audio" data={d} fromTitle={node.title} onPaste={onPatchNodeData} />
            </div>
            <AudioCuePanel
              value={audioValue}
              onChange={(audio) =>
                onPatchNodeData({
                  audio,
                  ambientTrack: undefined,
                  audioAction: undefined
                })
              }
            />
          </div>
        )}
      </div>
      )}
    </div>
  )
}
