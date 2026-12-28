import type { SceneBeat, ViewRef } from '@shared/types'
import { isHex } from '@shared/theme'

export const SCENE_MAX_BEATS = 60

export type ViewResolveResult = { view: ViewRef } | { error: string }

export interface SceneParseHooks {
  moods: readonly string[]
  actor: (name: string) => string
  resolveSound?: (ref: string) => string | null
  resolveView?: (ref: string) => ViewResolveResult
}

export interface ParsedScene {
  beats: SceneBeat[]
  notes: string[]
}

const SPEAKER_RE = /^([^:()[\]]{1,40}?)(?:\s*\(([^()]{1,24})\))?\s*:\s+(.+)$/
const DIRECTIVE_RE = /^\[([^\]]+)\]$/
const ACT_WRAP_RE = /^\*([^*]+)\*$/

function emptyBeat(kind: SceneBeat['do']): SceneBeat {
  return { do: kind, who: null, text: null, mood: null, view: null, sound: null, flash: null, shake: false, seconds: null }
}

function isSpeakerName(raw: string): boolean {
  const name = raw.trim()
  if (!name || /^\d+$/.test(name)) return false
  if (/[.!?]/.test(name)) return false
  const words = name.split(/\s+/)
  return words.length <= 4
}

function parseSeconds(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback
  const n = Number(raw.replace(/s$/i, ''))
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(15, Math.max(0.2, n))
}

function stripOuterAsterisks(line: string): string {
  const m = ACT_WRAP_RE.exec(line)
  return m ? m[1].trim() : line
}

/**
 * Parses a plain-text screenplay into `SceneBeat[]`.
 *
 * Lines supported:
 * - `Name (mood): Line` / `Name: Line` -> `say` (or `act` when line is `*wrapped in asterisks*`)
 * - `[enter Name]` / `[exit Name]` -> `enter` / `exit`
 * - `[wait 2s]`, `[shake]`, `[flash #ffffff]`, `[sound name]`, `[show @kind:id 3s]`
 * - Any other non-empty line -> `narrate`
 */
export function parseSceneScript(script: string, hooks: SceneParseHooks): ParsedScene {
  const moodSet = new Set(hooks.moods.map((m) => m.toLowerCase()))
  const beats: SceneBeat[] = []
  const notes: string[] = []
  const lines = script.split(/\r?\n/)
  let truncated = false

  const push = (beat: SceneBeat): boolean => {
    if (beats.length >= SCENE_MAX_BEATS) {
      truncated = true
      return false
    }
    beats.push(beat)
    return true
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue

    const dir = DIRECTIVE_RE.exec(line)
    if (dir) {
      const inner = dir[1].trim()
      const space = inner.search(/\s/)
      const cmd = (space < 0 ? inner : inner.slice(0, space)).toLowerCase()
      const arg = space < 0 ? '' : inner.slice(space + 1).trim()

      if ((cmd === 'enter' || cmd === 'exit') && arg) {
        for (const who of arg.split(',').map((x) => x.trim()).filter(Boolean)) {
          const beat = emptyBeat(cmd)
          beat.who = hooks.actor(who)
          if (!push(beat)) break
        }
        continue
      }

      if (cmd === 'wait') {
        const beat = emptyBeat('wait')
        beat.seconds = parseSeconds(arg, 2)
        push(beat)
        continue
      }

      if (cmd === 'shake') {
        const beat = emptyBeat('cue')
        beat.shake = true
        push(beat)
        continue
      }

      if (cmd === 'flash') {
        const color = arg || '#ffffff'
        if (isHex(color)) {
          const beat = emptyBeat('cue')
          beat.flash = color
          push(beat)
        } else {
          notes.push(`Skipped [flash ${arg}]: expected a hex colour like #ffffff.`)
        }
        continue
      }

      if (cmd === 'sound' && arg) {
        const id = hooks.resolveSound?.(arg) ?? null
        if (id) {
          const beat = emptyBeat('cue')
          beat.sound = id
          push(beat)
        } else {
          notes.push(`Skipped [sound ${arg}]: no audio file "${arg}" found.`)
        }
        continue
      }

      if (cmd === 'show' && arg) {
        const parts = arg.split(/\s+/)
        const maybeSec = parts.length > 1 && /^\d+(?:\.\d+)?s?$/i.test(parts[parts.length - 1]) ? parts.pop() : undefined
        const ref = parts.join(' ').trim()
        const resolved = ref && hooks.resolveView ? hooks.resolveView(ref) : { error: `could not resolve "${ref}"` }
        if ('view' in resolved) {
          const beat = emptyBeat('show')
          beat.view = resolved.view
          if (maybeSec) beat.seconds = parseSeconds(maybeSec, 3)
          push(beat)
        } else {
          notes.push(`Skipped [show ${arg}]: ${resolved.error}.`)
        }
        continue
      }

      // Unknown bracketed text degrades cleanly to narration instead of failing the scene.
      const fallback = emptyBeat('narrate')
      fallback.text = inner.slice(0, 1500)
      push(fallback)
      continue
    }

    const sp = SPEAKER_RE.exec(line)
    if (sp && isSpeakerName(sp[1])) {
      const who = hooks.actor(sp[1].trim())
      const rawMood = sp[2]?.trim().toLowerCase() ?? ''
      const mood = rawMood && moodSet.has(rawMood) ? rawMood : null
      const body = sp[3].trim()
      const act = ACT_WRAP_RE.exec(body)
      if (act) {
        const beat = emptyBeat('act')
        beat.who = who
        beat.mood = mood
        beat.text = act[1].trim().slice(0, 1500)
        push(beat)
      } else {
        const beat = emptyBeat('say')
        beat.who = who
        beat.mood = mood
        beat.text = body.slice(0, 1500)
        push(beat)
      }
      continue
    }

    const narrate = emptyBeat('narrate')
    narrate.text = stripOuterAsterisks(line).slice(0, 1500)
    push(narrate)
  }

  if (truncated) notes.push(`Scene truncated at ${SCENE_MAX_BEATS} beats.`)
  return { beats, notes }
}
