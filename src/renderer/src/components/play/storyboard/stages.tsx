import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { CheckCircle2, Dices, Layers, Sparkles, UserPlus, XCircle } from 'lucide-react'
import {
  interpolateStoryVars,
  resolveNarrationBeats,
  resolveSceneLines,
  type StoryNode,
  type StoryScrollChoice
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { EntryPicker } from '../../library/EntryPicker'
import { Markdown } from '../../chat/Markdown'
import { MoodGlow } from '../../shell/MoodGlow'
import { useDialogue } from '../dialogue/dialogueStore'
import { bringHere } from '../bringHere'
import { STAGE_DIRECTION_SPEAKER } from '../hud/AgentNarrationStream'
import { zoneMoodLight } from '../hud/RegionBanner'
import { CharacterStandee, StageBackdrop, type StageDayPhase } from '../stageVisuals'
import { StoryScrollView } from '../StoryScrollView'
import type { StoryboardEngine } from './StoryboardEngine'
import type { MoodScopeState, SkillCheckResult } from './types'
import type { Catalog, EntityRecord } from '@shared/game/core'

export interface StageProps {
  node: StoryNode
  engine: StoryboardEngine
  world: string
  isStandalone: boolean
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase: StageDayPhase
  mergedFlags: Record<string, string | number | boolean>
  activeMoodScope: MoodScopeState | null
}
const STANDEE_POSITIONS = new Map<string, { box: string; align: 'left' | 'right' | 'center' }>([
  ['left', { box: 'inset-y-0 left-0 w-[52%] max-w-[760px]', align: 'left' }],
  ['right', { box: 'inset-y-0 right-0 w-[52%] max-w-[760px]', align: 'right' }],
  ['center', { box: 'inset-y-0 left-1/2 -translate-x-1/2 w-[62%] max-w-[900px]', align: 'center' }],
  ['full', { box: 'inset-0 w-full h-full', align: 'center' }]
])
function StageShell({
  node,
  dayPhase,
  activeMoodScope,
  ambientImage = null,
  darken = 'deep',
  className,
  onClick,
  children
}: {
  node: StoryNode
  dayPhase: StageDayPhase
  activeMoodScope: MoodScopeState | null
  ambientImage?: string | null
  darken?: 'medium' | 'deep'
  className: string
  onClick?: () => void
  children: ReactNode
}) {
  const scopedMood = zoneMoodLight(
    node.data.moodPreset ?? activeMoodScope?.preset,
    node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35
  )
  return (
    <div onClick={onClick} className={className}>
      <StageBackdrop backdropImage={node.data.image ?? null} ambientImage={ambientImage} dayPhase={dayPhase} darken={darken} />
      {scopedMood && (
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          <MoodGlow light={scopedMood} />
        </div>
      )}
      {children}
    </div>
  )
}

// ── 1. CURTAIN ──
function CurtainStage({ node, engine: vm, mergedFlags }: StageProps) {
  const [ready, setReady] = useState(false)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    const ms = Math.max(350, node.data.durationMs ?? 900)
    const timer = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(timer)
  }, [node.data.durationMs])

  return (
    <div
      onClick={() => {
        if (caption) vm.recordBeat(caption)
        vm.advanceFromStage(node, 'next')
      }}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center bg-canvas px-8 text-center transition-opacity duration-700 select-none"
    >
      <div className="flex max-w-xl flex-col items-center gap-4">
        {caption && <p className="font-serif text-[20px] italic leading-relaxed text-ink/90">{caption}</p>}
        <span
          className="font-ui text-[11px] font-semibold tracking-widest text-dim transition-opacity duration-500"
          style={{ opacity: ready ? 0.9 : 0.25 }}
        >
          Click to continue
        </span>
      </div>
    </div>
  )
}

// ── 2. DELAY ──
function DelayStage({ node, engine: vm, mergedFlags, activeMoodScope }: StageProps) {
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)
  const scopedMood = zoneMoodLight(
    node.data.moodPreset ?? activeMoodScope?.preset,
    node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35
  )

  useEffect(() => {
    const ms = Math.max(150, node.data.durationMs ?? 900)
    const timer = setTimeout(() => vm.advanceFromStage(node, 'next'), ms)
    return () => clearTimeout(timer)
  }, [node, vm])

  return (
    <div
      onClick={() => vm.advanceFromStage(node, 'next')}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center bg-bg/92 px-8 text-center select-none"
    >
      {scopedMood && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <MoodGlow light={scopedMood} />
        </div>
      )}
      <div className="relative z-10 flex max-w-lg flex-col items-center gap-3">
        {caption && <p className="font-serif text-[18px] italic text-ink/85">{caption}</p>}
        <span className="font-label text-[10px] font-semibold caps-8 text-dim/70">Hold… (click to continue)</span>
      </div>
    </div>
  )
}

// ── 3. TITLE CARD ──
function TitleCardStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const title = interpolateStoryVars(node.title, mergedFlags)
  const subtitle = interpolateStoryVars(node.data.subtitle ?? '', mergedFlags)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      darken="deep"
      onClick={() => {
        vm.recordBeat(`## ${title}${subtitle ? ` — ${subtitle}` : ''}`)
        vm.advanceFromStage(node, 'next')
      }}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg px-8 text-center select-none"
    >
      <div className="relative z-10 flex max-w-2xl flex-col items-center gap-4">
        {subtitle && <span className="font-label text-[11px] font-bold caps-12 text-accent">{subtitle}</span>}
        <h1 className="font-display text-[36px] font-bold tracking-wide text-ink drop-shadow-sm">{title}</h1>
        <div className="h-[1px] w-32 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
        <span className="pt-4 font-ui text-[11px] font-semibold tracking-widest text-dim/85">Click to continue</span>
      </div>
    </StageShell>
  )
}

// ── 4. NARRATION ──
function NarrationStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [subStepIdx, setSubStepIdx] = useState(0)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const beats = resolveNarrationBeats(node.data)
  const idx = Math.min(subStepIdx, Math.max(0, beats.length - 1))
  const text = interpolateStoryVars(beats[idx] ?? '', mergedFlags)
  const hasMore = idx < beats.length - 1

  const advance = () => {
    vm.recordBeat(`**${title}:** ${text}`)
    if (hasMore) setSubStepIdx(idx + 1)
    else vm.advanceFromStage(node, 'next')
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-16 pt-12 px-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-3 border-t-2 border-t-accent px-7 py-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-[20px] font-bold text-ink">{title}</h2>
            {beats.length > 1 && (
              <span className="font-data text-[10.5px] font-semibold text-dim">
                {idx + 1} / {beats.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              vm.handleExit()
            }}
            className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Exit
          </button>
        </div>
        <Markdown text={text} className="font-serif text-[15.5px] leading-relaxed text-ink/92" />
        <div className="flex items-center justify-between pt-1">
          {idx > 0 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setSubStepIdx(idx - 1)
              }}
              className="font-ui text-[11.5px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              ← Back
            </button>
          ) : (
            <span />
          )}
          <span className="font-display text-[12px] font-bold text-accent">{hasMore ? 'Next Beat →' : 'Continue →'}</span>
        </div>
      </div>
    </StageShell>
  )
}
import { findPage, useData, usePage } from '../../../store/data'
// ── 5. SCENE LINE ──
function SceneLineStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [subStepIdx, setSubStepIdx] = useState(0)
  const pages = useData((s) => s.pages)

  const lines = resolveSceneLines(node.data, node.title)
  const idx = Math.min(subStepIdx, Math.max(0, lines.length - 1))
  const activeLine = lines[idx]

  const sheetRef = activeLine?.speakerSheet ? interpolateStoryVars(activeLine.speakerSheet, mergedFlags).trim() : ''
  const sheetMeta = sheetRef ? findPage(pages, sheetRef) : undefined
  const sheetPage = usePage(sheetMeta?.id ?? (sheetRef || null))

  // Replace `sheetPage?.portrait` below with whatever field holds the portrait asset ID on `Page`
  const sheetPortrait = (sheetPage as { portrait?: string; image?: string } | null)?.portrait
    ?? (sheetPage as { image?: string } | null)?.image
    ?? null

  const speaker = interpolateStoryVars(activeLine?.speakerName || sheetPage?.title || sheetMeta?.title || node.title, mergedFlags)
  const speakerImage = activeLine?.speakerImage || sheetPortrait
  const lineText = interpolateStoryVars(activeLine?.text ?? '', mergedFlags)
  const side = activeLine?.standeeSide ?? 'left'
  const standee = STANDEE_POSITIONS.get(side) ?? STANDEE_POSITIONS.get('left')!
  const hasMore = idx < lines.length - 1

  const advance = () => {
    if (lineText.trim()) vm.recordBeat(`**${speaker}:** "${lineText}"`)
    if (hasMore) setSubStepIdx(idx + 1)
    else vm.advanceFromStage(node, 'next')
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      ambientImage={speakerImage}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-10 pt-10 px-6 select-none"
    >
      <div className={cn('pointer-events-none absolute z-[2] transition-all duration-300', standee.box)}>
        <CharacterStandee image={speakerImage} name={speaker} align={standee.align} />
      </div>
      {/* ...dialogue plaque unchanged... */}
    </StageShell>
  )
}
// ── 6. SKILL CHECK ──
function SkillCheckStage({ node, engine: vm, world, playerSheet, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [rolling, setRolling] = useState(false)
  const [result, setResult] = useState<SkillCheckResult | null>(null)
  const checkId = node.data.checkId?.trim() || 'perception'
  const dc = Math.max(1, node.data.dc ?? 12)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const caption = interpolateStoryVars(node.data.text ?? '', mergedFlags)

  const doRoll = async () => {
    if (rolling) return
    setRolling(true)
    try {
      const res = await engine('storyboards.rollCheck', { world, actorSheet: playerSheet || '', checkId, dc })
      setResult(res)
      vm.recordBeat(`**${title}** (${res.label} DC ${res.dc}): rolled ${res.total} (${res.roll} + ${res.bonus}) — ${res.passed ? 'Passed' : 'Failed'}`)
    } catch (err) {
      failed('Could not roll check')(err)
    } finally {
      setRolling(false)
    }
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-lg flex-col items-center gap-4 border-t-2 border-t-accent p-7 text-center shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center border border-accent/40 tone-accent-12 text-accent">
          <Dices className="h-6 w-6" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">
            {checkId} · DC {dc}
          </span>
          <h2 className="font-display text-[22px] font-bold text-ink">{title}</h2>
          {caption && <p className="font-serif text-[14px] text-dim">{caption}</p>}
        </div>

        {!result ? (
          <button
            type="button"
            disabled={rolling}
            onClick={() => void doRoll()}
            className="shell-slate mt-2 flex h-10 items-center gap-2 border-l-2 border-l-accent px-6 font-display text-[13px] font-bold text-ink hover:text-accent cursor-pointer disabled:opacity-50"
          >
            <Dices className="h-4 w-4 text-accent" />
            {rolling ? 'Rolling…' : `Roll ${checkId} (DC ${dc})`}
          </button>
        ) : (
          <div className="flex w-full flex-col items-center gap-4 pt-1">
            <div
              className={cn(
                'flex w-full items-center justify-center gap-2.5 border px-4 py-3',
                result.passed ? 'border-ok/50 bg-ok/12 text-ok' : 'border-alert/50 bg-alert/12 text-alert'
              )}
            >
              {result.passed ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              <div className="flex flex-col text-left">
                <span className="font-display text-[15px] font-bold">
                  {result.roll === 20 && node.data.critBranches
                    ? 'Critical Success!'
                    : result.roll === 1 && node.data.critBranches
                      ? 'Critical Failure!'
                      : result.passed
                        ? 'Check Passed'
                        : 'Check Failed'}
                </span>
                <span className="font-mono text-[11px] opacity-85">
                  Rolled {result.roll} {result.bonus >= 0 ? `+ ${result.bonus}` : `- ${Math.abs(result.bonus)}`} = {result.total} vs DC {result.dc}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const port =
                  node.data.critBranches && result.roll === 20
                    ? 'crit_pass'
                    : node.data.critBranches && result.roll === 1
                      ? 'crit_fail'
                      : result.passed
                        ? 'pass'
                        : 'fail'
                const status = port === 'crit_pass' || port === 'pass' ? 'pass' : 'fail'
                vm.advanceFromStage(node, port, status)
              }}
              className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
            >
              Continue →
            </button>
          </div>
        )}
      </div>
    </StageShell>
  )
}

// ── 7. PLAYER INPUT ──
function PlayerInputStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const min = node.data.min ?? 1
  const max = node.data.max ?? 10
  const [inputText, setInputText] = useState('')
  const [sliderVal, setSliderVal] = useState(() => Math.round((min + max) / 2))

  const title = interpolateStoryVars(node.title, mergedFlags)
  const prompt = interpolateStoryVars(node.data.text ?? '', mergedFlags)
  const inputMode = node.data.inputMode ?? 'choices'
  const varName = node.data.varName?.trim() || 'player_choice'

  const commit = (val: string | number) => {
    vm.setFlagValue(varName, val)
    vm.recordBeat(`**${title}:** ${String(val)}`)
    vm.advanceFromStage(node, 'next')
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-xl flex-col gap-4 border-t-2 border-t-accent p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-[22px] font-bold text-ink">{title}</h2>
            {prompt && <p className="font-serif text-[14.5px] leading-relaxed text-dim">{prompt}</p>}
          </div>
          <button type="button" onClick={vm.handleExit} className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer">
            Exit
          </button>
        </div>

        {inputMode === 'choices' && (
          <div className="flex flex-col gap-2">
            {(node.data.choiceOptions ?? []).map((opt, idx) => {
              const label = interpolateStoryVars(opt, mergedFlags)
              return (
                <button
                  key={`${idx}-${label}`}
                  type="button"
                  onClick={() => commit(label)}
                  className="shell-slate flex items-center justify-between border-l-2 border-l-accent/60 px-4 py-3 text-left font-serif text-[14.5px] text-ink transition-colors hover:border-l-accent hover:text-accent cursor-pointer"
                >
                  <span>{label}</span>
                  <span className="font-mono text-[11px] text-dim">{idx + 1}</span>
                </button>
              )
            })}
          </div>
        )}

        {inputMode === 'text' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (inputText.trim()) commit(inputText.trim())
            }}
          >
            <input
              autoFocus
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) || 'Type your answer…'}
              className="h-10 border border-line/60 tone-well-80 px-3 font-serif text-[14.5px] text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer disabled:opacity-45"
              >
                Confirm →
              </button>
            </div>
          </form>
        )}

        {inputMode === 'slider' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between font-mono text-[13px] text-accent">
              <span>{min}</span>
              <span className="font-display text-[22px] font-bold text-ink">{sliderVal}</span>
              <span>{max}</span>
            </div>
            <input
              type="range"
              min={min}
              max={max}
              value={sliderVal}
              onChange={(e) => setSliderVal(Number(e.target.value))}
              className="w-full accent-accent cursor-pointer"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => commit(sliderVal)}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-5 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                Confirm ({sliderVal}) →
              </button>
            </div>
          </div>
        )}
      </div>
    </StageShell>
  )
}

// ── 8. CARD DRAW ──
function CardDrawStage({ node, engine: vm, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [drawnCards, setDrawnCards] = useState<string[]>([])
  const [drawing, setDrawing] = useState(false)
  const title = interpolateStoryVars(node.title, mergedFlags)
  const caption = interpolateStoryVars(node.data.caption ?? '', mergedFlags)

  useEffect(() => {
    const sourceId = node.data.sourceId?.trim()
    const deckKind = node.data.deckKind ?? 'repo'
    const drawCount = Math.max(1, Math.min(5, node.data.drawCount ?? 1))
    if (!sourceId) {
      setDrawnCards(['No Repo or Deck ID configured on this node.'])
      return
    }
    let alive = true
    setDrawing(true)
    const entryRef = sourceId.includes('/') ? sourceId : `${deckKind}/${sourceId}`
    void engine('library.draw', { entry: entryRef, count: drawCount })
      .then((draws) => {
        if (!alive) return
        const picked = draws?.length ? draws : [`(${sourceId})`]
        setDrawnCards(picked)
        setDrawing(false)
        if (node.data.varName?.trim()) vm.setFlagValue(node.data.varName.trim(), picked.join(', '))
        vm.recordBeat(`**${node.title}** — Drew: ${picked.join(' · ')}`)
      })
      .catch(() => {
        if (!alive) return
        setDrawnCards([`Could not draw from ${entryRef}`])
        setDrawing(false)
      })
    return () => {
      alive = false
    }
  }, [node, vm])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      onClick={() => {
        if (!drawing) vm.advanceFromStage(node, 'next')
      }}
      className="relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col items-center gap-4 border-t-2 border-t-accent p-7 text-center shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center border border-accent/40 tone-accent-12 text-accent">
          <Layers className="h-6 w-6" />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">{title}</span>
          {caption && <span className="font-serif text-[13px] italic text-dim">{caption}</span>}
        </div>
        {drawing ? (
          <div className="w-full border border-line/50 tone-well-70 px-5 py-6">
            <p className="font-display text-[19px] font-bold leading-snug text-ink">Drawing…</p>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-stretch justify-center gap-3">
            {(drawnCards.length ? drawnCards : ['—']).map((card, ci) => (
              <div
                key={`${ci}-${card}`}
                className="flex min-w-[160px] flex-1 flex-col items-center justify-center border border-line/55 tone-well-70 px-4 py-5"
              >
                {drawnCards.length > 1 && <span className="mb-1 font-data text-[10px] font-bold text-accent-soft">#{ci + 1}</span>}
                <p className="font-display text-[17px] font-bold leading-snug text-ink">{card}</p>
              </div>
            ))}
          </div>
        )}
        {!drawing && <span className="font-display text-[12px] font-bold text-accent">Click to continue →</span>}
      </div>
    </StageShell>
  )
}

// ── 9. STORY SCROLL ──
function StoryScrollStage({ node, engine: vm, world, isStandalone, playerSheet, playerGame, catalog, dayPhase, mergedFlags }: StageProps) {
  const t = (text?: string) => interpolateStoryVars(text ?? '', mergedFlags)
  const interpolatedNode: StoryNode = {
    ...node,
    title: t(node.title),
    data: {
      ...node.data,
      subtitle: node.data.subtitle ? t(node.data.subtitle) : undefined,
      text: node.data.text ? t(node.data.text) : undefined,
      choices: node.data.choices?.map((c) => ({
        ...c,
        label: t(c.label),
        outcomeText: c.outcomeText ? t(c.outcomeText) : undefined
      }))
    }
  }

  return (
    <StoryScrollView
      world={world}
      node={interpolatedNode}
      flags={mergedFlags}
      playerSheet={playerSheet}
      playerGame={playerGame}
      catalog={catalog}
      dayPhase={dayPhase}
      onPickPort={async (portId, choice?: StoryScrollChoice, roll?) => {
        const passed = roll ? roll.passed : true
        if (choice) {
          const rollText = roll
            ? ` (${roll.label} check: rolled ${roll.total} vs DC ${roll.dc} — ${roll.passed ? 'Passed' : 'Failed'})`
            : ''
          const outcomeText = choice.outcomeText && passed ? ` → ${choice.outcomeText}` : ''
          vm.recordBeat(`**${interpolatedNode.title}** — Chose "${choice.label}"${rollText}${outcomeText}`)
        }
        if (passed && choice?.mutations?.length) {
          if (isStandalone) {
            for (const m of choice.mutations) {
              if (m.kind === 'set_flag') vm.setFlagValue(m.flag, m.value ?? true)
              else if (m.kind === 'clear_flag') vm.setFlagValue(m.flag, null)
            }
          } else {
            await engine('worlds.applyMutations', { world, mutations: choice.mutations, actorSheet: playerSheet }).catch(
              failed('Could not apply choice outcome')
            )
          }
        }
        vm.advanceFromStage(node, portId, passed ? 'pass' : 'fail')
      }}
      onImprovise={
        isStandalone
          ? undefined
          : () => {
              vm.completeAndExit()
              useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
            }
      }
      onUpdateImage={(assetId) => vm.patchNodeImage(node.id, assetId)}
      onClose={vm.handleExit}
    />
  )
}

// ── 10. CHARACTER SETUP ──
function CharacterSetupStage({ node, engine: vm, world, isStandalone, mergedFlags, dayPhase, activeMoodScope }: StageProps) {
  const [synthPrompt, setSynthPrompt] = useState('')
  const [pickingPreset, setPickingPreset] = useState(false)
  const title = interpolateStoryVars(node.title, mergedFlags)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-5 border-t-2 border-t-accent p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">Opening · Persona &amp; Origin</span>
            <h1 className="font-display text-[24px] font-bold text-ink">{title}</h1>
            <p className="font-serif text-[14px] text-dim">
              {isStandalone
                ? 'Describe who you are, the role you want to step into, or any premise details to weave into the opening chat.'
                : 'Choose an existing character sheet to step into, or describe who you are so the DM can weave your origins into the opening.'}
            </p>
          </div>
          <button type="button" onClick={vm.handleExit} className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer">
            Cancel
          </button>
        </div>

        {node.data.allowAgentSynthesis !== false && (
          <div className="flex flex-col gap-2">
            <textarea
              rows={3}
              value={synthPrompt}
              onChange={(e) => setSynthPrompt(e.target.value)}
              placeholder={interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) || 'Describe your character, calling, and past…'}
              className="resize-none border border-line/60 tone-well-80 p-3 font-serif text-[14px] leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (synthPrompt.trim()) {
                    const clean = synthPrompt.trim()
                    vm.recordBeat(`**Player Persona / Origin:** ${clean}`)
                    vm.setFlagValue('opening_character_prompt', clean)
                  }
                  vm.advanceFromStage(node, 'next')
                }}
                className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-4 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                {synthPrompt.trim() ? 'Weave Persona & Continue →' : 'Continue →'}
              </button>

              {!isStandalone && node.data.allowPresets !== false && (
                <button
                  type="button"
                  onClick={() => setPickingPreset((v) => !v)}
                  className="shell-slate flex h-9 items-center gap-1.5 px-3.5 font-ui text-[12px] font-semibold text-dim hover:text-ink cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Choose Preset Sheet
                </button>
              )}
            </div>
          </div>
        )}

        {!isStandalone && pickingPreset && (
          <div className="max-h-64 overflow-y-auto border border-line/45 tone-well-60 p-2">
            <EntryPicker
              kind="sheet"
              title="Pick Character"
              inline
              onClose={() => setPickingPreset(false)}
              onPick={async (hit) => {
                try {
                  await engine('worlds.setPlayer', { id: world, sheet: hit.id })
                  await bringHere(world, hit.id)
                  toast.success('Character Chosen', `Playing as ${hit.title}`)
                  setPickingPreset(false)
                  vm.advanceFromStage(node, 'next')
                } catch (err) {
                  failed('Could not pick character')(err)
                }
              }}
            />
          </div>
        )}
      </div>
    </StageShell>
  )
}

export const STAGE_REGISTRY: Partial<Record<StoryNode['kind'], ComponentType<StageProps>>> = {
  curtain: CurtainStage,
  delay: DelayStage,
  title_card: TitleCardStage,
  narration: NarrationStage,
  scene_line: SceneLineStage,
  skill_check: SkillCheckStage,
  player_input: PlayerInputStage,
  card_draw: CardDrawStage,
  story_scroll: StoryScrollStage,
  character_setup: CharacterSetupStage
}
