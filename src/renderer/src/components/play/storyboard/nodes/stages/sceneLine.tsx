import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { STAGE_ENTER_STYLE, STAGE_EXIT_STYLE, useLeavingActors } from '../../stagePresence'
import { ChevronRight, Eye, EyeOff, History, Play, Pause, X } from 'lucide-react'
import { showName } from '@shared/ids'
import {
  formatSpeakerDisplayName,
  interpolateStoryVars,
  isDynamicActorRef,
  resolveDynamicActorFallbackName,
  resolveDynamicActorSheet,
  resolveLinePacing,
  resolveSceneLines,
  resolveStageStateAtLine,
  type StageSlotActor,
  type StageSlotSide
} from '@shared/game/storyboards'
import { resolveActiveEffects } from '@shared/visualEffects'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../../lib/cn'
import { applyStageAudio, playSfx } from '../../../../../store/audio'
import { Markdown } from '../../../../chat/Markdown'
import { resolveExpressionVisual, useSheetVisuals } from '../../../../data/sheet/useSheetVisuals'
import { useStageCharacterAvatar } from '../../../../data/sheet/useExpressionAvatar'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { useDialogue } from '../../../dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from '../../../hud/AgentNarrationStream'
import { sendParleyToChat } from '../../../parleyBridge'
import { CharacterStandee } from '../../../stageVisuals'
import { OwnWordsRow } from '../../layouts/OwnWordsRow'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance, useTextReveal } from '../../stagePacing'
import {
  resolveTextBoxStyle,
  resolveTextContainerPosition,
  resolveTextFontClass,
  resolveTextPlaqueClass,
  resolveTextToneClass,
  useStagePropHandler
} from '../../StagePropsLayer'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

const STANDEE_POSITIONS = new Map<StageSlotSide, string>([
  ['right', 'right-6 bottom-10 w-[38%] max-w-[440px]'],
  ['center', 'left-1/2 -translate-x-1/2 bottom-10 w-[42%] max-w-[480px]'],
  ['left', 'left-6 bottom-10 w-[38%] max-w-[440px]'],
  ['back_right', 'right-[16%] bottom-[18%] w-[28%] max-w-[320px]'],
  ['back_center', 'left-1/2 -translate-x-1/2 bottom-[20%] w-[30%] max-w-[340px]'],
  ['back_left', 'left-[16%] bottom-[18%] w-[28%] max-w-[320px]']
])

function StageSlotStandee({
  actor,
  nodeId,
  saveParty,
  playerSheet,
  mergedFlags,
  presence
}: {
  actor: StageSlotActor
  nodeId: string
  saveParty?: readonly string[]
  playerSheet: string | null
  mergedFlags: Record<string, string | number | boolean>
  /** Entrance or exit animation. */
  presence?: CSSProperties
}) {
  const rawSheet = actor.speakerSheet?.trim() || ''
  const resolvedSheet = rawSheet
    ? resolveDynamicActorSheet(rawSheet, {
        playerSheet,
        party: saveParty,
        flags: mergedFlags,
        seed: `${nodeId}:${actor.actorKey}`
      })
    : null
  const sheetPreview = useEntryPreview(resolvedSheet ? actorLink(resolvedSheet) : '')
  const sheetEntry = sheetPreview && !('missing' in sheetPreview) ? sheetPreview : null
  const visuals = useSheetVisuals(resolvedSheet)
  const resolved = resolveExpressionVisual(visuals, {
    explicitImage: actor.speakerImage,
    expression: actor.speakerExpression,
    flipX: actor.speakerFlipX,
    flipY: actor.speakerFlipY,
    fallbackImage: sheetEntry?.image ?? undefined
  })
  const live = useStageCharacterAvatar(resolvedSheet, actor.speakerExpression, resolved, actor.speaking, actor.speakerMotion)
  const portrait = resolved.assetId || null
  if (!portrait && !live?.avatar) return null

  const label = actor.speakerName || (sheetEntry ? showName(sheetEntry.title) : '')
  const pos = STANDEE_POSITIONS.get(actor.slot) ?? STANDEE_POSITIONS.get('left')!

  const isBack = actor.slot.startsWith('back_')
  return (
    <div
      style={presence}
      className={cn(
        'pointer-events-none absolute top-6 origin-bottom transition-all duration-300',
        pos,
        actor.speaking
          ? isBack
            ? 'z-[2] scale-[0.88] brightness-95 saturate-100 opacity-100'
            : 'z-[4] scale-[1.02] brightness-100 saturate-100 opacity-100'
          : isBack
            ? 'z-[1] scale-[0.8] brightness-[0.45] saturate-[0.65] opacity-80'
            : 'z-[3] scale-[0.95] brightness-[0.55] saturate-[0.72] opacity-90'
      )}
    >
      <CharacterStandee
        image={portrait}
        name={label || 'Speaker'}
        flipX={resolved.flipX}
        flipY={resolved.flipY}
        avatar={live?.avatar}
        avatarPose={live?.pose}
        align={actor.slot === 'center' || actor.slot === 'back_center' ? 'center' : 'left'}
      />
    </div>
  )
}

function SceneLineStage(stageProps: StageProps) {
  const {
    node,
    engine: vm,
    world,
    isStandalone,
    save,
    playerSheet,
    mergedFlags,
    dayPhase,
    activeMoodScope,
    activeWeather
  } = stageProps
  const handlePropInteract = useStagePropHandler(stageProps)
  const [subStepIdx, setSubStepIdx] = useState(0)
  const [hideUi, setHideUi] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [autoMode, setAutoMode] = useState(false)

  const lines = useMemo(() => resolveSceneLines(node.data, node.title), [node.data, node.title])
  const idx = Math.min(subStepIdx, Math.max(0, lines.length - 1))
  const activeLine = lines[idx]
  const baseSceneEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: node.data.weather ?? activeWeather ?? undefined,
        moodPreset: node.data.moodPreset ?? activeMoodScope?.preset,
        moodStrength: node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35,
        effects: node.data.effects
      }),
    [node.data.weather, activeWeather, node.data.moodPreset, activeMoodScope?.preset, node.data.moodStrength, activeMoodScope?.strength, node.data.effects]
  )
  const stageState = useMemo(
    () =>
      resolveStageStateAtLine(lines, idx, {
        camera: node.data.camera,
        effects: baseSceneEffects,
        props: node.data.props,
        textLayout: node.data.textLayout
      }),
    [lines, idx, node.data.camera, baseSceneEffects, node.data.props, node.data.textLayout]
  )
  const stageSlots = stageState.slots
  const leavingActors = useLeavingActors(stageSlots.occupied)
  const textPos = resolveTextContainerPosition(stageState.textLayout)
  const boxStyle = resolveTextBoxStyle(stageState.textLayout?.box)
  const textAlignCls =
    stageState.textLayout?.align === 'center'
      ? 'text-center'
      : stageState.textLayout?.align === 'right'
        ? 'text-right'
        : 'text-left'

  const rawSpeakerSheet = activeLine?.speakerSheet?.trim() || ''
  const isDynSpeaker = isDynamicActorRef(rawSpeakerSheet)
  const resolvedSheet = rawSpeakerSheet
    ? resolveDynamicActorSheet(rawSpeakerSheet, {
        playerSheet,
        party: save?.party,
        flags: mergedFlags,
        seed: `${node.id}:${activeLine?.id ?? idx}`
      })
    : null
  const sheetPreview = useEntryPreview(resolvedSheet ? actorLink(resolvedSheet) : '')
  const sheetEntry = sheetPreview && !('missing' in sheetPreview) ? sheetPreview : null
  const ambientPortrait = activeLine?.speakerImage || sheetEntry?.image || null
  const dynamicFallbackName = isDynSpeaker ? resolveDynamicActorFallbackName(rawSpeakerSheet, mergedFlags) : ''
  const rawName =
    activeLine?.speakerName && !(isDynSpeaker && !sheetEntry && activeLine.speakerName === dynamicFallbackName)
      ? activeLine.speakerName
      : ''
  const speaker = formatSpeakerDisplayName(
    interpolateStoryVars(
      isDynSpeaker
        ? (sheetEntry ? showName(sheetEntry.title) : (rawName || dynamicFallbackName))
        : (activeLine?.speakerName || (sheetEntry ? showName(sheetEntry.title) : '')),
      mergedFlags
    ),
    stageState.textLayout?.nameCase
  )
  const textFontCls = resolveTextFontClass(stageState.textLayout?.font)
  const nameToneCls = resolveTextToneClass(stageState.textLayout?.nameTone, 'text-accent')
  const bodyToneCls = resolveTextToneClass(stageState.textLayout?.textTone, !speaker ? 'text-ink/90' : 'text-ink/95')
  const isDramatic = stageState.textLayout?.style === 'dramatic'
  const isSubtle = stageState.textLayout?.style === 'subtle'
  const isCueOnly = Boolean(activeLine?.cueOnly)
  const lineText = interpolateStoryVars(activeLine?.text ?? '', mergedFlags)
  const hasMore = idx < lines.length - 1
  const allowCustomResponse = Boolean(node.data.allowDmImprov)
  const showCustomResponse = allowCustomResponse && !hasMore && !isCueOnly

  const pacing = resolveLinePacing(node.data, activeLine)
  const typed = useTextReveal(lineText, pacing.reveal, {
    runKey: `${node.id}:${idx}:${activeLine?.id ?? ''}`,
    enabled: !isCueOnly,
    pauseBeforeMs: pacing.pauseBeforeMs,
    interruptAtPct: hasMore ? pacing.interruptAtPct : null
  })

  const handleCustomResponse = useCallback(
    (playerText: string) => {
      if (lineText.trim()) vm.recordBeat(speaker ? `**${speaker}:** "${lineText}"` : lineText)
      const varName = node.data.varName?.trim() || 'own_words'
      vm.setFlagValue(varName, playerText)
      vm.recordBeat(`**${node.title}** — In their own words: "${playerText}"`)
      const edges = vm.getSnapshot().board?.edges ?? []
      if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'improv')) {
        vm.advanceFromStage(node, 'improv')
        return
      }
      if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'next')) {
        vm.advanceFromStage(node, 'next')
        return
      }
      if (!isStandalone) {
        vm.completeForHandoff()
        useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
        sendParleyToChat({
          npcSheet: null,
          npcName: speaker || 'Stage Direction',
          worldId: world,
          saveId: save?.id ?? null,
          playerSheet,
          said: playerText,
          effectLines: lineText.trim() ? [`Scene (${speaker || node.title}): ${lineText.trim()}`] : undefined,
          flags: mergedFlags
        })
        return
      }
      vm.completeAndExit()
    },
    [lineText, speaker, vm, node, isStandalone, world, save?.id, playerSheet, mergedFlags]
  )

  useEffect(() => {
    const cancels: (() => void)[] = []
    if (activeLine?.audio) cancels.push(applyStageAudio(activeLine.audio))
    if (activeLine?.sfx?.length) {
      for (const cue of activeLine.sfx) {
        cancels.push(playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs }))
      }
    }
    return () => {
      for (const cancel of cancels) cancel()
    }
  }, [node.id, activeLine?.id, idx, activeLine?.audio, activeLine?.sfx])

  const advance = useCallback(() => {
    if (hideUi) {
      setHideUi(false)
      return
    }
    if (historyOpen) return
    if (!typed.done) {
      typed.finish()
      return
    }
    if (lineText.trim()) vm.recordBeat(speaker ? `**${speaker}:** "${lineText}"` : lineText)
    if (hasMore) setSubStepIdx(idx + 1)
    else vm.advanceFromStage(node, 'next')
  }, [hideUi, historyOpen, typed, lineText, speaker, vm, hasMore, idx, node])

  const stepBack = useCallback(() => {
    if (idx > 0) {
      setAutoMode(false)
      setSubStepIdx(idx - 1)
    }
  }, [idx])

  // Dynamic reading-time pacing for Auto mode, or cue-beat hold timing (-1 = wait for click, 0 = instant, >0 = timed), or explicit node autoAdvanceMs
  const cueHold = activeLine?.cueHoldMs ?? 900
  const effectiveAutoMs =
    !hideUi && !historyOpen && typed.done && !showCustomResponse
      ? isCueOnly
        ? cueHold < 0
          ? 0
          : cueHold === 0
            ? 60
            : Math.max(150, cueHold)
        : typed.interrupted
          ? 150
          : autoMode
            ? Math.max(1800, 900 + lineText.length * 38)
            : pacing.autoAdvanceMs
      : 0
  useAutoAdvance(effectiveAutoMs, advance, !hideUi && !historyOpen && typed.done && !showCustomResponse, idx)

  // Real VN keyboard ergonomics: Space/Enter advance, ArrowLeft/Backspace back, H hide UI, L history log
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (e.code === 'Space' || e.key === 'Enter') {
        if (historyOpen) return
        e.preventDefault()
        advance()
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        if (historyOpen) {
          e.preventDefault()
          setHistoryOpen(false)
          return
        }
        e.preventDefault()
        stepBack()
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault()
        setHistoryOpen(false)
        setHideUi((v) => !v)
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault()
        setHideUi(false)
        setHistoryOpen((v) => !v)
      } else if (e.key === 'Escape' && (historyOpen || hideUi)) {
        e.preventDefault()
        setHistoryOpen(false)
        setHideUi(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [advance, stepBack, historyOpen, hideUi])

  const historyLines = useMemo(() => {
    return lines.slice(0, idx + 1).map((l, li) => {
      const raw = l.speakerSheet?.trim() || ''
      const name = interpolateStoryVars(
        l.speakerName ||
          (isDynamicActorRef(raw) ? resolveDynamicActorFallbackName(raw, mergedFlags) : '') ||
          (raw ? showName(raw) : ''),
        mergedFlags
      ).trim()
      return { idx: li, speaker: name, text: interpolateStoryVars(l.text, mergedFlags) }
    })
  }, [lines, idx, mergedFlags])

  const sceneActorsLayer = (
    <>
      {stageSlots.occupied.map((actor) => (
        <StageSlotStandee
          key={`${actor.slot}:${actor.actorKey}`}
          actor={actor}
          nodeId={node.id}
          saveParty={save?.party}
          playerSheet={playerSheet}
          mergedFlags={mergedFlags}
          presence={STAGE_ENTER_STYLE}
        />
      ))}
      {leavingActors.map((actor) => (
        <StageSlotStandee
          key={`leaving:${actor.slot}:${actor.actorKey}`}
          actor={{ ...actor, speaking: false }}
          nodeId={node.id}
          saveParty={save?.party}
          playerSheet={playerSheet}
          mergedFlags={mergedFlags}
          presence={STAGE_EXIT_STYLE}
        />
      ))}
    </>
  )

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      ambientImage={ambientPortrait}
      backdropImage={activeLine?.image ?? null}
      camera={stageState.camera}
      effects={stageState.effects}
      replaceEffects
      props={stageState.props}
      replaceProps
      flags={mergedFlags}
      onInteractProp={handlePropInteract}
      sceneLayer={sceneActorsLayer}
      triggerKey={`${node.id}:${activeLine?.id ?? idx}`}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-8 pt-10 px-6 select-none"
    >
      {/* Wheel-up opens VN Backlog (standard VN convention) */}
      <div
        className="pointer-events-none absolute inset-0"
        onWheel={(e) => {
          if (e.deltaY < -20 && !historyOpen && idx > 0) {
            setHistoryOpen(true)
          }
        }}
      />

      {/* Subtle continue prompt when a Cue is set to Click / Hold (no timer) */}
      {!hideUi && isCueOnly && cueHold < 0 && (
        <div className="shell-slate pointer-events-none absolute bottom-5 right-6 z-20 inline-flex items-center gap-1.5 px-3 py-1 font-ui text-[11px] font-semibold text-dim">
          <span>Continue</span>
          <ChevronRight className="h-3.5 w-3.5 text-accent" />
        </div>
      )}

      {/* Subtle restore pill when UI is hidden */}
      {hideUi && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setHideUi(false)
          }}
          className="shell-slate absolute bottom-4 right-5 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5 text-accent" />
          Show UI (H)
        </button>
      )}

      {/* Pure VFX/SFX Cue Beat Banner (no dialogue box!) */}
      {!hideUi && isCueOnly && lineText.trim() && (
        <div className="shell-slate relative z-10 mb-6 border-y border-accent/60 px-6 py-2.5 text-center shadow-2xl">
          <span className="font-display text-[15px] font-bold tracking-wide text-accent">{lineText}</span>
        </div>
      )}

      {/* VN Dialogue Plaque with Detached Top-Left Nameplate Tab + Configurable Placement + Ergonomic Control Strip */}
      {!hideUi && !isCueOnly && !textPos.hidden && (
        <div
          onWheel={(e) => {
            if (e.deltaY < -20 && idx > 0) {
              e.stopPropagation()
              setHistoryOpen(true)
            }
          }}
          style={{ ...textPos.style, ...boxStyle.container }}
          className={cn(textPos.className, 'flex flex-col')}
        >
          {/* Detached VN Nameplate Tab (or plain name / hidden, per dialogue box style) */}
          {speaker && boxStyle.namePlateMode !== 'hidden' && (
            <div className="flex items-end pl-1">
              <div
                style={boxStyle.namePlateMode === 'tab' ? boxStyle.namePlate : undefined}
                className={cn(
                  'inline-flex items-center gap-2',
                  boxStyle.namePlateMode === 'tab'
                    ? 'shell-slate border-b-0 border-t-2 border-t-accent px-5 py-1.5 shadow-lg'
                    : 'px-1 pb-1'
                )}
              >
                <span
                  style={boxStyle.name}
                  className={cn(
                    'font-display font-bold tracking-wide',
                    boxStyle.nameFontCls,
                    isDramatic ? 'text-[19px]' : isSubtle ? 'text-[14px]' : 'text-[17px]',
                    nameToneCls
                  )}
                >
                  {speaker}
                </span>
              </div>
            </div>
          )}

          {/* Main Spoken Prose Box */}
          <div
            style={boxStyle.plaque}
            className={cn(
              'flex flex-col gap-3',
              resolveTextPlaqueClass(stageState.textLayout?.style, Boolean(speaker))
            )}
          >
            <div
              key={typed.animKey}
              style={{ ...boxStyle.body, ...typed.animStyle }}
              className={cn(isSubtle ? 'min-h-[42px]' : 'min-h-[68px]', textAlignCls)}
            >
              <Markdown
                text={typed.shown}
                className={cn(
                  textFontCls,
                  boxStyle.bodySized
                    ? '[font-size:inherit] [line-height:inherit]'
                    : isDramatic
                      ? 'text-[19px] font-semibold leading-snug'
                      : isSubtle
                        ? 'text-[14.5px] leading-relaxed'
                        : 'text-[16.5px] leading-relaxed',
                  bodyToneCls,
                  !speaker && boxStyle.body.fontStyle === undefined && 'italic',
                  typed.soft && 'opacity-75 tracking-wide'
                )}
              />
            </div>

            {/* Freeform Player / DM Improv Response (when enabled on this VN scene node) */}
            {showCustomResponse && typed.done && (
              <div onClick={(e) => e.stopPropagation()} className="pt-1">
                <OwnWordsRow
                  label="Write your own response…"
                  placeholder={
                    interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) ||
                    'Say or do anything — sent to the agent / DM…'
                  }
                  onSend={handleCustomResponse}
                />
              </div>
            )}

            {/* Bottom VN Control Strip: Back · Log · Auto · Hide · Progress · Continue */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/30 pt-2">
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={stepBack}
                    title="Previous line (← / Backspace)"
                    className="px-2 py-0.5 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
                  >
                    ← Back
                  </button>
                )}
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(true)}
                    title="Dialogue History / Backlog (L or Scroll Up)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
                  >
                    <History className="h-3 w-3" />
                    Log
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAutoMode((v) => !v)}
                  title="Toggle auto-advance paced to reading speed"
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-0.5 font-ui text-[11px] font-semibold cursor-pointer',
                    autoMode ? 'text-accent' : 'text-dim hover:text-ink'
                  )}
                >
                  {autoMode ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  Auto
                </button>
                <button
                  type="button"
                  onClick={() => setHideUi(true)}
                  title="Hide dialogue box to view full art (H)"
                  className="inline-flex items-center gap-1 px-2 py-0.5 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
                >
                  <EyeOff className="h-3 w-3" />
                  Hide
                </button>
                <button
                  type="button"
                  onClick={vm.handleExit}
                  className="px-2 py-0.5 font-ui text-[11px] font-semibold text-dim hover:text-alert cursor-pointer"
                >
                  Exit
                </button>
              </div>

              <div className="flex items-center gap-3">
                {lines.length > 1 && (
                  <span className="font-data text-[10.5px] font-semibold text-faint">
                    {idx + 1} / {lines.length}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-display text-[12px] font-bold text-accent">
                  <span>{!typed.done ? 'Skip' : hasMore ? 'Next' : 'Continue'}</span>
                  <ChevronRight className={cn('h-3.5 w-3.5', typed.done && 'animate-pulse')} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VN Backlog / History Overlay (Click any line to jump back!) */}
      {historyOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-30 flex items-center justify-center bg-bg/85 p-6 backdrop-blur-sm"
        >
          <div className="shell-slate flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden border border-accent/45 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line/40 px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-label text-[10.5px] font-bold caps-8 text-accent">
                <History className="h-3.5 w-3.5" />
                Dialogue Log ({historyLines.length})
              </span>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="flex h-6 w-6 items-center justify-center text-dim hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 flex-col divide-y divide-line/25 overflow-y-auto p-3">
              {historyLines.map((h) => (
                <button
                  key={h.idx}
                  type="button"
                  onClick={() => {
                    setSubStepIdx(h.idx)
                    setHistoryOpen(false)
                  }}
                  className={cn(
                    'flex flex-col gap-0.5 px-3 py-2 text-left transition-colors hover:tone-panel-80 cursor-pointer',
                    h.idx === idx && 'border-l-2 border-l-accent tone-panel-70'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[12px] font-bold text-accent">
                      {h.speaker || 'Narrator'}
                    </span>
                    <span className="font-data text-[9.5px] text-faint">#{h.idx + 1}</span>
                  </div>
                  <p className="font-serif text-[13.5px] leading-relaxed text-ink/90">{h.text || '…'}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </StageShell>
  )
}
registerStoryNode({ kind: 'scene_line', Stage: SceneLineStage })
