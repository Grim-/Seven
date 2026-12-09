import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  nextWordCount,
  planReveal,
  revealEndsSentence,
  revealSlice,
  stageRevealMode,
  type StageTextReveal
} from '@shared/game/storyboards'
import { clearAdvanceTell, publishAdvanceTell } from './advanceTell'

const MIN_TIMER_TELL_MS = 250

/**
 * Runs `go` once the node's own hold has elapsed; 0 or unset waits for the player instead.
 * While `ready`, it tells the stage which one it is waiting on (click mark or hold progress).
 */
export function useAutoAdvance(ms: number | undefined, go: () => void, ready = true, stepKey?: string | number): void {
  const latest = useRef(go)
  latest.current = go
  const delay = Math.max(0, ms ?? 0)
  useEffect(() => {
    if (!ready) return
    const token = publishAdvanceTell(
      !delay ? { kind: 'click' } : delay >= MIN_TIMER_TELL_MS ? { kind: 'timer', ms: delay } : null
    )
    return () => clearAdvanceTell(token)
  }, [delay, ready, stepKey])
  useEffect(() => {
    if (!delay) return
    const timer = window.setTimeout(() => latest.current(), delay)
    return () => window.clearTimeout(timer)
  }, [delay, stepKey])
}

export interface TextReveal {
  /** Markdown to render now (emphasis is always closed, links and `{{vars}}` never split). */
  shown: string
  done: boolean
  /** Still holding the line's dramatic pause; nothing is shown yet. */
  pausing: boolean
  /** The line is cut off before its end (the next line cuts in). */
  interrupted: boolean
  /** Show the whole line now (a click mid-reveal finishes instead of advancing). */
  finish: () => void
  /** Restart the animation of whole-line reveals (fade, slam) by keying the text element with this. */
  animKey: string
  animStyle?: CSSProperties
  /** Whisper: render the text softer. */
  soft: boolean
}

interface RevealRun {
  key: string
  count: number
  started: boolean
  settled: boolean
}

/**
 * Visual Novel text reveal for one line. Every value is tied to `runKey` (line id + anything that should replay it),
 * so a new line never flashes the previous line's text or count, and changing lines mid-reveal always restarts cleanly.
 */
export function useTextReveal(
  text: string,
  reveal: StageTextReveal,
  opts: { runKey: string; enabled?: boolean; pauseBeforeMs?: number; interruptAtPct?: number | null }
): TextReveal {
  const enabled = opts.enabled !== false
  const def = stageRevealMode(reveal.mode)
  const plan = useMemo(() => planReveal(text), [text])
  const total = plan.units.length
  const limit = enabled && opts.interruptAtPct ? Math.max(1, Math.ceil((total * opts.interruptAtPct) / 100)) : total
  const stepped = enabled && (def.unit === 'char' || def.unit === 'word')
  const speed = reveal.speedMs ?? def.defaultSpeedMs
  const pause = enabled ? Math.max(0, opts.pauseBeforeMs ?? 0) : 0
  const fresh = (): RevealRun => ({ key: opts.runKey, count: stepped ? 0 : limit, started: pause === 0, settled: false })

  const [state, setState] = useState<RevealRun>(fresh)
  const run = state.key === opts.runKey ? state : fresh()

  useEffect(() => {
    if (run.started) return
    const timer = window.setTimeout(() => setState({ ...run, started: true }), pause)
    return () => window.clearTimeout(timer)
  }, [run.key, run.started, pause])

  useEffect(() => {
    if (!run.started || !stepped || run.count >= limit) return
    const extra = run.count > 0 && revealEndsSentence(plan, run.count) ? (reveal.punctuationPauseMs ?? 0) : 0
    const timer = window.setTimeout(() => {
      const next = def.unit === 'word' ? nextWordCount(plan, run.count) : run.count + 1
      setState({ ...run, count: Math.min(limit, next) })
    }, Math.max(4, speed) + extra)
    return () => window.clearTimeout(timer)
  }, [run.key, run.started, run.count, stepped, limit, speed, plan, def.unit, reveal.punctuationPauseMs])

  useEffect(() => {
    if (!enabled || !run.started || def.unit !== 'whole' || run.settled) return
    const timer = window.setTimeout(() => setState({ ...run, settled: true }), Math.max(60, speed))
    return () => window.clearTimeout(timer)
  }, [enabled, run.key, run.started, run.settled, def.unit, speed])

  const done = !enabled || (run.started && (stepped ? run.count >= limit : def.unit !== 'whole' || run.settled))
  const interrupted = limit < total
  const body = !run.started ? '' : revealSlice(plan, stepped ? run.count : limit)
  const animStyle: CSSProperties | undefined =
    !enabled || !run.started
      ? undefined
      : def.id === 'fade'
        ? { animation: `reveal-fade ${Math.max(60, speed)}ms ease-out both` }
        : def.id === 'slam'
          ? { animation: 'reveal-slam 260ms cubic-bezier(0.2, 1.4, 0.4, 1) both' }
          : undefined

  return {
    shown: interrupted && done ? `${body}—` : body,
    done,
    pausing: enabled && !run.started,
    interrupted,
    finish: () => setState({ key: opts.runKey, count: limit, started: true, settled: true }),
    animKey: `${opts.runKey}:${run.started ? 1 : 0}`,
    animStyle,
    soft: enabled && def.id === 'whisper'
  }
}
