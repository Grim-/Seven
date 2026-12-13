import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  GripHorizontal,
  ImagePlus,
  Palette,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Smile,
  Timer,
  UserCheck,
  Users,
  X,
  Zap
} from 'lucide-react'
import {
  dynamicActorDef,
  DYNAMIC_ACTOR_DEFS,
  formatSpeakerDisplayName,
  isDynamicActorRef,
  resolveLinePacing,
  resolveStageStateAtLine,
  sceneReveal,
  STAGE_REVEAL_MODES,
  stageRevealMode,
  type DynamicActorDef,
  type SceneCastMember,
  type StageProp,
  type StageSlotActor,
  type StageSlotSide,
  type StageTextLayout,
  type StoryDialogueLine,
  type StoryNodeData
} from '@shared/game/storyboards'
import { isDefaultStageCamera, resolveStageCamera, type StageCamera } from '@shared/stageCamera'
import { resolveActiveEffects } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { findPage, useData, usePage } from '../../../store/data'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { CharacterAvatar } from '../../chat/CharacterAvatar'
import { Markdown } from '../../chat/Markdown'
import { useTextReveal } from '../../play/storyboard/stagePacing'
import { resolveExpressionVisual, useSheetVisuals } from '../../data/sheet/useSheetVisuals'
import { useStageCharacterAvatar } from '../../data/sheet/useExpressionAvatar'
import { AvatarArt } from '../../avatars/AvatarArt'
import { STAGE_ENTER_STYLE, STAGE_EXIT_STYLE, useLeavingActors } from '../../play/storyboard/stagePresence'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openArtMenu, StageBackdrop } from '../../play/stageVisuals'
import {
  resolveTextBoxStyle,
  resolveTextContainerPosition,
  resolveTextFontClass,
  resolveTextPlaqueClass,
  resolveTextToneClass,
  StagePropsLayer
} from '../../play/storyboard/StagePropsLayer'
import { openMenu, Popover } from '../../ui'
import { MarkdownEditor } from '../../data/MarkdownEditor'
import { DialogueBoxStyleEditor } from '../inspector/DialogueBoxStyleEditor'
import { RevealPacingEditor, type RevealPacingValue } from '../inspector/RevealPacingEditor'
import type { DirectorCharacterChoice } from './VnDirectorDock'
import { StageSlotGridPicker } from './StageSlotGridPicker'
import { CharacterLookPicker, lookPickerHandlers, type CharacterLookPatch } from './CharacterLookPicker'

const FRONT_SLOTS: readonly StageSlotSide[] = ['left', 'center', 'right']
const BACK_SLOTS: readonly StageSlotSide[] = ['back_left', 'back_center', 'back_right']
const SLOT_LABEL: Record<StageSlotSide, string> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  back_left: 'Back L',
  back_center: 'Back C',
  back_right: 'Back R'
}
const SPEAKABLE_DYNAMIC = DYNAMIC_ACTOR_DEFS.filter((d) => d.canSpeak)


/** Who to put on stage from an empty slot: someone already in the scene's cast, a character sheet or NPC, or a live actor. */
export type StageCastPick = { member: SceneCastMember } | { character: DirectorCharacterChoice } | { dynamic: DynamicActorDef }

function SlotSpeakerPopover({
  slot,
  cast,
  characters,
  hasActiveSpeaker,
  speakerLabel,
  onMoveCurrentHere,
  onAssignCastAtSlot,
  onAssignDynamicAtSlot,
  onAssignCharacterAtSlot,
  onEnterAtSlot
}: {
  slot: StageSlotSide
  cast: readonly SceneCastMember[]
  characters: readonly DirectorCharacterChoice[]
  hasActiveSpeaker: boolean
  speakerLabel: string
  onMoveCurrentHere: () => void
  onAssignCastAtSlot?: (member: SceneCastMember, side: StageSlotSide) => void
  onAssignDynamicAtSlot?: (actor: DynamicActorDef, side: StageSlotSide) => void
  onAssignCharacterAtSlot?: (ch: DirectorCharacterChoice, side: StageSlotSide) => void
  onEnterAtSlot?: (pick: StageCastPick, side: StageSlotSide) => void
}) {
  const [q, setQ] = useState('')
  const [entering, setEntering] = useState(Boolean(onEnterAtSlot) && hasActiveSpeaker)
  const filtered = characters.filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 12)
  const isBack = slot.startsWith('back_')
  const pickDynamic = (act: DynamicActorDef) =>
    entering && onEnterAtSlot ? onEnterAtSlot({ dynamic: act }, slot) : onAssignDynamicAtSlot?.(act, slot)
  const pickMember = (m: SceneCastMember) =>
    entering && onEnterAtSlot ? onEnterAtSlot({ member: m }, slot) : onAssignCastAtSlot?.(m, slot)
  const pickCharacter = (ch: DirectorCharacterChoice) =>
    entering && onEnterAtSlot ? onEnterAtSlot({ character: ch }, slot) : onAssignCharacterAtSlot?.(ch, slot)

  return (
    <Popover
      side="bottom"
      align="center"
      className="w-64 p-2"
      trigger={
        <span
          title={`Click to bring a character on at ${SLOT_LABEL[slot]}, or make the speaker stand here`}
          className={cn(
            'inline-flex items-center gap-1 border border-dashed px-2.5 py-1 font-ui text-[10px] font-semibold transition-all cursor-pointer',
            isBack
              ? 'border-tint-cyan/45 tone-panel-70 text-tint-cyan/80 opacity-60 hover:border-tint-cyan hover:opacity-100'
              : 'border-line/45 tone-panel-70 text-faint opacity-55 hover:border-accent hover:text-accent hover:opacity-100'
          )}
        >
          <Plus className="h-3 w-3" />
          <span>{SLOT_LABEL[slot]}</span>
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2 font-ui text-[11px]" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-line/35 pb-1">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
              Place at {SLOT_LABEL[slot]}
            </span>
            {hasActiveSpeaker && (
              <button
                type="button"
                onClick={() => {
                  onMoveCurrentHere()
                  close()
                }}
                className="text-[10px] font-semibold text-tint-cyan hover:underline cursor-pointer"
              >
                Move {speakerLabel || 'Speaker'} here
              </button>
            )}
          </div>

          {onEnterAtSlot && (
            <div className="grid grid-cols-2 gap-1">
              {[
                { on: true, label: 'Enters', hint: 'Stage direction: steps on here on this line without speaking' },
                { on: false, label: 'Speaks', hint: 'Becomes the speaker of this line, standing here' }
              ].map((m) => (
                <button
                  key={m.label}
                  type="button"
                  title={m.hint}
                  onClick={() => setEntering(m.on)}
                  className={cn(
                    'h-6 border text-[10px] font-semibold cursor-pointer',
                    entering === m.on ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 text-dim hover:text-ink'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Dynamic live actors + existing cast */}
          <div className="flex flex-wrap gap-1">
            {(onAssignDynamicAtSlot || onEnterAtSlot) &&
              SPEAKABLE_DYNAMIC.slice(0, 2).map((act) => (
                <button
                  key={act.token}
                  type="button"
                  onClick={() => {
                    pickDynamic(act)
                    close()
                  }}
                  className="inline-flex items-center gap-1 border border-tint-cyan/50 bg-tint-cyan/10 px-2 py-0.5 text-[10px] font-semibold text-tint-cyan hover:bg-tint-cyan/25 cursor-pointer"
                >
                  {act.token === '@player' ? <UserCheck className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                  {act.shortLabel}
                </button>
              ))}
            {(onAssignCastAtSlot || onEnterAtSlot) &&
              cast.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    pickMember(m)
                    close()
                  }}
                  className="inline-flex items-center gap-1 border border-line/55 tone-well-70 px-2 py-0.5 text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
                >
                  <span className="max-w-[90px] truncate">{m.name}</span>
                </button>
              ))}
          </div>

          {/* Search all characters */}
          {(onAssignCharacterAtSlot || onEnterAtSlot) && (
            <>
              <div className="flex items-center gap-1.5 border border-line/50 tone-well-80 px-2 py-1">
                <Search className="h-3 w-3 shrink-0 text-dim" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Find character…"
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-ink placeholder:text-faint focus:outline-none"
                />
              </div>
              <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto">
                {filtered.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      pickCharacter(ch)
                      close()
                    }}
                    className="flex items-center gap-1.5 border border-line/40 tone-panel-80 p-1 text-left hover:border-accent cursor-pointer"
                  >
                    {ch.image ? (
                      <div className="h-6 w-6 shrink-0 overflow-hidden bg-bg">
                        <AssetMedia id={ch.image} className="h-full w-full object-cover object-top" />
                      </div>
                    ) : (
                      <CharacterAvatar sheetId={ch.id} size={24} />
                    )}
                    <span className="truncate text-[10.5px] font-semibold text-ink">{ch.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Popover>
  )
}

function DirectorStandeeSlot({
  actor,
  hasPortraitOverride,
  playing,
  onOpenCast,
  onContextMenu,
  onResetPortrait,
  onSetLook,
  ownLook,
  onExitSlot
}: {
  actor: StageSlotActor
  hasPortraitOverride: boolean
  playing: boolean
  onOpenCast?: (e: React.MouseEvent<HTMLElement>) => void
  onContextMenu?: (e: React.MouseEvent<HTMLElement>) => void
  onResetPortrait?: () => void
  /** Set this character's mood / expression and flips on the focused line. */
  onSetLook?: (patch: CharacterLookPatch) => void
  /** What the focused line itself sets for this character (as opposed to what is held from earlier lines). */
  ownLook?: { expression?: string; flipX?: boolean; flipY?: boolean; motion?: number; once?: boolean }
  onExitSlot?: () => void
}) {
  const pages = useData((s) => s.pages)
  const rawSheet = actor.speakerSheet?.trim() || ''
  const dyn = dynamicActorDef(rawSheet)
  const staticSheet = dyn ? '' : rawSheet
  const meta = staticSheet ? findPage(pages, staticSheet) : undefined
  const page = usePage(meta?.id ?? (staticSheet || null))
  const visuals = useSheetVisuals(staticSheet || null)
  const sheetPortrait =
    (page as { portrait?: string; image?: string } | null)?.portrait ??
    (page as { image?: string } | null)?.image ??
    undefined
  const resolved = resolveExpressionVisual(visuals, {
    explicitImage: actor.speakerImage,
    expression: actor.speakerExpression,
    flipX: actor.speakerFlipX,
    flipY: actor.speakerFlipY,
    fallbackImage: sheetPortrait
  })
  const live = useStageCharacterAvatar(staticSheet || null, actor.speakerExpression, resolved, actor.speaking, actor.speakerMotion)
  const portrait = resolved.assetId
  const label = actor.speakerName || dyn?.shortLabel || page?.title || meta?.title || 'Narrator'

  return (
    <div
      className={cn(
        'group/st relative flex h-full flex-col items-center justify-end transition-all duration-300',
        actor.speaking ? 'z-[4] scale-[1.03]' : 'z-[2] scale-[0.95]'
      )}
    >
      <button
        type="button"
        disabled={playing}
        title={
          actor.speaking
            ? `${label} · Click for mood, flips, portrait art and Cast`
            : `${label} (${SLOT_LABEL[actor.slot]}) · Click to exit, set mood or flip`
        }
        onClick={(e) => {
          e.stopPropagation()
          if (!playing) onOpenCast?.(e)
        }}
        onContextMenu={(e) => {
          if (playing || !onContextMenu) return
          e.preventDefault()
          e.stopPropagation()
          onContextMenu(e)
        }}
        className={cn(
          'relative flex h-[92%] w-full max-w-[270px] items-end justify-center overflow-hidden transition-all duration-300',
          !playing ? 'cursor-pointer' : 'cursor-default',
          actor.speaking
            ? 'brightness-100 saturate-100'
            : 'brightness-[0.55] saturate-[0.7] hover:brightness-75'
        )}
      >
        {portrait && live ? (
          <div className="relative h-full w-full [mask-image:linear-gradient(to_bottom,currentColor_72%,transparent_100%)]">
            <AvatarArt avatar={live.avatar} pose={live.pose} />
          </div>
        ) : portrait ? (
          <div
            className="h-full w-full"
            style={{
              transform: `scale(${resolved.flipX ? -1 : 1}, ${resolved.flipY ? -1 : 1})`
            }}
          >
            <AssetMedia
              id={portrait}
              autoPlay
              className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,currentColor_72%,transparent_100%)]"
            />
          </div>
        ) : (
          <div
            className={cn(
              'mb-24 flex h-24 w-24 flex-col items-center justify-center gap-1 border-2',
              dyn?.token === '@player'
                ? 'border-accent/65 bg-accent/15 text-accent'
                : dyn
                  ? 'border-tint-cyan/65 bg-tint-cyan/15 text-tint-cyan'
                  : 'border-line/60 tone-panel-85 text-dim'
            )}
          >
            {dyn?.token === '@player' ? (
              <UserCheck className="h-7 w-7" />
            ) : dyn ? (
              <Users className="h-7 w-7" />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
            <span className="font-label text-[9px] font-bold uppercase">{dyn ? 'Live Actor' : 'Pick Portrait'}</span>
          </div>
        )}

        {!playing && (
          <span className="pointer-events-none absolute bottom-28 inline-flex items-center gap-1 border border-accent/70 tone-panel-95 px-2.5 py-1 font-ui text-[10px] font-semibold text-accent opacity-0 shadow-lg transition-opacity group-hover/st:opacity-100">
            <Users className="h-3 w-3" />
            {actor.speaking ? 'Click: Mood · Flip · Art' : 'Click: Exit · Mood · Flip'}
          </span>
        )}
      </button>

      {/* Top Standee Chrome: Name Badge + Reset Portrait / Exit Stage */}
      {!playing && (
        <div className="absolute top-[30%] z-20 flex flex-wrap items-center justify-center gap-1 p-2 opacity-0 transition-opacity duration-150 delay-500 group-hover/st:opacity-100 group-hover/st:delay-0 group-focus-within/st:opacity-100 group-focus-within/st:delay-0">          <span
            className={cn(
              'border px-2 py-0.5 font-display text-[10px] font-bold shadow',
              actor.speaking
                ? 'border-accent bg-accent text-on-accent'
                : 'border-line/60 tone-panel-90 text-dim'
            )}
          >
            {label}
          </span>
          {onSetLook && (
            <Popover
              side="bottom"
              align="center"
              className="w-72 p-2"
              trigger={
                <span
                  title={`Set ${label}'s mood / expression on this line`}
                  className={cn(
                    'inline-flex h-5 items-center gap-0.5 border px-1.5 font-ui text-[9.5px] font-semibold capitalize cursor-pointer',
                    ownLook?.expression
                      ? 'border-accent bg-accent/20 text-accent'
                      : 'border-line/60 tone-panel-95 text-dim hover:border-accent hover:text-accent'
                  )}
                >
                  <Smile className="h-2.5 w-2.5" />
                  {actor.speakerExpression || 'Mood'}
                </span>
              }
            >
              <CharacterLookPicker
                sheetId={actor.speakerSheet}
                expression={ownLook?.expression}
                flipX={resolved.flipX}
                flipY={resolved.flipY}
                held={ownLook?.expression ? null : actor.speakerExpression}
                motion={actor.speakerMotion}
                ownMotion={ownLook?.motion}
                once={ownLook?.once}
                label={label}
                {...lookPickerHandlers(onSetLook)}
              />
            </Popover>
          )}
          {onSetLook && (
            <button
              type="button"
              title={`Mirror ${label} horizontally`}
              onClick={(e) => {
                e.stopPropagation()
                onSetLook({ flipX: !resolved.flipX })
              }}
              className={cn(
                'flex h-5 w-5 items-center justify-center border cursor-pointer',
                resolved.flipX
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-line/60 tone-panel-95 text-dim hover:border-accent hover:text-accent'
              )}
            >
              <FlipHorizontal2 className="h-2.5 w-2.5" />
            </button>
          )}
          {onSetLook && (
            <button
              type="button"
              title={`Flip ${label} vertically`}
              onClick={(e) => {
                e.stopPropagation()
                onSetLook({ flipY: !resolved.flipY })
              }}
              className={cn(
                'flex h-5 w-5 items-center justify-center border cursor-pointer',
                resolved.flipY
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-line/60 tone-panel-95 text-dim hover:border-accent hover:text-accent'
              )}
            >
              <FlipVertical2 className="h-2.5 w-2.5" />
            </button>
          )}
          {actor.speaking && hasPortraitOverride && onResetPortrait && (
            <button
              type="button"
              title="Reset portrait override back to character default"
              onClick={(e) => {
                e.stopPropagation()
                onResetPortrait()
              }}
              className="inline-flex h-5 items-center gap-0.5 border border-accent/60 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-accent hover:border-alert hover:text-alert cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reset
            </button>
          )}
          {onExitSlot && (
            <button
              type="button"
              title={actor.speaking ? `${label} leaves the stage when this line ends` : `Dismiss ${label} off stage on this line`}
              onClick={(e) => {
                e.stopPropagation()
                onExitSlot()
              }}
              className="inline-flex h-5 items-center gap-0.5 border border-line/60 tone-panel-95 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
              Exit
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Live 16:9 Interactive Visual Novel Stage (Hero area of the Visual Novel Scene Director).
 * Renders the real multi-character stage (`Left` / `Center` / `Right`), stacked VisualEffectsLayer,
 * direct portrait swapping & silent-listener dismissal, AND inline WYSIWYG dialogue editing right
 * inside the VN dialogue plaque!
 */
/** True for events bubbling up through React from a portalled popover or menu, which sits outside the stage on screen. */
function isFromFloatingLayer(e: { target: EventTarget; currentTarget: EventTarget }): boolean {
  return !(e.currentTarget instanceof Node && e.target instanceof Node && e.currentTarget.contains(e.target))
}

export function InteractiveVnStage({
  nodeTitle,
  nodeData,
  rawLines,
  resolvedLines,
  focusIndex,
  selectedBeat = null,
  hasPortraitOverride,
  playing,
  impactTick,
  onFocusIndex,
  onChangeText,
  onChangeSide,
  onPickPortrait,
  onResetPortrait,
  onExitSlot,
  onToggleClearStage,
  onPickBackdrop,
  onClearBackdrop,
  onCtrlEnterNextLine,
  onReplayImpact,
  selectedPropId = null,
  onSelectProp,
  onMoveResizeProp,
  onCueProp,
  onDeleteProp,
  onChangeTextLayout,
  cast = [],
  characters = [],
  onAssignCastAtSlot,
  onAssignDynamicAtSlot,
  onAssignCharacterAtSlot,
  onEnterAtSlot,
  onPickNarrator,
  onSetActorLook,
  onExitAfterLine,
  onApplyLineCamera,
  onApplySceneCamera,
  onResetLineCamera,
  onOpenCastSlate,
  onCopyLineConfig,
  onPasteLineConfig,
  hasCopiedLineConfig = false,
  onCopyCurrentBeat,
  onPasteCurrentBeat,
  hasCopiedBeat = false,
  floatingToolsSlot,
  revealPreviewTick = 0,
  onPatchLinePacing
}: {
  nodeTitle: string
  nodeData: StoryNodeData
  rawLines: readonly StoryDialogueLine[]
  resolvedLines: readonly StoryDialogueLine[]
  focusIndex: number | null
  selectedBeat?: { beatIndex: number; title: string; startIndex: number; lineCount: number } | null
  hasPortraitOverride: boolean
  playing: boolean
  impactTick: number
  onFocusIndex: (idx: number | null) => void
  onChangeText: (text: string) => void
  onChangeSide: (side: StageSlotSide) => void
  onPickPortrait: (assetId: string | undefined) => void
  onResetPortrait: () => void
  onExitSlot: (side: StageSlotSide) => void
  onToggleClearStage: () => void
  onPickBackdrop: (e: React.MouseEvent) => void
  onClearBackdrop: () => void
  onCtrlEnterNextLine: () => void
  onReplayImpact: () => void
  selectedPropId?: string | null
  onSelectProp?: (id: string | null) => void
  onMoveResizeProp?: (id: string, patch: Partial<StageProp>) => void
  onCueProp?: (prop: StageProp, cueAnim: StageProp['cueAnim']) => void
  onDeleteProp?: (id: string) => void
  onChangeTextLayout?: (next: StageTextLayout | undefined) => void
  cast?: readonly SceneCastMember[]
  characters?: readonly DirectorCharacterChoice[]
  onAssignCastAtSlot?: (member: SceneCastMember, side: StageSlotSide) => void
  onAssignDynamicAtSlot?: (actor: DynamicActorDef, side: StageSlotSide) => void
  onAssignCharacterAtSlot?: (ch: DirectorCharacterChoice, side: StageSlotSide) => void
  /** Stage direction: bring someone on at a slot on the focused line without them speaking. */
  onEnterAtSlot?: (pick: StageCastPick, side: StageSlotSide) => void
  onPickNarrator?: () => void
  /** Set an on-stage character's mood / expression and flips on the focused line (speaker or not). */
  onSetActorLook?: (actor: StageSlotActor, patch: CharacterLookPatch) => void
  /** Take the focused line's speaker off stage once their line ends (their slot exits on the next line). */
  onExitAfterLine?: (side: StageSlotSide) => void
  onApplyLineCamera?: (camera: StageCamera) => void
  onApplySceneCamera?: (camera: StageCamera) => void
  onResetLineCamera?: () => void
  onOpenCastSlate?: (e?: React.MouseEvent<HTMLElement>) => void
  onCopyLineConfig?: () => void
  onPasteLineConfig?: () => void
  hasCopiedLineConfig?: boolean
  onCopyCurrentBeat?: () => void
  onPasteCurrentBeat?: () => void
  hasCopiedBeat?: boolean
  /** Minimal floating tool buttons rendered right on the stage HUD bar (opening on-demand Slates). */
  floatingToolsSlot?: ReactNode
  /** Bump to replay the focused line's text reveal on the stage while editing. */
  revealPreviewTick?: number
  /** Edit the focused line's reveal and pacing (on-stage Pacing pop-out and right-click menu). */
  onPatchLinePacing?: (patch: RevealPacingValue) => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const didCamDragRef = useRef(false)
  const [liveCamDraft, setLiveCamDraft] = useState<StageCamera | null>(null)
  const [camDragging, setCamDragging] = useState(false)
  const [showBackRow, setShowBackRow] = useState(false)
  const isBeatView = !playing && focusIndex === null && selectedBeat !== null
  const isOverview = !playing && focusIndex === null && selectedBeat === null
  const safeIdx =
    focusIndex !== null
      ? Math.min(Math.max(0, focusIndex), Math.max(0, resolvedLines.length - 1))
      : selectedBeat !== null
        ? Math.min(Math.max(0, selectedBeat.startIndex), Math.max(0, resolvedLines.length - 1))
        : Math.max(0, resolvedLines.length - 1)
  const rawLine = isOverview ? undefined : rawLines[safeIdx]
  const activeLine = isOverview ? undefined : resolvedLines[safeIdx]

  // When switching Beat or Line (or clearing selection), clear unsaved live camera draft so the director
  // sees the EXACT saved camera position/zoom/tilt of the selected Beat/Line (or Wide 1× in Overview)!
  useEffect(() => {
    setLiveCamDraft(null)
  }, [focusIndex, selectedBeat?.beatIndex])

  const baseSceneEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: nodeData.weather,
        moodPreset: nodeData.moodPreset,
        moodStrength: nodeData.moodStrength,
        effects: nodeData.effects
      }),
    [nodeData.weather, nodeData.moodPreset, nodeData.moodStrength, nodeData.effects]
  )

  const stageState = useMemo(
    () =>
      resolveStageStateAtLine(resolvedLines, safeIdx, {
        camera: nodeData.camera,
        effects: baseSceneEffects,
        props: nodeData.props,
        textLayout: nodeData.textLayout
      }),
    [resolvedLines, safeIdx, nodeData.camera, baseSceneEffects, nodeData.props, nodeData.textLayout]
  )
  const textPos = resolveTextContainerPosition(stageState.textLayout)
  const boxStyle = resolveTextBoxStyle(stageState.textLayout?.box)
  const textAlignCls =
    stageState.textLayout?.align === 'center'
      ? 'text-center'
      : stageState.textLayout?.align === 'right'
        ? 'text-right'
        : 'text-left'
  const textFontCls = resolveTextFontClass(stageState.textLayout?.font)
  const nameToneCls = resolveTextToneClass(stageState.textLayout?.nameTone, 'text-accent')
  const bodyToneCls = resolveTextToneClass(stageState.textLayout?.textTone, 'text-ink')
  const isDramatic = stageState.textLayout?.style === 'dramatic'
  const isSubtle = stageState.textLayout?.style === 'subtle'
  const hasBackOccupant = Boolean(
    stageState.slots.back_left || stageState.slots.back_center || stageState.slots.back_right
  )
  const leavingActors = useLeavingActors(stageState.slots.occupied)
  const leavingAt = (side: StageSlotSide) => leavingActors.find((a) => a.slot === side)
  const baseEffectiveCamera = useMemo(
    () => resolveStageCamera(stageState.camera, nodeData.cameraMove),
    [stageState.camera, nodeData.cameraMove]
  )
  const currentCamBase = (): StageCamera => {
    const src = liveCamDraft ?? baseEffectiveCamera
    return {
      focusX: src?.focusX ?? 50,
      focusY: src?.focusY ?? 50,
      zoom: src?.zoom ?? 1,
      tiltDeg: src?.tiltDeg ?? 0,
      motion: src?.motion ?? 'none',
      easeMs: src?.easeMs ?? 550,
      parallax: src?.parallax ?? true
    }
  }

  const patchTextLayout = (patch: Partial<StageTextLayout>) => {
    if (!onChangeTextLayout) return
    const cur: StageTextLayout = stageState.textLayout ?? { preset: 'bottom' }
    onChangeTextLayout({ ...cur, ...patch })
  }

  const startCameraPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (playing || isFromFloatingLayer(e)) return
    const target = e.target as HTMLElement | null
    const isMiddle = e.button === 1
    const isAltDrag = e.button === 0 && e.altKey
    const isBackdropDrag =
      e.button === 0 &&
      !target?.closest('button, input, textarea, select, [contenteditable="true"], [role="button"], [role="slider"], [data-popover-body], [data-vn-ui]')
    if (!isMiddle && !isAltDrag && !isBackdropDrag) return
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const origin = currentCamBase()
    const startZoom = Math.max(origin.zoom ?? 1, 1.18)
    const startFx = origin.focusX ?? 50
    const startFy = origin.focusY ?? 50
    let moved = false
    didCamDragRef.current = false
    setCamDragging(true)

    const onMove = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      if (!moved && Math.hypot(dx, dy) < 4) return
      moved = true
      didCamDragRef.current = true
      const span = Math.max(0.25, startZoom - 1)
      const nextFx = Math.max(0, Math.min(100, Math.round((startFx - (dx / rect.width) * (100 / span)) * 10) / 10))
      const nextFy = Math.max(0, Math.min(100, Math.round((startFy - (dy / rect.height) * (100 / span)) * 10) / 10))
      setLiveCamDraft({
        ...origin,
        zoom: Math.round(startZoom * 100) / 100,
        focusX: nextFx,
        focusY: nextFy
      })
    }
    const onUp = () => {
      setCamDragging(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (playing || isFromFloatingLayer(e)) return
    const target = e.target as HTMLElement | null
    if (target?.closest('textarea, input, [contenteditable="true"], [role="slider"], [data-popover-body]')) return
    e.preventDefault()
    const cur = currentCamBase()
    if (e.shiftKey) {
      const step = e.deltaY < 0 ? 1 : -1
      const nextTilt = Math.max(-12, Math.min(12, Math.round(((cur.tiltDeg ?? 0) + step) * 2) / 2))
      setLiveCamDraft({ ...cur, tiltDeg: nextTilt })
      return
    }
    const curZoom = cur.zoom ?? 1
    const nextZoom = Math.max(1, Math.min(3, Math.round((curZoom + (e.deltaY < 0 ? 0.14 : -0.14)) * 100) / 100))
    let nextFx = cur.focusX ?? 50
    let nextFy = cur.focusY ?? 50
    const rect = stageRef.current?.getBoundingClientRect()
    if (rect && rect.width > 0 && rect.height > 0 && nextZoom > curZoom) {
      // Zoom smoothly toward the cursor focal point so framing feels natural like a real lens!
      const cursorX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
      const cursorY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100))
      const pull = curZoom <= 1.05 ? 0.65 : 0.25
      nextFx = Math.round((nextFx + (cursorX - nextFx) * pull) * 10) / 10
      nextFy = Math.round((nextFy + (cursorY - nextFy) * pull) * 10) / 10
    } else if (nextZoom <= 1.01) {
      nextFx = 50
      nextFy = 50
    }
    setLiveCamDraft({ ...cur, zoom: nextZoom, focusX: nextFx, focusY: nextFy })
  }

  const startDragTextPlaque = (e: ReactPointerEvent) => {
    if (playing || e.button !== 0 || !onChangeTextLayout) return
    e.preventDefault()
    e.stopPropagation()
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const cur = stageState.textLayout ?? { preset: 'bottom' as const }
    const startX = e.clientX
    const startY = e.clientY
    const originX = cur.preset === 'free' ? (cur.x ?? 50) : cur.preset === 'left' ? 26 : cur.preset === 'right' ? 74 : 50
    const originY = cur.preset === 'free' ? (cur.y ?? 78) : cur.preset === 'top' ? 18 : cur.preset === 'center' ? 50 : 80

    const onMove = (ev: globalThis.PointerEvent) => {
      let nx = Math.max(8, Math.min(92, originX + ((ev.clientX - startX) / rect.width) * 100))
      let ny = Math.max(10, Math.min(90, originY + ((ev.clientY - startY) / rect.height) * 100))
      if (!ev.altKey) {
        if (Math.abs(nx - 50) < 2) nx = 50
        if (Math.abs(ny - 50) < 2) ny = 50
      }
      onChangeTextLayout({
        ...cur,
        preset: 'free',
        x: Math.round(nx * 10) / 10,
        y: Math.round(ny * 10) / 10
      })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handlePropContextMenu = (e: React.MouseEvent, prop: StageProp) => {
    if (playing) return
    openMenu(e, prop.label || 'Stage Prop', [
      ...(prop.kind === 'image' && onMoveResizeProp
        ? [
            {
              label: prop.image ? 'Change Prop Art…' : 'Pick / Generate Prop Art…',
              onSelect: () =>
                openArtMenu(e, {
                  title: `Prop — ${prop.label || nodeTitle}`,
                  prompt: prop.label || prop.text || nodeTitle,
                  currentImage: prop.image || null,
                  onPicked: (assetId) => onMoveResizeProp(prop.id, { image: assetId || undefined })
                })
            }
          ]
        : []),
      ...(onCueProp
        ? [
            { label: 'Cue Heavy Shake on this Line', onSelect: () => { onCueProp(prop, 'shake_heavy'); onReplayImpact() } },
            { label: 'Cue Bounce on this Line', onSelect: () => { onCueProp(prop, 'bounce'); onReplayImpact() } },
            { label: 'Cue Splat on this Line', onSelect: () => { onCueProp(prop, 'splat'); onReplayImpact() } }
          ]
        : []),
      ...(onMoveResizeProp
        ? [
            {
              label: prop.interaction?.mode === 'branch' ? 'Convert to Static Prop' : 'Make Clickable Branch Choice',
              onSelect: () =>
                onMoveResizeProp(prop.id, {
                  interaction:
                    prop.interaction?.mode === 'branch'
                      ? undefined
                      : { mode: 'branch', hoverCaption: prop.label || 'Choose', hoverEffect: 'lift' }
                })
            }
          ]
        : []),
      ...(onDeleteProp ? [{ label: 'Delete Prop', danger: true, onSelect: () => onDeleteProp(prop.id) }] : [])
    ])
  }
  const stageSlots = stageState.slots
  const mergedEffects = stageState.effects
  const effectiveCamera = isOverview ? null : stageState.camera
  const previewCamera: StageCamera | null = isOverview
    ? null
    : liveCamDraft
      ? { ...liveCamDraft, easeMs: camDragging ? 0 : 120 }
      : effectiveCamera
  const cameraZoomed = Boolean(previewCamera && !isDefaultStageCamera(previewCamera))

  /** What the focused line itself sets for a character: the speaker's own fields, or their stage direction. */
  const ownLookOf = (
    occupant: StageSlotActor
  ): { expression?: string; flipX?: boolean; flipY?: boolean; motion?: number; once?: boolean } | undefined => {
    if (!rawLine) return undefined
    if (occupant.speaking) {
      return {
        expression: rawLine.speakerExpression,
        flipX: rawLine.speakerFlipX,
        flipY: rawLine.speakerFlipY,
        motion: rawLine.speakerMotion,
        once: rawLine.speakerLookOnce
      }
    }
    const own = occupant.castId ? rawLine.stageEnters?.find((e) => e.castId === occupant.castId) : undefined
    return own ? { expression: own.expression, flipX: own.flipX, flipY: own.flipY, motion: own.motion, once: own.lookOnce } : undefined
  }

  const openStandeeContextMenu = (e: React.MouseEvent<HTMLElement>, occupant: StageSlotActor) => {
    openMenu(e, occupant.speakerName || 'Standee', [
      {
        label: 'Open Cast & Portraits Slate',
        icon: <Users className="h-3.5 w-3.5 text-accent" />,
        onSelect: () => onOpenCastSlate?.(e)
      },
      ...(occupant.speaking
        ? [
            {
              label: 'Change / Generate Portrait Art…',
              icon: <ImagePlus className="h-3.5 w-3.5 text-accent" />,
              onSelect: () =>
                openArtMenu(e, {
                  title: `Portrait — ${occupant.speakerName || `Line #${safeIdx + 1}`}`,
                  prompt: `${occupant.speakerName || nodeTitle} ${rawLine?.text?.slice(0, 80) || ''}`.trim(),
                  currentImage: rawLine?.speakerImage || occupant.speakerImage || null,
                  onPicked: (assetId) => onPickPortrait(assetId || undefined)
                })
            },
            ...(hasPortraitOverride
              ? [{ label: 'Reset Portrait Override', icon: <RotateCcw className="h-3.5 w-3.5" />, onSelect: onResetPortrait }]
              : [])
          ]
        : []),
      ...(onSetActorLook
        ? [
            {
              label: 'Mood / Expression / Motion…',
              icon: <Smile className="h-3.5 w-3.5 text-accent" />,
              inlineTitle: occupant.speakerName || 'Character',
              inlinePanel: () => (
                <div className="w-72 p-1">
                  <CharacterLookPicker
                    sheetId={occupant.speakerSheet}
                    expression={ownLookOf(occupant)?.expression}
                    flipX={occupant.speakerFlipX}
                    flipY={occupant.speakerFlipY}
                    held={ownLookOf(occupant)?.expression ? null : occupant.speakerExpression}
                    motion={occupant.speakerMotion}
                    ownMotion={ownLookOf(occupant)?.motion}
                    once={ownLookOf(occupant)?.once}
                    {...lookPickerHandlers((patch) => onSetActorLook(occupant, patch))}
                  />
                </div>
              )
            },
            {
              label: 'Mirror Horizontally (Flip X)',
              icon: <FlipHorizontal2 className="h-3.5 w-3.5" />,
              onSelect: () => onSetActorLook(occupant, { flipX: !occupant.speakerFlipX })
            },
            {
              label: 'Flip Vertically (Flip Y)',
              icon: <FlipVertical2 className="h-3.5 w-3.5" />,
              onSelect: () => onSetActorLook(occupant, { flipY: !occupant.speakerFlipY })
            }
          ]
        : []),
      ...(occupant.speaking
        ? [
            ...(onExitAfterLine
              ? [
                  {
                    label: `Exit ${occupant.speakerName || 'Speaker'} Off Stage After This Line`,
                    icon: <X className="h-3.5 w-3.5" />,
                    danger: true,
                    onSelect: () => onExitAfterLine(occupant.slot)
                  }
                ]
              : []),
            ...(onPickNarrator
              ? [{ label: 'Make Narrator Line (Remove Speaker)', icon: <Eraser className="h-3.5 w-3.5" />, onSelect: onPickNarrator }]
              : [])
          ]
        : [
            {
              label: `Exit ${occupant.speakerName || 'Speaker'} Off Stage`,
              icon: <X className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => onExitSlot(occupant.slot)
            }
          ]),
      ...(onCopyLineConfig
        ? [{ label: 'Copy Current Line Config', icon: <Copy className="h-3.5 w-3.5 text-tint-cyan" />, onSelect: onCopyLineConfig }]
        : []),
      ...(hasCopiedLineConfig && onPasteLineConfig
        ? [{ label: 'Paste Line Config Here', icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />, onSelect: onPasteLineConfig }]
        : []),
      ...(onCopyCurrentBeat
        ? [{ label: 'Copy Current Beat', icon: <Copy className="h-3.5 w-3.5" />, onSelect: onCopyCurrentBeat }]
        : []),
      ...(hasCopiedBeat && onPasteCurrentBeat
        ? [{ label: 'Paste Beat After Current', icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />, onSelect: onPasteCurrentBeat }]
        : [])
    ])
  }

  const isCueOnly = Boolean(rawLine?.cueOnly)
  const cueHold = rawLine?.cueHoldMs ?? 900
  const hasActiveSpeaker =
    !isCueOnly && Boolean(activeLine?.speakerSheet || activeLine?.speakerName || activeLine?.speakerImage)
  const speakerLabel =
    activeLine?.speakerName?.trim() ||
    (isDynamicActorRef(activeLine?.speakerSheet) ? dynamicActorDef(activeLine?.speakerSheet)?.shortLabel : '') ||
    ''
  const activeSide: StageSlotSide = activeLine?.standeeSide ?? 'left'

  const hasNextLine = safeIdx < resolvedLines.length - 1
  const [previewTick, setPreviewTick] = useState(0)
  useEffect(() => {
    if (revealPreviewTick) setPreviewTick(revealPreviewTick)
  }, [revealPreviewTick])
  useEffect(() => {
    setPreviewTick(0)
  }, [focusIndex])
  const previewing = !playing && previewTick > 0 && !isOverview
  const pacing = resolveLinePacing(nodeData, rawLine)
  const reveal = useTextReveal(rawLine?.text ?? '', pacing.reveal, {
    runKey: `${safeIdx}:${rawLine?.id ?? ''}:${playing ? 'play' : `preview${previewTick}`}`,
    enabled: (playing || previewing) && !isCueOnly,
    pauseBeforeMs: pacing.pauseBeforeMs,
    interruptAtPct: hasNextLine ? pacing.interruptAtPct : null
  })
  const showReveal = playing || previewing

  useEffect(() => {
    if (!previewing || !reveal.done) return
    const timer = window.setTimeout(() => setPreviewTick(0), 1200)
    return () => window.clearTimeout(timer)
  }, [previewing, reveal.done])

  useEffect(() => {
    if (!playing || !hasNextLine) return
    const delay = isCueOnly
      ? cueHold < 0
        ? 0
        : cueHold === 0
          ? 60
          : Math.max(150, cueHold)
      : !reveal.done
        ? 0
        : reveal.interrupted
          ? 150
          : pacing.autoAdvanceMs
    if (delay <= 0) return
    const timer = window.setTimeout(() => onFocusIndex(safeIdx + 1), delay)
    return () => window.clearTimeout(timer)
  }, [playing, hasNextLine, isCueOnly, cueHold, reveal.done, reveal.interrupted, pacing.autoAdvanceMs, safeIdx, onFocusIndex])

  useEffect(() => {
    if (!playing) return
    const onKey = (e: KeyboardEvent): void => {
      if (reveal.done || !(e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight')) return
      e.preventDefault()
      e.stopImmediatePropagation()
      reveal.finish()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [playing, reveal])

  return (
    <div
      onPointerDown={startCameraPan}
      onWheel={handleStageWheel}
      onClick={(e) => {
        if (playing) {
          if (!reveal.done) reveal.finish()
          else if (hasNextLine) onFocusIndex(safeIdx + 1)
          return
        }
        if (didCamDragRef.current) {
          didCamDragRef.current = false
          return
        }
        if (isFromFloatingLayer(e)) return
        const target = e.target as HTMLElement | null
        if (target?.closest('[data-vn-ui], button, input, textarea, [contenteditable="true"], [role="button"], [data-popover-body]')) return
        if (selectedPropId) onSelectProp?.(null)
      }}
      className={cn(
        'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-well select-none',
        playing ? 'cursor-pointer' : camDragging ? 'cursor-grabbing' : ''
      )}
    >
      {/* 1:1 Player-Accurate Stage Viewport (Wheel zooms REAL Stage Camera, Drag pans REAL Camera!) */}
      <div
        ref={stageRef}
        className="relative flex h-full w-full flex-col justify-end overflow-hidden bg-bg"
      >
      {/* Live Scene-Space Backdrop + 6-Slot Depth Stage Standees (Back Crowd Row + Front Main Row) */}
      <StageBackdrop
        backdropImage={activeLine?.image ?? nodeData.image}
        darken="medium"
        camera={previewCamera}
        cameraMove={isOverview ? 'none' : nodeData.cameraMove}
      >
        <StagePropsLayer
          props={stageState.props}
          zBand="behind_cast"
          triggerKey={`${safeIdx}:${impactTick}`}
          editorMode={!playing}
          selectedPropId={selectedPropId}
          onSelectProp={onSelectProp}
          onMoveResizeProp={onMoveResizeProp}
          onContextMenuProp={handlePropContextMenu}
          className="z-[1]"
        />
        {/* Background / Crowd Row (3 depth positions behind main cast!) */}
        {(hasBackOccupant || (!playing && showBackRow)) && (
          <div className="pointer-events-none absolute inset-0 z-[2] grid grid-cols-3 px-[14%] pb-36 pt-6">
            {BACK_SLOTS.map((side) => {
              const occupant = stageSlots[side]
              if (occupant) {
                return (
                  <div key={`${side}:${occupant.actorKey}`} style={STAGE_ENTER_STYLE} className="pointer-events-auto scale-[0.82] origin-bottom">
                    <DirectorStandeeSlot
                      actor={occupant}
                      hasPortraitOverride={occupant.speaking && hasPortraitOverride}
                      playing={playing}
                      onOpenCast={(e) => openStandeeContextMenu(e, occupant)}
                      onContextMenu={(e) => openStandeeContextMenu(e, occupant)}
                      onResetPortrait={occupant.speaking && hasPortraitOverride ? onResetPortrait : undefined}
                      onSetLook={onSetActorLook ? (patch) => onSetActorLook(occupant, patch) : undefined}
                      ownLook={ownLookOf(occupant)}
                      onExitSlot={!occupant.speaking ? () => onExitSlot(side) : onExitAfterLine ? () => onExitAfterLine(side) : undefined}
                    />
                  </div>
                )
              }
              const ghost = leavingAt(side)
              if (ghost) {
                return (
                  <div key={`leaving:${side}:${ghost.actorKey}`} style={STAGE_EXIT_STYLE} className="scale-[0.82] origin-bottom">
                    <DirectorStandeeSlot actor={{ ...ghost, speaking: false }} hasPortraitOverride={false} playing />
                  </div>
                )
              }
              return (
                <div key={side} className="pointer-events-auto flex items-center justify-center">
                  {!playing && showBackRow && (
                    <SlotSpeakerPopover
                      slot={side}
                      cast={cast}
                      characters={characters}
                      hasActiveSpeaker={hasActiveSpeaker}
                      speakerLabel={speakerLabel}
                      onMoveCurrentHere={() => onChangeSide(side)}
                      onAssignCastAtSlot={onAssignCastAtSlot}
                      onAssignDynamicAtSlot={onAssignDynamicAtSlot}
                      onAssignCharacterAtSlot={onAssignCharacterAtSlot}
                      onEnterAtSlot={onEnterAtSlot}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}
        {/* Foreground Main Row (Left / Center / Right) */}
        <div className="pointer-events-none absolute inset-0 z-[3] grid grid-cols-3 px-8 pb-24 pt-10">
          {FRONT_SLOTS.map((side) => {
            const occupant = stageSlots[side]
            if (occupant) {
              return (
                <div key={`${side}:${occupant.actorKey}`} style={STAGE_ENTER_STYLE} className="pointer-events-auto h-full">
                  <DirectorStandeeSlot
                    actor={occupant}
                    hasPortraitOverride={occupant.speaking && hasPortraitOverride}
                    playing={playing}
                    onOpenCast={(e) => openStandeeContextMenu(e, occupant)}
                    onContextMenu={(e) => openStandeeContextMenu(e, occupant)}
                    onResetPortrait={occupant.speaking && hasPortraitOverride ? onResetPortrait : undefined}
                    onSetLook={onSetActorLook ? (patch) => onSetActorLook(occupant, patch) : undefined}
                    ownLook={ownLookOf(occupant)}
                    onExitSlot={!occupant.speaking ? () => onExitSlot(side) : onExitAfterLine ? () => onExitAfterLine(side) : undefined}
                  />
                </div>
              )
            }

            const ghost = leavingAt(side)
            if (ghost) {
              return (
                <div key={`leaving:${side}:${ghost.actorKey}`} style={STAGE_EXIT_STYLE} className="h-full">
                  <DirectorStandeeSlot actor={{ ...ghost, speaking: false }} hasPortraitOverride={false} playing />
                </div>
              )
            }
            return (
              <div key={side} className="pointer-events-auto flex items-center justify-center">
                {!playing && (
                  <SlotSpeakerPopover
                    slot={side}
                    cast={cast}
                    characters={characters}
                    hasActiveSpeaker={hasActiveSpeaker}
                    speakerLabel={speakerLabel}
                    onMoveCurrentHere={() => onChangeSide(side)}
                    onAssignCastAtSlot={onAssignCastAtSlot}
                    onAssignDynamicAtSlot={onAssignDynamicAtSlot}
                    onAssignCharacterAtSlot={onAssignCharacterAtSlot}
                    onEnterAtSlot={onEnterAtSlot}
                  />
                )}
              </div>
            )
          })}
        </div>
        <StagePropsLayer
          props={stageState.props}
          zBand="over_cast"
          triggerKey={`${safeIdx}:${impactTick}`}
          editorMode={!playing}
          selectedPropId={selectedPropId}
          onSelectProp={onSelectProp}
          onMoveResizeProp={onMoveResizeProp}
          onContextMenuProp={handlePropContextMenu}
          className="z-[6]"
        />
      </StageBackdrop>

      {/* Overlay / Frame / Letterbox */}
      {nodeData.overlayImage && (
        <AssetMedia
          id={nodeData.overlayImage}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover"
        />
      )}
      {nodeData.frameImage && (
        <AssetMedia
          id={nodeData.frameImage}
          className="pointer-events-none absolute inset-0 z-[4] h-full w-full object-fill"
        />
      )}
      {nodeData.letterbox && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[8%] bg-bg" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[8%] bg-bg" />
        </>
      )}

      {/* Split-Pass Visual Effects + Live Impact Replay */}
      <StagePropsLayer
        props={stageState.props}
        zBand="over_ui"
        triggerKey={`${safeIdx}:${impactTick}`}
        editorMode={!playing}
        selectedPropId={selectedPropId}
        onSelectProp={onSelectProp}
        onMoveResizeProp={onMoveResizeProp}
        onContextMenuProp={handlePropContextMenu}
        className="z-[25]"
      />
      <VisualEffectsLayer
        effects={mergedEffects}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ="z-[45]"
        targetRef={stageRef}
        triggerKey={`${safeIdx}:${impactTick}`}
        listenBus={false}
      />

      {/* Live VN Plaque — hidden cleanly in unobstructed Scene Overview or Beat Stage preview! */}
      {isOverview ? (
        <div
          data-vn-ui
          className="shell-slate absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 border border-tint-cyan/55 px-3.5 py-1.5 font-ui text-[10.5px] font-semibold text-tint-cyan shadow-lg"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Scene Overview (Wide 1.0× · No Beat/Line Selected)</span>
          {resolvedLines.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onFocusIndex(0)
              }}
              className="border border-accent/60 bg-accent/15 px-2 py-0.5 text-[10px] text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              Focus Line #1
            </button>
          )}
        </div>
      ) : isBeatView && selectedBeat ? (
        <div
          data-vn-ui
          className="shell-slate absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 border border-accent/65 px-3.5 py-1.5 font-ui text-[10.5px] font-semibold text-ink shadow-lg"
        >
          <span className="bg-accent px-1.5 py-px font-data text-[9.5px] font-bold text-on-accent">
            B{selectedBeat.beatIndex + 1}
          </span>
          <span className="text-accent">{selectedBeat.title}</span>
          <span className="text-dim">· Stage State ({selectedBeat.lineCount} line{selectedBeat.lineCount === 1 ? '' : 's'})</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onFocusIndex(selectedBeat.startIndex)
            }}
            className="border border-accent/55 bg-accent/15 px-2 py-0.5 text-[10px] text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            Edit First Line
          </button>
        </div>
      ) : textPos.hidden && !playing && onChangeTextLayout ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onChangeTextLayout(undefined)
          }}
          className="shell-slate absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 border border-line/60 px-3 py-1 font-ui text-[10.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5 text-accent" />
          <span>Dialogue Hidden on This Line (Visual-Only) · Click to Show</span>
        </button>
      ) : !textPos.hidden && (
      <div
        data-vn-ui
        onClick={(e) => {
          if (!playing) e.stopPropagation()
        }}
        onContextMenu={(e) => {
          if (playing || !onChangeTextLayout) return
          openMenu(e, 'Dialogue Box Style & Placement', [
            { label: 'Place: Bottom', onSelect: () => patchTextLayout({ preset: 'bottom' }) },
            { label: 'Place: Top', onSelect: () => patchTextLayout({ preset: 'top' }) },
            { label: 'Place: Center', onSelect: () => patchTextLayout({ preset: 'center' }) },
            { label: 'Style: Subtle', onSelect: () => patchTextLayout({ style: 'subtle' }) },
            { label: 'Style: Dramatic', onSelect: () => patchTextLayout({ style: 'dramatic' }) },
            { label: 'Style: Bubble', onSelect: () => patchTextLayout({ style: 'bubble' }) },
            { label: 'Style: Banner', onSelect: () => patchTextLayout({ style: 'banner' }) },
            { label: 'Hide Dialogue Box on This Line', onSelect: () => patchTextLayout({ preset: 'hidden' }) },
            { label: 'Reset Box Style to Default', onSelect: () => onChangeTextLayout(undefined) },
            ...(onPatchLinePacing
              ? [
                  { separator: true, label: '' },
                  {
                    label: 'Text Reveal',
                    icon: <Timer className="h-3.5 w-3.5" />,
                    children: [
                      ...(pacing.revealIsOwn ? [{ label: 'Follow Scene', onSelect: () => onPatchLinePacing({ reveal: undefined }) }] : []),
                      ...STAGE_REVEAL_MODES.map((m) => ({
                        label: m.label,
                        hint: m.tip,
                        onSelect: () => onPatchLinePacing({ reveal: { mode: m.id } })
                      }))
                    ]
                  },
                  {
                    label: pacing.interruptAtPct ? 'Remove Cut-in' : 'Cut-in: Next Line Interrupts',
                    icon: <Scissors className="h-3.5 w-3.5" />,
                    onSelect: () => onPatchLinePacing({ interruptAtPct: pacing.interruptAtPct ? undefined : 60 })
                  },
                  { label: 'Preview Reveal', icon: <Timer className="h-3.5 w-3.5" />, onSelect: () => setPreviewTick((t) => t + 1) }
                ]
              : [])
          ])
        }}
        style={{ ...textPos.style, ...boxStyle.container }}
        className={cn(textPos.className, 'group/vnbox z-20 flex flex-col')}
      >
        {isCueOnly ? (
          <div className="shell-slate flex items-center gap-2.5 border-y-2 border-y-accent/70 px-5 py-3 shadow-2xl">
            <Zap className="h-4 w-4 shrink-0 text-accent" />
            {playing ? (
              <span className="font-display text-[15px] font-bold text-accent">
                {rawLine?.text?.trim() || 'Stage FX / SFX Cue'}
              </span>
            ) : (
              <input
                type="text"
                value={rawLine?.text ?? ''}
                onChange={(e) => onChangeText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    onCtrlEnterNextLine()
                  }
                }}
                placeholder="Optional dramatic cue banner (leave blank for pure VFX/SFX cue)…"
                className="w-full bg-transparent font-display text-[14px] font-bold text-accent placeholder:text-faint focus:outline-none"
              />
            )}
          </div>
        ) : (
          <>
            {/* Detached Top-Left VN Nameplate Tab + Hover-Revealed On-Stage Styling & Placement Toolbar */}
            <div className="flex items-end justify-between gap-2 pl-1">
              {speakerLabel || rawLine?.speakerImage ? (
                <div
                  style={boxStyle.namePlateMode === 'tab' ? boxStyle.namePlate : undefined}
                  className={cn(
                    'inline-flex items-center gap-2',
                    boxStyle.namePlateMode === 'tab'
                      ? 'shell-slate border-b-0 border-t-2 border-t-accent px-4 py-1 shadow-lg'
                      : 'px-1 pb-1',
                    boxStyle.namePlateMode === 'hidden' && 'opacity-45'
                  )}
                  title={boxStyle.namePlateMode === 'hidden' ? 'Name plate hidden in Play (shown faded here for editing)' : undefined}
                >
                  <span
                    style={boxStyle.name}
                    className={cn(
                      'font-display font-bold tracking-wide',
                      boxStyle.nameFontCls,
                      isDramatic ? 'text-[17px]' : isSubtle ? 'text-[13px]' : 'text-[15px]',
                      nameToneCls
                    )}
                  >
                    {formatSpeakerDisplayName(speakerLabel || 'Narrator', stageState.textLayout?.nameCase)}
                  </span>
                  {!playing && (
                    <StageSlotGridPicker
                      value={activeSide}
                      slots={stageSlots}
                      onChange={onChangeSide}
                      side="top"
                      align="start"
                      compact
                    />
                  )}
                  {!playing && (
                    <button
                      type="button"
                      title="Set or change speaker portrait on this line"
                      onClick={(e) =>
                        openArtMenu(e, {
                          title: `Portrait — ${speakerLabel || 'Narrator'} (Line #${safeIdx + 1})`,
                          prompt: `${speakerLabel || 'Narrator'} ${rawLine?.text?.slice(0, 80) || ''}`.trim(),
                          currentImage: rawLine?.speakerImage || null,
                          onPicked: (assetId) => onPickPortrait(assetId || undefined)
                        })
                      }
                      className="text-dim hover:text-accent cursor-pointer"
                    >
                      <ImagePlus className="h-3 w-3" />
                    </button>
                  )}
                  {!playing && speakerLabel && onPickNarrator && (
                    <button
                      type="button"
                      title="Switch this line to Narrator role"
                      onClick={onPickNarrator}
                      className="text-dim hover:text-alert cursor-pointer"
                    >
                      <BookOpen className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ) : (
                !playing ? (
                  <button
                    type="button"
                    title="Attach a portrait / visual speaker to this Narrator line (image, GIF, SVG, video)"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `Narrator Portrait — Line #${safeIdx + 1}`,
                        prompt: `${rawLine?.text?.slice(0, 80) || nodeTitle} narrator illustration`.trim(),
                        currentImage: rawLine?.speakerImage || null,
                        onPicked: (assetId) => onPickPortrait(assetId || undefined)
                      })
                    }
                    className="shell-slate inline-flex h-5 items-center gap-1 border-b-0 px-2 font-label text-[8.5px] caps-8 text-dim opacity-0 transition-opacity group-hover/vnbox:opacity-100 hover:text-accent cursor-pointer"
                  >
                    <ImagePlus className="h-3 w-3" />
                    <span>Narrator Portrait</span>
                  </button>
                ) : (
                  <span />
                )
              )}

              {!playing && onChangeTextLayout && (
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover/vnbox:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    title="Drag to move dialogue box anywhere on stage (hold Alt to disable center snap)"
                    onPointerDown={startDragTextPlaque}
                    className="shell-slate inline-flex h-5 items-center gap-1 border-b-0 px-2 font-label text-[8.5px] caps-8 text-dim hover:text-accent cursor-grab active:cursor-grabbing"
                  >
                    <GripHorizontal className="h-3 w-3" />
                    <span>Move</span>
                  </button>
                  <Popover
                    side="top"
                    align="end"
                    className="max-h-[72vh] w-[26rem] overflow-y-auto p-3"
                    trigger={
                      <span
                        title="Style dialogue box (placement, box fill/border/corners/padding, text size & spacing, name plate)"
                        className="shell-slate inline-flex h-5 items-center gap-1 border-b-0 px-2 font-label text-[8.5px] caps-8 text-dim hover:text-accent cursor-pointer"
                      >
                        <Palette className="h-3 w-3" />
                        <span>Style</span>
                      </span>
                    }
                  >
                    <div onClick={(e) => e.stopPropagation()}>
                      <DialogueBoxStyleEditor
                        heading={`Line #${safeIdx + 1} Dialogue Box`}
                        value={stageState.textLayout}
                        onChange={onChangeTextLayout}
                      />
                    </div>
                  </Popover>
                  {onPatchLinePacing && rawLine && (
                    <Popover
                      side="top"
                      align="end"
                      className="max-h-[72vh] w-[24rem] overflow-y-auto p-3"
                      trigger={
                        <span
                          title="Line pacing: text reveal, dramatic pause, auto-advance, cut-in"
                          className={cn(
                            'shell-slate inline-flex h-5 items-center gap-1 border-b-0 px-2 font-label text-[8.5px] caps-8 cursor-pointer hover:text-accent',
                            pacing.revealIsOwn || pacing.autoAdvanceIsOwn || pacing.pauseBeforeMs || pacing.interruptAtPct
                              ? 'text-accent'
                              : 'text-dim'
                          )}
                        >
                          <Timer className="h-3 w-3" />
                          <span>{stageRevealMode(pacing.reveal.mode).label}</span>
                          {pacing.pauseBeforeMs > 0 && <span className="font-data normal-case">+{pacing.pauseBeforeMs}ms</span>}
                          {pacing.interruptAtPct && <Scissors className="h-2.5 w-2.5" />}
                        </span>
                      }
                    >
                      <div onClick={(e) => e.stopPropagation()}>
                        <RevealPacingEditor
                          value={rawLine}
                          lineControls
                          inherited={{ reveal: sceneReveal(nodeData), autoAdvanceMs: nodeData.autoAdvanceMs ?? 0 }}
                          onPatch={onPatchLinePacing}
                          onPreview={() => setPreviewTick((t) => t + 1)}
                        />
                      </div>
                    </Popover>
                  )}
                  <button
                    type="button"
                    title="Hide dialogue box on this line (pure visual/props beat)"
                    onClick={() => patchTextLayout({ preset: 'hidden' })}
                    className="shell-slate inline-flex h-5 items-center gap-1 border-b-0 px-1.5 font-label text-[8.5px] caps-8 text-dim hover:text-alert cursor-pointer"
                  >
                    <EyeOff className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Live Inline Dialogue Box */}
            <div
              style={boxStyle.plaque}
              className={cn(
                'flex flex-col gap-1.5',
                resolveTextPlaqueClass(stageState.textLayout?.style, Boolean(speakerLabel))
              )}
            >
              {showReveal ? (
                <div
                  key={reveal.animKey}
                  style={{ ...boxStyle.body, ...reveal.animStyle }}
                  onClick={(e) => {
                    if (playing) return
                    e.stopPropagation()
                    setPreviewTick(0)
                  }}
                  className={cn(
                    isSubtle ? 'min-h-[36px] text-[14.5px]' : isDramatic ? 'min-h-[56px] text-[18.5px] font-semibold' : 'min-h-[48px] text-[16px]',
                    'leading-relaxed',
                    textFontCls,
                    bodyToneCls,
                    !speakerLabel && 'italic',
                    textAlignCls,
                    reveal.soft && 'opacity-75 tracking-wide',
                    previewing && 'cursor-pointer'
                  )}
                >
                  {isCueOnly ? (
                    rawLine?.text || '…'
                  ) : (
                    <Markdown text={reveal.shown || (reveal.pausing ? '' : '…')} className="[font-size:inherit] [line-height:inherit]" />
                  )}
                </div>
              ) : (
                <div
                  key={rawLine?.id ?? safeIdx}
                  style={boxStyle.body}
                  onKeyDownCapture={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      e.stopPropagation()
                      onCtrlEnterNextLine()
                    }
                  }}
                >
                  <MarkdownEditor
                    compact
                    value={rawLine?.text ?? ''}
                    onValue={onChangeText}
                    placeholder={
                      speakerLabel
                        ? `Type ${speakerLabel}'s line directly here… (Ctrl+Enter for next line)`
                        : 'Type narration or stage direction directly here… (Ctrl+Enter for next line)'
                    }
                    className={cn(
                      'w-full leading-relaxed',
                      isDramatic ? 'text-[18.5px] font-semibold' : isSubtle ? 'text-[14.5px]' : 'text-[16px]',
                      textFontCls,
                      bodyToneCls,
                      !speakerLabel && 'italic',
                      textAlignCls
                    )}
                  />
                </div>
              )}
              {!playing && (
                <div className="flex items-center justify-between text-[9.5px] text-faint">
                  <span>Wheel: Zoom camera · Shift+Wheel: Tilt · Drag stage: Pan camera</span>
                  <span>Ctrl+Enter → Next line</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      )}
      </div>

      {/* Screen-Anchored Top Floating HUD Strip (never scales when zooming stage!) */}
      {!playing && (
        <div
          data-slate-avoid="top"
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-none absolute left-3 right-3 top-2.5 z-40 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => onFocusIndex(Math.max(0, safeIdx - 1))}
              title="Previous line (Alt+↑)"
              className="flex h-6 w-6 items-center justify-center border border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="border border-line/50 tone-panel-90 px-2 py-0.5 font-data text-[10px] font-bold text-ink">
              {isOverview
                ? `Overview (${resolvedLines.length})`
                : isBeatView && selectedBeat
                  ? `B${selectedBeat.beatIndex + 1} · ${selectedBeat.title}`
                  : `${safeIdx + 1} / ${resolvedLines.length}`}
            </span>
            <button
              type="button"
              disabled={safeIdx >= resolvedLines.length - 1}
              onClick={() => onFocusIndex(Math.min(resolvedLines.length - 1, safeIdx + 1))}
              title="Next line (Alt+↓)"
              className="flex h-6 w-6 items-center justify-center border border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Toggle background/crowd speaker row (6 stage positions)"
              onClick={() => setShowBackRow((v) => !v)}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                showBackRow || hasBackOccupant
                  ? 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
                  : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <Users className="h-3 w-3" />
              <span>Crowd Row</span>
            </button>
            {liveCamDraft ? (
              <div className="inline-flex items-center border border-accent bg-panel/95 shadow-lg">
                <span className="inline-flex h-6 items-center gap-1 px-2 font-data text-[9.5px] font-bold text-accent">
                  <Camera className="h-3 w-3" />
                  <span>
                    {(liveCamDraft.zoom ?? 1).toFixed(2)}× · {Math.round(liveCamDraft.focusX ?? 50)}%,{Math.round(liveCamDraft.focusY ?? 50)}%
                    {liveCamDraft.tiltDeg ? ` · ${liveCamDraft.tiltDeg > 0 ? '+' : ''}${liveCamDraft.tiltDeg}°` : ''}
                  </span>
                </span>
                {onApplyLineCamera && (
                  <button
                    type="button"
                    title={`Apply this exact camera framing to Line #${safeIdx + 1}`}
                    onClick={() => {
                      onApplyLineCamera({ ...liveCamDraft, easeMs: liveCamDraft.easeMs ?? 550 })
                      setLiveCamDraft(null)
                    }}
                    className="inline-flex h-6 items-center gap-1 border-l border-accent/45 bg-accent/20 px-2 font-ui text-[9.5px] font-bold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                    <span>{isBeatView && selectedBeat ? `Set Beat ${selectedBeat.beatIndex + 1}` : `Set Line #${safeIdx + 1}`}</span>
                  </button>
                )}
                {onApplySceneCamera && (
                  <button
                    type="button"
                    title="Apply this exact camera framing as the Scene base camera"
                    onClick={() => {
                      onApplySceneCamera({ ...liveCamDraft, easeMs: liveCamDraft.easeMs ?? 550 })
                      setLiveCamDraft(null)
                    }}
                    className="inline-flex h-6 items-center gap-1 border-l border-line/45 px-2 font-ui text-[9.5px] font-semibold text-dim hover:text-ink cursor-pointer"
                  >
                    <span>Set Scene</span>
                  </button>
                )}
                <button
                  type="button"
                  title="Discard unsaved camera move (return to saved shot)"
                  onClick={() => setLiveCamDraft(null)}
                  className="flex h-6 w-6 items-center justify-center border-l border-line/45 text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              cameraZoomed && (
                <div className="inline-flex items-center border border-tint-cyan/55 tone-panel-90">
                  <span className="inline-flex h-6 items-center gap-1 px-2 font-data text-[9.5px] font-bold text-tint-cyan">
                    <Camera className="h-3 w-3" />
                    <span>
                      {(effectiveCamera?.zoom ?? 1).toFixed(2)}×
                      {effectiveCamera?.tiltDeg ? ` ${effectiveCamera.tiltDeg > 0 ? '+' : ''}${effectiveCamera.tiltDeg}°` : ''}
                      {stageState.cameraInherited ? ' (held)' : ''}
                    </span>
                  </span>
                  {onResetLineCamera && (
                    <button
                      type="button"
                      title="Reset camera back to Wide Shot (1.0×) starting on this line"
                      onClick={onResetLineCamera}
                      className="inline-flex h-6 items-center gap-0.5 border-l border-tint-cyan/40 px-1.5 font-ui text-[9px] font-semibold text-dim hover:text-tint-cyan cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Wide</span>
                    </button>
                  )}
                </div>
              )
            )}
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {floatingToolsSlot}
            <div className="inline-flex items-center border border-line/55 tone-panel-90">
              <button
                type="button"
                onClick={onPickBackdrop}
                className="inline-flex h-6 items-center gap-1 px-2 font-ui text-[10px] font-semibold text-dim hover:text-ink cursor-pointer"
              >
                <ImagePlus className="h-3 w-3 text-accent" />
                <span>{rawLine?.image ? 'Line Backdrop' : 'Backdrop'}</span>
              </button>
              {(rawLine?.image || nodeData.image) && (
                <button
                  type="button"
                  title={rawLine?.image ? 'Clear line backdrop override' : 'Clear scene backdrop'}
                  onClick={onClearBackdrop}
                  className="flex h-6 w-5 items-center justify-center border-l border-line/40 text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              title="Clear all characters off stage before this line"
              onClick={onToggleClearStage}
              className={cn(
                'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                rawLine?.clearStage
                  ? 'border-alert bg-alert/20 text-alert'
                  : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <Eraser className="h-3 w-3" />
              <span>{rawLine?.clearStage ? 'Stage Cleared' : 'Clear Stage'}</span>
            </button>
            {mergedEffects.length > 0 && (
              <button
                type="button"
                onClick={onReplayImpact}
                title="Replay visual effects & impacts on stage"
                className="inline-flex h-6 items-center gap-1 border border-accent/55 bg-accent/15 px-2 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
              >
                <Zap className="h-3 w-3" />
                <span>Replay FX</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
