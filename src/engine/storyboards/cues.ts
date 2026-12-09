import type { EffectOutcome, EffectResult } from '@shared/effects'
import type { RunCue, StoryboardRunState } from '@shared/game/storyboards/run'

/** What a caller with no screen can take from a cue: words to log, and anything the game should still show. */
export interface CueReader {
  lines?: (data: Record<string, unknown>) => string[]
  results?: (data: Record<string, unknown>) => EffectResult[]
  view?: (data: Record<string, unknown>) => EffectOutcome['view']
}

const readers = new Map<string, CueReader>()

export function registerCueReader(kind: string, reader: CueReader): void {
  readers.set(kind, reader)
}

interface ToastCue {
  title?: string
  text?: string
}

interface OutcomeCue {
  outcome?: EffectOutcome
}

interface ViewCue {
  events?: EffectOutcome['view']
}

registerCueReader('toast', {
  lines: (data) => {
    const cue = data as ToastCue
    const text = cue.text?.trim()
    return text ? [cue.title ? `**${cue.title}:** ${text}` : text] : []
  }
})

registerCueReader('outcome', {
  lines: (data) => (data as OutcomeCue).outcome?.lines ?? [],
  results: (data) => (data as OutcomeCue).outcome?.results ?? [],
  view: (data) => (data as OutcomeCue).outcome?.view ?? []
})

registerCueReader('view', {
  view: (data) => (data as ViewCue).events ?? []
})

function read<T>(cues: RunCue[], pick: (reader: CueReader) => ((data: Record<string, unknown>) => T[]) | undefined): T[] {
  const out: T[] = []
  for (const cue of cues) {
    const take = pick(readers.get(cue.kind) ?? {})
    if (take) out.push(...take(cue.data))
  }
  return out
}

/** What a run did, in words, for a caller that has no screen to show it on. */
export function runLines(run: StoryboardRunState): string[] {
  return [...run.chronicle, ...read(run.cues, (r) => r.lines)].filter((line) => line.trim())
}

/** A run's game effects as the outcome shape the effects system and cards expect back. */
export function runEffectOutcome(run: StoryboardRunState): EffectOutcome {
  return {
    results: read(run.cues, (r) => r.results),
    lines: read(run.cues, (r) => r.lines),
    view: read(run.cues, (r) => r.view)
  }
}
