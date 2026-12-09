import { useRef, useState } from 'react'
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Eraser,
  EyeOff,
  GripVertical,
  ImagePlus,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Zap
} from 'lucide-react'
import { showName } from '@shared/ids'
import {
  dynamicActorDef,
  groupLinesIntoBeats,
  isDynamicActorRef,
  type LineStageInfo,
  type SceneCastMember,
  type StoryDialogueLine
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { useViewPlace } from '../../../lib/viewPlace'
import { toast } from '../../../store/toasts'
import { VisualEffectsPicker } from '../../backdrop/VisualEffectsPicker'
import { CharacterAvatar } from '../../chat/CharacterAvatar'
import { AssetMedia } from '../../pictures/AssetMedia'
import { DraftInput, openMenu, Popover } from '../../ui'
import { slotShort, StageCarryBadge } from './StageCarryBadge'
import { useBeatPointerDrag } from './useBeatPointerDrag'

let copiedLineBuffer: StoryDialogueLine | null = null
let copiedBeatBuffer: StoryDialogueLine[] | null = null

export function extractLineConfigPatch(line: StoryDialogueLine): Partial<StoryDialogueLine> {
  return structuredClone({
    ...(line.standeeSide ? { standeeSide: line.standeeSide } : {}),
    ...(line.speakerImage ? { speakerImage: line.speakerImage } : {}),
    ...(line.speakerExpression ? { speakerExpression: line.speakerExpression } : {}),
    ...(line.speakerFlipX !== undefined ? { speakerFlipX: line.speakerFlipX } : {}),
    ...(line.speakerFlipY !== undefined ? { speakerFlipY: line.speakerFlipY } : {}),
    ...(line.image ? { image: line.image } : {}),
    ...(line.camera ? { camera: line.camera } : {}),
    ...(line.cameraReset ? { cameraReset: line.cameraReset } : {}),
    ...(line.effects?.length ? { effects: line.effects } : {}),
    ...(line.sfx?.length ? { sfx: line.sfx } : {}),
    ...(line.audio ? { audio: line.audio } : {}),
    ...(line.textLayout ? { textLayout: line.textLayout } : {}),
    ...(line.reveal ? { reveal: line.reveal } : {}),
    ...(line.pauseBeforeMs ? { pauseBeforeMs: line.pauseBeforeMs } : {}),
    ...(line.autoAdvanceMs !== undefined ? { autoAdvanceMs: line.autoAdvanceMs } : {}),
    ...(line.interruptAtPct ? { interruptAtPct: line.interruptAtPct } : {}),
    ...(line.props?.length ? { props: line.props } : {})
  })
}

export function setCopiedLineBuffer(line: StoryDialogueLine): void {
  copiedLineBuffer = structuredClone(line)
}

export function getCopiedLineBuffer(): StoryDialogueLine | null {
  return copiedLineBuffer
}

export function setCopiedBeatBuffer(lines: readonly StoryDialogueLine[]): void {
  copiedBeatBuffer = lines.map((l) => structuredClone(l))
}

export function getCopiedBeatBuffer(): StoryDialogueLine[] | null {
  return copiedBeatBuffer
}

function cloneLineWithFreshId(line: StoryDialogueLine): StoryDialogueLine {
  return {
    ...structuredClone(line),
    id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  }
}

function MiniAvatar({
  sheetId,
  portrait
}: {
  sheetId?: string
  portrait?: string
}) {
  if (portrait) {
    return (
      <div className="h-6 w-6 shrink-0 overflow-hidden border border-line/55 bg-bg">
        <AssetMedia id={portrait} className="h-full w-full object-cover object-top" />
      </div>
    )
  }
  if (sheetId && isDynamicActorRef(sheetId)) {
    const isPlayer = sheetId === '@player'
    return (
      <div
        className={cn(
          'flex h-6 w-6 shrink-0 items-center justify-center border',
          isPlayer
            ? 'border-accent/60 bg-accent/15 text-accent'
            : 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
        )}
      >
        {isPlayer ? <UserCheck className="h-3.5 w-3.5" /> : <Users className="h-3.5 w-3.5" />}
      </div>
    )
  }
  if (sheetId) return <CharacterAvatar sheetId={sheetId} size={24} />
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center border border-line/45 tone-panel-80 text-dim">
      <BookOpen className="h-3 w-3" />
    </div>
  )
}

/**
 * Left Beat & Line Outliner Rail for the full-viewport Visual Novel Scene Director.
 * - Pointer-event drag-and-drop for lines (within & across Beats) and whole Beats.
 * - Collapsible Beat sections, persistent Beat FX popover, and resizable/collapsible rail.
 */
export function BeatOutlinerRail({
  rawLines,
  cast,
  castById,
  nameBySheetId,
  focusIndex,
  selectedBeatIndex = null,
  onFocusIndex,
  onSelectBeat,
  onUpdateLine,
  onInsertLineAt,
  onInsertCueAt,
  onInsertNewBeatAt,
  onInsertVisualBeatAt,
  onInsertRawLinesAt,
  onSplitLineIntoBeat,
  onDropLineToBeat,
  onDropBeat,
  onDeleteLine,
  onDeleteBeat,
  stageInfo
}: {
  rawLines: readonly StoryDialogueLine[]
  cast: readonly SceneCastMember[]
  castById: Map<string, SceneCastMember>
  nameBySheetId: Map<string, string>
  focusIndex: number | null
  selectedBeatIndex?: number | null
  onFocusIndex: (idx: number | null) => void
  onSelectBeat?: (beatIndex: number | null) => void
  onUpdateLine: (idx: number, patch: Partial<StoryDialogueLine>) => void
  onInsertLineAt: (atIdx: number, member: SceneCastMember | null) => void
  onInsertCueAt: (atIdx: number) => void
  onInsertNewBeatAt: (atIdx: number) => void
  onInsertVisualBeatAt: (atIdx: number) => void
  onInsertRawLinesAt: (atIdx: number, lines: StoryDialogueLine[], label: string) => void
  onSplitLineIntoBeat: (idx: number) => void
  onDropLineToBeat: (fromIdx: number, targetBeatIdx: number, insertLocalPos: number) => void
  onDropBeat: (fromBeatIdx: number, insertBeatIdx: number) => void
  onDeleteLine: (idx: number) => void
  onDeleteBeat: (startIdx: number, count: number) => void
  /** Per-line slot/expression carry-forward, for the held-versus-changed badges. */
  stageInfo?: readonly LineStageInfo[]
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const [savedWidth, setSavedWidth] = useViewPlace<number>('vnDirector.railWidth', 310)
  const [railCollapsed, setRailCollapsed] = useViewPlace<boolean>('vnDirector.railCollapsed', false)
  const [liveWidth, setLiveWidth] = useState<number | null>(null)
  const [collapsedBeats, setCollapsedBeats] = useState<Record<string, boolean>>({})
  const railWidth = liveWidth ?? Math.max(220, Math.min(480, savedWidth))

  const { activeDrag, lineDrop, beatDropIdx, beginLineDrag, beginBeatDrag } = useBeatPointerDrag({
    containerRef: listRef,
    onDropLineToBeat,
    onDropBeat
  })

  const beatGroups = groupLinesIntoBeats(rawLines)

  const toggleRailCollapsed = () => {
    setRailCollapsed(!railCollapsed)
  }

  const startResizeRail = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startW = railWidth
    let latest = startW
    const onMove = (ev: PointerEvent) => {
      latest = Math.max(220, Math.min(480, Math.round(startW + (ev.clientX - startX))))
      setLiveWidth(latest)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      setLiveWidth(null)
      setSavedWidth(latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const toggleBeatCollapsed = (beatKey: string) => {
    setCollapsedBeats((prev) => ({ ...prev, [beatKey]: !prev[beatKey] }))
  }

  const resolveLineDisplay = (line: StoryDialogueLine) => {
    const member =
      (line.castId ? castById.get(line.castId) : undefined) ??
      (line.speakerSheet?.trim() ? cast.find((c) => c.sheetId === line.speakerSheet?.trim()) : undefined) ??
      (line.speakerName?.trim()
        ? cast.find((c) => c.name.toLowerCase() === line.speakerName?.trim().toLowerCase())
        : undefined) ??
      null
    const sheetId = member?.sheetId ?? line.speakerSheet?.trim()
    const portrait = line.speakerImage?.trim() || (!member?.sheetId ? member?.portrait : undefined)
    const label =
      line.speakerName?.trim() ||
      member?.name ||
      (sheetId
        ? dynamicActorDef(sheetId)?.shortLabel || nameBySheetId.get(sheetId) || showName(sheetId)
        : '') ||
      'Narrator'
    const side = line.standeeSide ?? member?.defaultSide ?? 'left'
    const hasSpeaker = Boolean(member || sheetId || line.speakerName?.trim() || line.speakerImage?.trim())
    return { member, sheetId, portrait, label, side, hasSpeaker }
  }

  if (railCollapsed) {
    return (
      <aside className="flex h-full w-9 shrink-0 flex-col items-center gap-2 border-r border-line/50 tone-panel-80 py-2">
        <button
          type="button"
          title="Expand Beats outliner"
          onClick={toggleRailCollapsed}
          className="flex h-6 w-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <Clapperboard className="h-3.5 w-3.5 text-tint-cyan" />
        <span className="font-data text-[9.5px] font-bold text-dim">{beatGroups.length}B</span>
        <span className="font-data text-[9px] text-faint">{rawLines.length}L</span>
      </aside>
    )
  }

  return (
    <aside
      style={{ width: railWidth }}
      className="relative flex h-full shrink-0 flex-col border-r border-line/50 tone-well-50 select-none"
    >
      {/* Rail Header */}
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-line/45 tone-panel-80 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            title="Collapse Beats outliner"
            onClick={toggleRailCollapsed}
            className="flex h-5 w-5 shrink-0 items-center justify-center text-dim hover:text-ink cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="inline-flex truncate items-center gap-1.5 font-label text-[10px] font-bold caps-10 text-tint-cyan">
            <Clapperboard className="h-3.5 w-3.5 shrink-0" />
            Beats ({beatGroups.length}) · Lines ({rawLines.length})
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {(focusIndex !== null || selectedBeatIndex !== null) && (
            <button
              type="button"
              title="Deselect Beat/Line to view full unobstructed scene (Wide 1×)"
              onClick={() => {
                onSelectBeat?.(null)
                onFocusIndex(null)
              }}
              className="inline-flex h-6 shrink-0 items-center gap-1 border border-line/55 tone-well-70 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
            >
              Overview
            </button>
          )}
          <button
            type="button"
            title="Append a visual-only Beat (no dialogue box — pure image, FX, and clickable props)"
            onClick={() => onInsertVisualBeatAt(rawLines.length)}
            className="inline-flex h-6 shrink-0 items-center gap-1 border border-accent/50 bg-accent/10 px-1.5 font-ui text-[10px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <ImagePlus className="h-3 w-3" />
            Visual
          </button>
          <button
            type="button"
            title="Append a new Beat section (Ctrl+Shift+B)"
            onClick={() => onInsertNewBeatAt(rawLines.length)}
            className="inline-flex h-6 shrink-0 items-center gap-1 border border-tint-cyan/55 bg-tint-cyan/12 px-2 font-ui text-[10px] font-semibold text-tint-cyan hover:bg-tint-cyan/25 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Beat
          </button>
        </div>
      </div>

      {/* Scrollable Beat Cards (click empty space to deselect for unobstructed Scene Overview) */}
      <div
        ref={listRef}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onSelectBeat?.(null)
            onFocusIndex(null)
          }
        }}
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5"
      >
        {beatGroups.map((beat) => {
          const headLine = rawLines[beat.startIndex]
          const beatKey = headLine?.id ?? `b-${beat.beatIndex}`
          const isCollapsed = Boolean(collapsedBeats[beatKey])
          const beatEndIdx = beat.lineIndices[beat.lineIndices.length - 1] ?? beat.startIndex
          const isBeatSelected = selectedBeatIndex === beat.beatIndex
          const beatActive = isBeatSelected || (focusIndex !== null && beat.lineIndices.includes(focusIndex))
          const isDraggingThisBeat =
            activeDrag?.payload.kind === 'beat' && activeDrag.payload.fromBeatIdx === beat.beatIndex
          const showBeatDropBefore =
            activeDrag?.payload.kind === 'beat' && beatDropIdx === beat.beatIndex
          const showBeatDropAfter =
            activeDrag?.payload.kind === 'beat' &&
            beat.beatIndex === beatGroups.length - 1 &&
            beatDropIdx === beatGroups.length

          return (
            <div key={beatKey} data-drop-beat={beat.beatIndex} className="flex flex-col">
              {showBeatDropBefore && <div className="mb-1.5 h-1 w-full bg-tint-cyan shadow-sm" />}

              <div
                className={cn(
                  'flex flex-col border transition-colors',
                  isDraggingThisBeat && 'opacity-40',
                  isBeatSelected
                    ? 'border-accent tone-panel-70 ring-1 ring-accent/45'
                    : beatActive
                      ? 'border-tint-cyan/60 tone-panel-60'
                      : 'border-line/45 tone-well-40',
                  activeDrag?.payload.kind === 'line' &&
                    lineDrop?.beatIdx === beat.beatIndex &&
                    'border-accent/80'
                )}
              >
                {/* Beat Header (click to preview/select this Beat as the live stage state!) */}
                <div
                  data-drop-beat-header={beat.beatIndex}
                  title="Click to preview & edit this Beat's stage state"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button, [data-popover-body]')) return
                    onSelectBeat?.(isBeatSelected ? null : beat.beatIndex)
                  }}
                  onContextMenu={(e) => {
                    const beatLines = beat.lineIndices.map((li) => rawLines[li]).filter(Boolean)
                    openMenu(e, beat.title, [
                      {
                        label: 'Copy Beat',
                        icon: <Copy className="h-3.5 w-3.5" />,
                        onSelect: () => {
                          copiedBeatBuffer = beatLines.map((l) => structuredClone(l))
                          toast.info('Beat Copied', `Copied "${beat.title}" (${beatLines.length} line${beatLines.length === 1 ? '' : 's'})`)
                        }
                      },
                      {
                        label: 'Duplicate Beat After',
                        icon: <Plus className="h-3.5 w-3.5" />,
                        onSelect: () => {
                          const clones = beatLines.map((l, ci) => ({
                            ...cloneLineWithFreshId(l),
                            ...(ci === 0 ? { beatStart: true, beatTitle: `${beat.title} (Copy)` } : { beatStart: undefined })
                          }))
                          onInsertRawLinesAt(beatEndIdx + 1, clones, `Duplicate ${beat.title}`)
                        }
                      },
                      ...(copiedBeatBuffer
                        ? [
                            {
                              label: `Paste Beat After (${copiedBeatBuffer.length} lines)`,
                              icon: <ClipboardPaste className="h-3.5 w-3.5 text-tint-cyan" />,
                              onSelect: () => {
                                if (!copiedBeatBuffer) return
                                const clones = copiedBeatBuffer.map((l, ci) => ({
                                  ...cloneLineWithFreshId(l),
                                  ...(ci === 0 ? { beatStart: true } : { beatStart: undefined })
                                }))
                                onInsertRawLinesAt(beatEndIdx + 1, clones, 'Paste Beat')
                              }
                            }
                          ]
                        : []),
                      ...(copiedLineBuffer
                        ? [
                            {
                              label: 'Paste Line Inside Beat',
                              icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
                              onSelect: () => {
                                if (!copiedLineBuffer) return
                                const clone = cloneLineWithFreshId(copiedLineBuffer)
                                clone.beatStart = undefined
                                clone.beatTitle = undefined
                                onInsertRawLinesAt(beatEndIdx + 1, [clone], 'Paste Line')
                              }
                            }
                          ]
                        : []),
                      {
                        label: 'Add Visual-Only Beat After (No Text)',
                        icon: <ImagePlus className="h-3.5 w-3.5 text-accent" />,
                        onSelect: () => onInsertVisualBeatAt(beatEndIdx + 1)
                      },
                      ...(beatGroups.length > 1
                        ? [
                            {
                              label: 'Delete Beat',
                              icon: <Trash2 className="h-3.5 w-3.5" />,
                              danger: true,
                              onSelect: () => onDeleteBeat(beat.startIndex, beat.lineIndices.length)
                            }
                          ]
                        : [])
                    ])
                  }}
                  className={cn(
                    'flex items-center justify-between gap-1 px-1.5 py-1.5 cursor-pointer transition-colors',
                    isBeatSelected ? 'bg-accent/15' : 'tone-panel-85 hover:bg-ink/5',
                    !isCollapsed && 'border-b border-line/35',
                    activeDrag?.payload.kind === 'line' &&
                      lineDrop?.beatIdx === beat.beatIndex &&
                      lineDrop.localPos === 0 &&
                      isCollapsed &&
                      'bg-accent/15'
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-0.5">
                    <span
                      title="Drag to reorder Beat"
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        beginBeatDrag(e, beat.beatIndex, beat.title)
                      }}
                      className="inline-flex shrink-0 items-center gap-0.5 px-0.5 text-faint hover:text-tint-cyan cursor-grab active:cursor-grabbing"
                    >
                      <GripVertical className="h-3.5 w-3.5 shrink-0" />
                    </span>
                    <button
                      type="button"
                      title={isCollapsed ? 'Expand Beat' : 'Collapse Beat'}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleBeatCollapsed(beatKey)
                      }}
                      className="flex h-5 w-4 shrink-0 items-center justify-center text-dim hover:text-ink cursor-pointer"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                    <span
                      className={cn(
                        'shrink-0 px-1 py-px font-data text-[9.5px] font-bold',
                        isBeatSelected ? 'bg-accent text-on-accent' : 'text-tint-cyan'
                      )}
                    >
                      B{beat.beatIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1" onClick={(e) => { e.stopPropagation(); onSelectBeat?.(beat.beatIndex) }}>
                      <DraftInput
                        value={headLine?.beatTitle ?? `Beat ${beat.beatIndex + 1}`}
                        onValue={(next) =>
                          onUpdateLine(beat.startIndex, { beatTitle: next.trim() || undefined })
                        }
                        placeholder={`Beat ${beat.beatIndex + 1}`}
                        className="h-5 w-full border border-transparent bg-transparent px-1 font-display text-[11px] font-bold text-ink hover:border-line/50 focus:border-accent focus:tone-well-80 focus:outline-none"
                      />
                    </div>
                    {isCollapsed && (
                      <span className="shrink-0 font-data text-[9px] text-faint">
                        ({beat.lineIndices.length})
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Popover
                      side="bottom"
                      align="start"
                      className="w-[340px] max-h-[65vh] overflow-y-auto p-2.5"
                      trigger={
                        <span
                          title="Persistent visual FX for this Beat"
                          className={cn(
                            'inline-flex h-6 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                            headLine?.beatEffects?.length
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/45 text-dim hover:border-accent hover:text-ink'
                          )}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          <span>
                            {headLine?.beatEffects?.length ? `FX ${headLine.beatEffects.length}` : 'FX'}
                          </span>
                        </span>
                      }
                    >
                      <div className="flex flex-col gap-2">
                        <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
                          {beat.title} — Persistent Beat FX
                        </span>
                        <span className="text-[10px] text-dim">
                          Applies to every line in this Beat; resets at the next Beat.
                        </span>
                        <VisualEffectsPicker
                          effects={headLine?.beatEffects ?? []}
                          compact
                          onChange={(beatEffects) =>
                            onUpdateLine(beat.startIndex, {
                              beatEffects: beatEffects.length ? beatEffects : undefined
                            })
                          }
                        />
                      </div>
                    </Popover>
                    {beat.beatIndex > 0 && (
                      <>
                        <button
                          type="button"
                          title={
                            beat.keepStage
                              ? 'Keeps prior Beat stage & FX — click to reset'
                              : 'Resets stage & FX at Beat start — click to keep'
                          }
                          onClick={() =>
                            onUpdateLine(beat.startIndex, {
                              beatKeepStage: !beat.keepStage || undefined
                            })
                          }
                          className={cn(
                            'inline-flex h-6 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                            beat.keepStage
                              ? 'border-line/50 text-dim hover:text-ink'
                              : 'border-tint-cyan/55 bg-tint-cyan/15 text-tint-cyan'
                          )}
                        >
                          <Eraser className="h-2.5 w-2.5" />
                          <span>{beat.keepStage ? 'Keep' : 'Reset'}</span>
                        </button>
                        <button
                          type="button"
                          title="Merge Beat into previous Beat"
                          onClick={() =>
                            onUpdateLine(beat.startIndex, {
                              beatStart: undefined,
                              beatTitle: undefined,
                              beatKeepStage: undefined,
                              beatEffects: undefined
                            })
                          }
                          className="px-1 font-ui text-[9px] text-dim hover:text-alert cursor-pointer"
                        >
                          Merge
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Collapsible Line List inside Beat */}
                {!isCollapsed && (
                  <>
                    <div className="flex flex-col p-1">
                      {beat.lineIndices.map((idx, localIdx) => {
                        const line = rawLines[idx]
                        const active = idx === focusIndex
                        const info = resolveLineDisplay(line)
                        const fxCount = (line.effects?.length ?? 0) + (line.sfx?.length ?? 0)
                        const isDraggedLine =
                          activeDrag?.payload.kind === 'line' && activeDrag.payload.fromIdx === idx
                        const showDropBefore =
                          activeDrag?.payload.kind === 'line' &&
                          lineDrop?.beatIdx === beat.beatIndex &&
                          lineDrop.localPos === localIdx
                        const showDropAfter =
                          activeDrag?.payload.kind === 'line' &&
                          localIdx === beat.lineIndices.length - 1 &&
                          lineDrop?.beatIdx === beat.beatIndex &&
                          lineDrop.localPos === beat.lineIndices.length
                        const cueTitle =
                          line.cueHoldMs === -1
                            ? 'Stage Cue (Click)'
                            : line.cueHoldMs === 0
                              ? 'Stage Cue (Instant)'
                              : `Stage Cue (${((line.cueHoldMs ?? 900) / 1000).toFixed(1)}s)`

                        return (
                          <div key={line.id} className="group/row flex flex-col">
                            {showDropBefore && <div className="my-0.5 h-0.5 w-full bg-accent shadow-sm" />}

                            <div
                              data-drop-line
                              data-beat-idx={beat.beatIndex}
                              data-local-idx={localIdx}
                              role="button"
                              tabIndex={0}
                              title="Click to edit · Drag to reorder or move Beat"
                              onPointerDown={(e) => {
                                if ((e.target as HTMLElement).closest('button')) return
                                beginLineDrag(e, idx, line.cueOnly ? cueTitle : `${info.label}: ${line.text.slice(0, 28)}`)
                              }}
                              onContextMenu={(e) => {
                                const isHiddenBox = line.textLayout?.preset === 'hidden'
                                openMenu(e, line.cueOnly ? cueTitle : info.label, [
                                  {
                                    label: 'Copy Line',
                                    icon: <Copy className="h-3.5 w-3.5" />,
                                    onSelect: () => {
                                      copiedLineBuffer = structuredClone(line)
                                      toast.info('Line Copied', line.text.trim().slice(0, 36) || info.label)
                                    }
                                  },
                                  {
                                    label: 'Duplicate Line Below',
                                    icon: <Plus className="h-3.5 w-3.5" />,
                                    onSelect: () => {
                                      const clone = cloneLineWithFreshId(line)
                                      clone.beatStart = undefined
                                      clone.beatTitle = undefined
                                      onInsertRawLinesAt(idx + 1, [clone], 'Duplicate line')
                                    }
                                  },
                                  ...(copiedLineBuffer
                                    ? [
                                        {
                                          label: 'Paste Line Below',
                                          icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
                                          onSelect: () => {
                                            if (!copiedLineBuffer) return
                                            const clone = cloneLineWithFreshId(copiedLineBuffer)
                                            clone.beatStart = undefined
                                            clone.beatTitle = undefined
                                            onInsertRawLinesAt(idx + 1, [clone], 'Paste line')
                                          }
                                        },
                                        {
                                          label: 'Paste Line Config Onto This Line (Cam/FX/Props/Style)',
                                          icon: <ClipboardPaste className="h-3.5 w-3.5 text-tint-cyan" />,
                                          onSelect: () => {
                                            if (!copiedLineBuffer) return
                                            onUpdateLine(idx, extractLineConfigPatch(copiedLineBuffer))
                                            toast.success('Line Config Pasted', `Applied settings to Line #${idx + 1}.`)
                                          }
                                        }
                                      ]
                                    : []),
                                  {
                                    label: isHiddenBox ? 'Show Dialogue Box on This Line' : 'Hide Dialogue Box (Image/Props Only)',
                                    icon: <EyeOff className="h-3.5 w-3.5 text-tint-cyan" />,
                                    onSelect: () =>
                                      onUpdateLine(idx, {
                                        textLayout: isHiddenBox ? undefined : { preset: 'hidden' }
                                      })
                                  },
                                  ...(idx > beat.startIndex
                                    ? [
                                        {
                                          label: 'Split Into New Beat Here',
                                          icon: <Scissors className="h-3.5 w-3.5 text-tint-cyan" />,
                                          onSelect: () => onSplitLineIntoBeat(idx)
                                        }
                                      ]
                                    : []),
                                  ...(rawLines.length > 1
                                    ? [
                                        {
                                          label: 'Delete Line',
                                          icon: <Trash2 className="h-3.5 w-3.5" />,
                                          danger: true,
                                          onSelect: () => onDeleteLine(idx)
                                        }
                                      ]
                                    : [])
                                ])
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                onFocusIndex(idx === focusIndex && (e.ctrlKey || e.metaKey) ? null : idx)
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  onFocusIndex(idx)
                                }
                              }}
                              className={cn(
                                'flex items-center gap-1.5 border px-1.5 py-1.5 transition-colors cursor-grab active:cursor-grabbing',
                                isDraggedLine && 'opacity-35',
                                active
                                  ? 'border-accent bg-accent/14 text-ink'
                                  : line.cueOnly
                                    ? 'border-dashed border-accent/40 tone-panel-50 hover:border-accent'
                                    : 'border-transparent hover:border-line/50 hover:tone-panel-60'
                              )}
                            >
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-faint opacity-55 group-hover/row:opacity-100" />

                              {line.cueOnly ? (
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center border border-accent/60 bg-accent/15 text-accent">
                                  <Zap className="h-3.5 w-3.5" />
                                </div>
                              ) : (
                                <MiniAvatar sheetId={info.sheetId} portrait={info.portrait} />
                              )}

                              <div className="flex min-w-0 flex-1 flex-col">
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={cn(
                                      'truncate font-display text-[11px] font-bold',
                                      line.cueOnly ? 'text-accent' : info.hasSpeaker ? 'text-ink' : 'text-dim'
                                    )}
                                  >
                                    {line.cueOnly ? cueTitle : info.label}
                                  </span>
                                  <div className="flex shrink-0 items-center gap-1">
                                    {!line.cueOnly && info.hasSpeaker && (
                                      stageInfo?.[idx] ? (
                                        <StageCarryBadge info={stageInfo[idx]} />
                                      ) : (
                                        <span className="font-label text-[8.5px] font-bold text-faint">{slotShort(info.side)}</span>
                                      )
                                    )}
                                    {(line.camera || line.cameraReset) && (
                                      <Camera className="h-2.5 w-2.5 text-tint-cyan" />
                                    )}
                                    {(fxCount > 0 || line.clearEffects || line.removeEffects?.length) && (
                                      <Zap className="h-2.5 w-2.5 text-accent" />
                                    )}
                                  </div>
                                </div>
                                <span className="truncate font-serif text-[10.5px] text-dim">
                                  {line.textLayout?.preset === 'hidden'
                                    ? `Visual only${line.props?.length ? ` · ${line.props.length} prop${line.props.length === 1 ? '' : 's'}` : ''}`
                                    : line.text.trim() || (line.cueOnly ? 'VFX / camera / SFX cue' : 'Empty line…')}
                                </span>
                              </div>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="hidden shrink-0 items-center gap-0.5 group-hover/row:flex"
                              >
                                {idx > beat.startIndex && (
                                  <button
                                    type="button"
                                    title="Split into new Beat here"
                                    onClick={() => onSplitLineIntoBeat(idx)}
                                    className="p-0.5 text-dim hover:text-tint-cyan cursor-pointer"
                                  >
                                    <Scissors className="h-3 w-3" />
                                  </button>
                                )}
                                {rawLines.length > 1 && (
                                  <button
                                    type="button"
                                    title="Delete line"
                                    onClick={() => onDeleteLine(idx)}
                                    className="p-0.5 text-dim hover:text-alert cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {showDropAfter && <div className="my-0.5 h-0.5 w-full bg-accent shadow-sm" />}

                            {/* Insert-Between Strip (sized cleanly to prevent misclicks) */}
                            <div className="group/ins relative flex h-3.5 items-center justify-center">
                              <div className="pointer-events-none absolute inset-x-1 h-px bg-transparent transition-colors group-hover/ins:bg-accent/55" />
                              {!activeDrag && (
                                <div className="relative z-10 hidden items-center gap-1.5 group-hover/ins:flex">
                                  <button
                                    type="button"
                                    title="Insert line here"
                                    onClick={() => onInsertLineAt(idx + 1, null)}
                                    className="inline-flex h-6 items-center gap-1 border border-accent/65 tone-panel-95 px-2 font-ui text-[10px] font-semibold text-accent shadow-md hover:bg-accent hover:text-on-accent cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Line</span>
                                  </button>
                                  <button
                                    type="button"
                                    title="Insert FX/Camera cue here"
                                    onClick={() => onInsertCueAt(idx + 1)}
                                    className="inline-flex h-6 items-center gap-1 border border-accent/55 tone-panel-95 px-2 font-ui text-[10px] font-semibold text-accent shadow-md hover:bg-accent hover:text-on-accent cursor-pointer"
                                  >
                                    <Zap className="h-3 w-3" />
                                    <span>FX</span>
                                  </button>
                                  <button
                                    type="button"
                                    title="Start new Beat here"
                                    onClick={() => onInsertNewBeatAt(idx + 1)}
                                    className="inline-flex h-6 items-center gap-1 border border-tint-cyan/65 tone-panel-95 px-2 font-ui text-[10px] font-semibold text-tint-cyan shadow-md hover:bg-tint-cyan/20 cursor-pointer"
                                  >
                                    <span>+ Beat</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* Per-Beat Footer Quick-Add + End-of-Beat Drop Zone */}
                    <div
                      data-drop-beat-footer={beat.beatIndex}
                      data-beat-count={beat.lineIndices.length}
                      className={cn(
                        'flex items-center gap-1.5 border-t border-line/30 tone-well-60 px-2 py-1.5 transition-colors',
                        activeDrag?.payload.kind === 'line' &&
                          lineDrop?.beatIdx === beat.beatIndex &&
                          lineDrop.localPos === beat.lineIndices.length &&
                          'bg-accent/15'
                      )}
                    >
                      <button
                        type="button"
                        title="Add line to end of Beat"
                        onClick={() => onInsertLineAt(beatEndIdx + 1, null)}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 border border-line/45 tone-panel-80 px-2 font-ui text-[10.5px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Line</span>
                      </button>
                      <button
                        type="button"
                        title="Add FX / Camera cue to end of Beat"
                        onClick={() => onInsertCueAt(beatEndIdx + 1)}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 border border-accent/45 bg-accent/10 px-2 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                      >
                        <Zap className="h-3 w-3" />
                        <span>FX Cue</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {showBeatDropAfter && <div className="mt-1.5 h-1 w-full bg-tint-cyan shadow-sm" />}
            </div>
          )
        })}
      </div>

      {/* Right-Edge Horizontal Resize Sash */}
      <div
        title="Drag to resize Beats rail"
        onPointerDown={startResizeRail}
        className="absolute inset-y-0 -right-0.5 z-20 w-1.5 cursor-col-resize hover:bg-accent/55"
      />

      {/* Floating Drag Ghost Pill */}
      {activeDrag && (
        <div
          style={{ left: activeDrag.x + 14, top: activeDrag.y - 12 }}
          className={cn(
            'shell-slate pointer-events-none fixed z-[999] flex max-w-[240px] items-center gap-1.5 border px-2.5 py-1 font-display text-[11px] font-bold shadow-2xl',
            activeDrag.payload.kind === 'beat'
              ? 'border-tint-cyan text-tint-cyan'
              : 'border-accent text-accent'
          )}
        >
          <GripVertical className="h-3 w-3 shrink-0" />
          <span className="truncate">{activeDrag.payload.label}</span>
        </div>
      )}
    </aside>
  )
}
