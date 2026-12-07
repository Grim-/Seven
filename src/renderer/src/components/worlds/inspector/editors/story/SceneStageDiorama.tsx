import { useMemo } from 'react'
import { ChevronDown, ChevronUp, Eraser, ImagePlus, Plus, UserCheck, Users, X, Zap } from 'lucide-react'
import {
  dynamicActorDef,
  groupLinesIntoBeats,
  isDynamicActorRef,
  resolveStageStateAtLine,
  type StageSlotActor,
  type StageSlotSide,
  type StoryDialogueLine,
  type StoryNodeData
} from '@shared/game/storyboards'
import { resolveActiveEffects } from '@shared/visualEffects'
import { cn } from '../../../../../lib/cn'
import { findPage, useData, usePage } from '../../../../../store/data'
import { VisualEffectsLayer } from '../../../../backdrop/VisualEffectsLayer'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu, StageBackdrop } from '../../../../play/stageVisuals'

const SLOTS: readonly StageSlotSide[] = ['left', 'center', 'right']

const SLOT_LABEL: Record<StageSlotSide, string> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  back_left: 'Back L',
  back_center: 'Back C',
  back_right: 'Back R'
}

function SlotStandee({
  actor,
  onClickPortrait,
  onExitSlot
}: {
  actor: StageSlotActor
  onClickPortrait?: (e: React.MouseEvent) => void
  onExitSlot?: () => void
}) {
  const pages = useData((s) => s.pages)
  const rawSheet = actor.speakerSheet?.trim() || ''
  const dyn = dynamicActorDef(rawSheet)
  const staticSheet = dyn ? '' : rawSheet
  const sheetMeta = staticSheet ? findPage(pages, staticSheet) : undefined
  const sheetPage = usePage(sheetMeta?.id ?? (staticSheet || null))
  const sheetPortrait =
    (sheetPage as { portrait?: string; image?: string } | null)?.portrait ??
    (sheetPage as { image?: string } | null)?.image ??
    undefined
  const portrait = actor.speakerImage || sheetPortrait
  const label = actor.speakerName || dyn?.shortLabel || sheetPage?.title || sheetMeta?.title || 'Speaker'

  return (
    <div
      className={cn(
        'group/slot relative flex h-full flex-col items-center justify-end transition-all duration-200',
        actor.speaking ? 'z-[4] scale-[1.03]' : 'z-[2] scale-[0.94]'
      )}
    >
      {/* Standee Visual (click active speaker to override expression/portrait!) */}
      <button
        type="button"
        title={
          actor.speaking
            ? `Click to change ${label}'s portrait / expression on this line`
            : `${label} (listening on ${SLOT_LABEL[actor.slot]})`
        }
        onClick={(e) => {
          e.stopPropagation()
          onClickPortrait?.(e)
        }}
        className={cn(
          'relative flex h-[92%] w-24 items-end justify-center overflow-hidden transition-all',
          onClickPortrait ? 'cursor-pointer' : 'cursor-default',
          actor.speaking
            ? 'brightness-100 saturate-100'
            : 'brightness-[0.55] saturate-[0.7] hover:brightness-75'
        )}
      >
        {portrait ? (
          <AssetMedia
            id={portrait}
            className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,currentColor_72%,transparent_100%)]"
          />
        ) : (
          <div
            className={cn(
              'mb-7 flex h-14 w-14 flex-col items-center justify-center gap-0.5 border',
              dyn?.token === '@player'
                ? 'border-accent/60 bg-accent/15 text-accent'
                : dyn
                  ? 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
                  : 'border-line/60 tone-panel-85 text-dim'
            )}
          >
            {dyn?.token === '@player' ? (
              <UserCheck className="h-5 w-5" />
            ) : dyn ? (
              <Users className="h-5 w-5" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            <span className="font-label text-[8px] uppercase">{dyn ? 'Live' : 'Art'}</span>
          </div>
        )}
        {onClickPortrait && (
          <span className="pointer-events-none absolute inset-x-2 bottom-7 flex items-center justify-center border border-accent/60 tone-panel-90 py-0.5 font-ui text-[9px] font-semibold text-accent opacity-0 transition-opacity group-hover/slot:opacity-100">
            Portrait
          </span>
        )}
      </button>

      {/* Slot Badge + Exit Stage Button on silent characters */}
      <div className="pointer-events-auto absolute top-1.5 flex items-center gap-1">
        <span
          className={cn(
            'border px-1.5 py-0.5 font-display text-[9px] font-bold shadow',
            actor.speaking
              ? 'border-accent bg-accent text-on-accent'
              : 'border-line/55 tone-panel-90 text-dim'
          )}
        >
          {label}
        </span>
        {!actor.speaking && onExitSlot && (
          <button
            type="button"
            title={`Dismiss ${label} from ${SLOT_LABEL[actor.slot]} on this line`}
            onClick={(e) => {
              e.stopPropagation()
              onExitSlot()
            }}
            className="flex h-4 w-4 items-center justify-center border border-line/60 tone-panel-90 text-dim hover:border-alert hover:text-alert cursor-pointer"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * Interactive Visual Novel Mini-Stage Diorama sitting directly above the script flow.
 * Shows the live multi-character stage (`Left` / `Center` / `Right`) at the focused line,
 * with active-speaker focus + listener dimming, direct portrait swapping, slot placement,
 * silent character dismissal, and a clickable beat filmstrip.
 */
export function SceneStageDiorama({
  nodeData,
  nodeTitle,
  resolvedLines,
  focusIndex,
  collapsed,
  onToggleCollapse,
  onFocusIndex,
  onMoveSpeakerToSlot,
  onExitSlot,
  onToggleClearStage,
  onPickActivePortrait
}: {
  nodeData: StoryNodeData
  nodeTitle: string
  resolvedLines: readonly StoryDialogueLine[]
  focusIndex: number
  collapsed: boolean
  onToggleCollapse: () => void
  onFocusIndex: (idx: number) => void
  onMoveSpeakerToSlot: (side: StageSlotSide) => void
  onExitSlot: (side: StageSlotSide) => void
  onToggleClearStage: () => void
  onPickActivePortrait: (assetId: string | undefined) => void
}) {
  const safeIdx = Math.min(Math.max(0, focusIndex), Math.max(0, resolvedLines.length - 1))
  const activeLine = resolvedLines[safeIdx]
  const baseEffects = useMemo(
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
        effects: baseEffects
      }),
    [resolvedLines, safeIdx, nodeData.camera, baseEffects]
  )
  const stageSlots = stageState.slots
  const hasActiveSpeaker = Boolean(activeLine?.speakerSheet || activeLine?.speakerName || activeLine?.speakerImage)
  const activeSpeakerLabel =
    activeLine?.speakerName?.trim() ||
    (isDynamicActorRef(activeLine?.speakerSheet) ? dynamicActorDef(activeLine?.speakerSheet)?.shortLabel : '') ||
    ''

  if (collapsed) {
    return (
      <div className="flex items-center justify-between gap-2 border border-line/45 tone-well-60 px-2.5 py-1">
        <div className="flex min-w-0 items-center gap-2 text-[10.5px]">
          <span className="font-label text-[9px] font-bold caps-8 text-accent">Stage</span>
          <span className="font-data text-[10px] text-dim">
            Line {safeIdx + 1} / {resolvedLines.length}
          </span>
          <span className="truncate text-faint">
            {stageSlots.occupied.length
              ? stageSlots.occupied.map((a) => `${SLOT_LABEL[a.slot][0]}:${a.speakerName || 'Speaker'}`).join(' · ')
              : 'Empty stage'}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex items-center gap-1 font-ui text-[10px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <ChevronDown className="h-3 w-3" />
          Show Stage
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col border border-line/55 bg-bg">
      {/* Interactive Visual Stage Viewport (Standees live inside StageBackdrop's camera rig!) */}
      <div className="relative h-[168px] w-full overflow-hidden">
        <StageBackdrop
          backdropImage={activeLine?.image ?? nodeData.image}
          darken="medium"
          camera={stageState.camera}
          cameraMove={nodeData.cameraMove}
        >
          {/* 3 Interactive Scene-Space Stage Slots: Left · Center · Right */}
          <div className="pointer-events-auto absolute inset-0 z-[2] grid h-full grid-cols-3 px-4 pb-8 pt-1">
            {SLOTS.map((side) => {
              const occupant = stageSlots[side]
              if (occupant) {
                return (
                  <SlotStandee
                    key={`${side}:${occupant.actorKey}`}
                    actor={occupant}
                    onClickPortrait={
                      occupant.speaking
                        ? (e) =>
                            openArtMenu(e, {
                              title: `Portrait — ${occupant.speakerName || `Line #${safeIdx + 1}`}`,
                              prompt: `${occupant.speakerName || nodeTitle} ${activeLine?.text?.slice(0, 70) || ''}`.trim(),
                              currentImage: activeLine?.speakerImage || occupant.speakerImage || null,
                              onPicked: (assetId) => onPickActivePortrait(assetId || undefined)
                            })
                        : undefined
                    }
                    onExitSlot={!occupant.speaking ? () => onExitSlot(side) : undefined}
                  />
                )
              }
              return (
                <div key={side} className="flex items-center justify-center">
                  {hasActiveSpeaker && (
                    <button
                      type="button"
                      title={`Move ${activeSpeakerLabel || 'speaker'} to ${SLOT_LABEL[side]}`}
                      onClick={() => onMoveSpeakerToSlot(side)}
                      className="inline-flex items-center gap-1 border border-dashed border-line/40 tone-panel-60 px-2 py-1 font-ui text-[9.5px] font-semibold text-faint opacity-55 transition-all hover:border-accent hover:text-accent hover:opacity-100 cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      <span>{SLOT_LABEL[side]}</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </StageBackdrop>
        <VisualEffectsLayer
          effects={stageState.effects}
          lightingZ="z-[1]"
          atmosphereZ="z-[5]"
          impactZ={null}
          listenBus={false}
        />

        {/* Top-Right Compact Stage Controls */}
        <div className="absolute right-2 top-1.5 z-20 flex items-center gap-1">
          <button
            type="button"
            title="Dismiss all characters standing on stage before this line"
            onClick={onToggleClearStage}
            className={cn(
              'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
              activeLine?.clearStage
                ? 'border-alert bg-alert/20 text-alert'
                : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
            )}
          >
            <Eraser className="h-2.5 w-2.5" />
            <span>{activeLine?.clearStage ? 'Stage Cleared' : 'Clear Stage'}</span>
          </button>
          <button
            type="button"
            title="Collapse stage strip"
            onClick={onToggleCollapse}
            className="flex h-5 w-5 items-center justify-center border border-line/55 tone-panel-90 text-dim hover:text-ink cursor-pointer"
          >
            <ChevronUp className="h-3 w-3" />
          </button>
        </div>

        {/* Bottom Live VN Dialogue Plaque Preview */}
        <div className="pointer-events-none absolute inset-x-3 bottom-1.5 z-10 flex flex-col">
          {activeLine?.cueOnly ? (
            <div className="border border-accent/65 tone-panel-95 px-2.5 py-1 text-center backdrop-blur-xs">
              <span className="inline-flex items-center gap-1 font-display text-[10.5px] font-bold text-accent">
                <Zap className="h-3 w-3" />
                {activeLine.text?.trim() ||
                  (activeLine.cueHoldMs === -1
                    ? 'Stage Cue (Wait for Click)'
                    : activeLine.cueHoldMs === 0
                      ? 'Stage Cue (Instant)'
                      : `Stage Cue (${activeLine.cueHoldMs ?? 900}ms)`)}
              </span>
            </div>
          ) : (
            <>
              {activeSpeakerLabel && (
                <span className="self-start border border-b-0 border-accent/60 tone-panel-95 px-2 py-0.5 font-display text-[9.5px] font-bold text-accent">
                  {activeSpeakerLabel}
                </span>
              )}
              <div className="border border-line/60 tone-panel-90 px-2.5 py-1 backdrop-blur-xs">
                <p className={cn('line-clamp-1 font-serif text-[11px] text-ink', !activeSpeakerLabel && 'italic text-dim')}>
                  {activeLine?.text?.trim() || 'Write this beat below…'}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Clickable Beat-Grouped Scene Filmstrip */}
      {resolvedLines.length > 1 && (
        <div className="flex items-center gap-1 overflow-x-auto border-t border-line/40 tone-well-70 px-2 py-1">
          {groupLinesIntoBeats(resolvedLines).map((beat) => (
            <div key={`b-${beat.beatIndex}`} className="flex shrink-0 items-center gap-1">
              {beat.beatIndex > 0 && <span className="mx-0.5 h-3.5 w-px bg-line/50" />}
              <span className="font-label text-[8.5px] font-bold caps-8 text-tint-cyan">
                {beat.title}
              </span>
              {beat.lineIndices.map((i) => {
                const l = resolvedLines[i]
                const active = i === safeIdx
                const name = l.cueOnly
                  ? 'FX'
                  : l.speakerName?.trim() ||
                    (isDynamicActorRef(l.speakerSheet) ? dynamicActorDef(l.speakerSheet)?.shortLabel : '') ||
                    'Narrator'
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onFocusIndex(i)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-ui text-[9.5px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent/18 text-ink'
                        : l.cueOnly
                          ? 'border-accent/40 bg-accent/10 text-accent hover:border-accent'
                          : 'border-line/40 tone-panel-70 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    {l.cueOnly ? (
                      <Zap className="h-2.5 w-2.5 text-accent" />
                    ) : (
                      <span className={cn('font-data text-[9px]', active ? 'text-accent' : 'text-faint')}>#{i + 1}</span>
                    )}
                    <span className="max-w-[72px] truncate">{name}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
