import type { StoryBeat, StoryCompareOp, StoryDialogueLine, StoryNodeData, StoryVarOp } from './types'

/** Replaces `{{varName}}` placeholders using live story flags/variables. */
export function interpolateStoryVars(
  text: string | undefined,
  vars: Record<string, string | number | boolean>
): string {
  if (!text) return ''
  return text.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key: string) => {
    const val = vars[key]
    return val === undefined || val === null ? '' : String(val)
  })
}

/** Evaluates a single flag/variable comparison cleanly. */
export function evaluateStoryCompare(
  rawValue: unknown,
  op: StoryCompareOp = 'is_set',
  expected = ''
): boolean {
  if (op === 'is_set') return Boolean(rawValue !== undefined && rawValue !== null && rawValue !== false && rawValue !== '' && rawValue !== 0)
  if (op === 'is_unset') return rawValue === undefined || rawValue === null || rawValue === false || rawValue === '' || rawValue === 0
  const strVal = rawValue === undefined || rawValue === null ? '' : String(rawValue)
  if (op === 'eq') return strVal.toLowerCase() === expected.trim().toLowerCase()
  if (op === 'neq') return strVal.toLowerCase() !== expected.trim().toLowerCase()
  if (op === 'contains') return strVal.toLowerCase().includes(expected.trim().toLowerCase())
  const numVal = Number(rawValue ?? 0)
  const numExp = Number(expected)
  if (!Number.isFinite(numVal) || !Number.isFinite(numExp)) return false
  if (op === 'gt') return numVal > numExp
  if (op === 'gte') return numVal >= numExp
  if (op === 'lt') return numVal < numExp
  return numVal <= numExp
}

/**
 * Resolves a `scene_line` node into a normalized sequence of Visual Novel dialogue lines.
 * Supports both multi-line `data.lines[]` scripts AND legacy single-line `speakerName`/`text` nodes,
 * automatically inheriting speaker/portrait/side from the previous line when omitted!
 */
export function resolveSceneLines(data: StoryNodeData, fallbackSpeaker = ''): StoryDialogueLine[] {
  const raw: StoryDialogueLine[] =
    data.lines && data.lines.length > 0
      ? data.lines
      : [
        {
          id: 'line_1',
          speakerSheet: data.speakerSheet,
          speakerName: data.speakerName,
          speakerImage: data.speakerImage,
          standeeSide: data.standeeSide ?? 'left',
          text: data.text ?? ''
        }
      ]

  let lastSheet = data.speakerSheet?.trim() ?? ''
  let lastSpeaker = data.speakerName ?? fallbackSpeaker
  let lastImage = data.speakerImage ?? ''
  let lastSide: 'left' | 'center' | 'right' = data.standeeSide ?? 'left'
  let lastBackdrop = data.image ?? ''

  return raw.map((line, idx) => {
    const explicitSheet = line.speakerSheet?.trim() ?? ''
    const switchedSheet = Boolean(explicitSheet && explicitSheet !== lastSheet)

    const speakerSheet = explicitSheet || lastSheet
    const speakerName =
      line.speakerName !== undefined && line.speakerName.trim() !== ''
        ? line.speakerName
        : switchedSheet
          ? ''
          : lastSpeaker
    const speakerImage =
      line.speakerImage !== undefined && line.speakerImage.trim() !== ''
        ? line.speakerImage
        : switchedSheet
          ? ''
          : lastImage
    const standeeSide = line.standeeSide ?? lastSide
    const image = line.image?.trim() ? line.image.trim() : lastBackdrop

    lastSheet = speakerSheet
    lastSpeaker = speakerName
    lastImage = speakerImage
    lastSide = standeeSide
    lastBackdrop = image

    return {
      id: line.id || `line_${idx + 1}`,
      speakerSheet: speakerSheet || undefined,
      speakerName,
      speakerImage: speakerImage || undefined,
      standeeSide,
      ...(image ? { image } : {}),
      text: line.text
    }
  })
}
/**
 * Resolves a `narration` node into sequential prose beats, each with its own optional art.
 * Supports `data.beats[]` (objects, or plain strings from older boards), `---` page breaks
 * inside `data.text`, or a single block.
 */
export function resolveNarrationBeats(data: StoryNodeData): StoryBeat[] {
  const stored = data.beats as unknown as (StoryBeat | string)[] | undefined
  if (stored && stored.length > 0) {
    return stored.map((beat, idx) =>
      typeof beat === 'string'
        ? { id: `beat_${idx + 1}`, text: beat }
        : { ...beat, id: beat.id || `beat_${idx + 1}`, text: beat.text ?? '' }
    )
  }
  const raw = data.text ?? ''
  if (/\r?\n\s*---\s*\r?\n/.test(raw)) {
    const split = raw.split(/\r?\n\s*---\s*\r?\n/).map((s) => s.trim()).filter(Boolean)
    if (split.length > 0) return split.map((text, idx) => ({ id: `beat_${idx + 1}`, text }))
  }
  return [{ id: 'beat_1', text: raw }]
}

/**
 * Resolves a `set_var` node into one or more variable operations (supports batch `varOps[]` + legacy single `varName`).
 */
export function resolveVarOps(data: StoryNodeData): StoryVarOp[] {
  if (data.varOps && data.varOps.length > 0) return data.varOps
  if (data.varName?.trim()) {
    return [{ varName: data.varName.trim(), varOp: data.varOp ?? 'set', varValue: data.varValue ?? '' }]
  }
  return []
}
