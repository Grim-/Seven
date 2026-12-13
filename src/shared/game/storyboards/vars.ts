import type { StageCamera } from '../../stageCamera'
import { visualEffectDef, type VisualEffectInstance } from '../../visualEffects'
import type { StageProp, StageTextLayout } from './stageElements'
import type {
  SceneCastMember,
  StageLook,
  StageSlotSide,
  StoryCompareOp,
  StoryDialogueLine,
  StoryNodeData,
  StoryVarOp
} from './types'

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
 * - Zero implicit speaker or portrait bleed-through across lines!
 * - Each line resolves from its explicit `castId` (looking up `data.cast[]`), then applies
 *   any explicit per-line override (`speakerSheet`, `speakerName`, `speakerImage`, `standeeSide`, `image`).
 * - A line with no `castId` and no explicit speaker fields is a clean Narrator / No-Speaker line
 *   (no portrait, no character sheet).
 * - Legacy single-line nodes without `data.lines[]` synthesize cleanly from top-level node fields.
 */
export function resolveSceneLines(data: StoryNodeData, fallbackSpeaker = ''): StoryDialogueLine[] {
  const raw: StoryDialogueLine[] =
    data.lines && data.lines.length > 0
      ? data.lines
      : [
          {
            id: 'line_1',
            speakerSheet: data.speakerSheet,
            speakerName: data.speakerName ?? fallbackSpeaker,
            speakerImage: data.speakerImage,
            ...(data.speakerExpression ? { speakerExpression: data.speakerExpression } : {}),
            ...(data.speakerFlipX !== undefined ? { speakerFlipX: data.speakerFlipX } : {}),
            ...(data.speakerFlipY !== undefined ? { speakerFlipY: data.speakerFlipY } : {}),
            standeeSide: data.standeeSide ?? 'left',
            text: data.text ?? ''
          }
        ]

  const castById = new Map((data.cast ?? []).map((m) => [m.id, m]))
  const nodeBackdrop = data.image?.trim() || ''
  const stage = walkSceneStage(raw, castById)

  return raw.map((line, idx) => {
    const member = line.castId ? castById.get(line.castId) : undefined
    const speakerSheet = line.speakerSheet?.trim() || member?.sheetId?.trim() || undefined
    const speakerName =
      line.speakerName !== undefined && line.speakerName.trim() !== ''
        ? line.speakerName
        : (member?.name ?? '')
    const speakerImage = line.speakerImage?.trim() || member?.portrait?.trim() || undefined
    const held = stage[idx]
    const standeeSide: StageSlotSide = held.info.side ?? line.standeeSide ?? member?.defaultSide ?? 'left'
    const image = line.image?.trim() || nodeBackdrop || undefined
    const stageEnters = line.stageEnters?.flatMap((e) => {
      const m = castById.get(e.castId)
      if (!m) return []
      const look = held.entering?.get(e.castId)
      return [
        {
          castId: e.castId,
          side: e.side,
          ...(look?.expression ? { expression: look.expression } : {}),
          ...(look?.flipX !== undefined ? { flipX: look.flipX } : {}),
          ...(look?.flipY !== undefined ? { flipY: look.flipY } : {}),
          ...(look?.motion !== undefined ? { motion: look.motion } : {}),
          ...(e.lookOnce ? { lookOnce: true, lookAfter: definedLook(held.enteringAfter?.get(e.castId)) } : {}),
          ...(m.sheetId?.trim() ? { speakerSheet: m.sheetId.trim() } : {}),
          speakerName: m.name,
          ...(m.portrait?.trim() ? { speakerImage: m.portrait.trim() } : {})
        }
      ]
    })

    return {
      id: line.id || `line_${idx + 1}`,
      ...(stageEnters?.length ? { stageEnters } : {}),
      ...(line.castId ? { castId: line.castId } : {}),
      ...(speakerSheet ? { speakerSheet } : {}),
      speakerName,
      ...(speakerImage ? { speakerImage } : {}),
      ...(held.info.expression ? { speakerExpression: held.info.expression } : {}),
      ...(held.flipX !== undefined ? { speakerFlipX: held.flipX } : {}),
      ...(held.flipY !== undefined ? { speakerFlipY: held.flipY } : {}),
      ...(held.motion !== undefined ? { speakerMotion: held.motion } : {}),
      ...(line.speakerLookOnce && !line.cueOnly ? { speakerLookOnce: true, speakerLookAfter: definedLook(held.after) } : {}),
      standeeSide,
      ...(line.beatStart ? { beatStart: true } : {}),
      ...(line.beatTitle ? { beatTitle: line.beatTitle } : {}),
      ...(line.beatKeepStage ? { beatKeepStage: true } : {}),
      ...(line.beatEffects?.length ? { beatEffects: line.beatEffects } : {}),
      ...(line.cueOnly ? { cueOnly: true } : {}),
      ...(line.cueHoldMs !== undefined ? { cueHoldMs: line.cueHoldMs } : {}),
      ...(line.exitSlots?.length ? { exitSlots: line.exitSlots } : {}),
      ...(line.clearStage ? { clearStage: true } : {}),
      ...(image ? { image } : {}),
      ...(line.camera ? { camera: line.camera } : {}),
      ...(line.cameraReset ? { cameraReset: true } : {}),
      ...(line.effects?.length ? { effects: line.effects } : {}),
      ...(line.removeEffects?.length ? { removeEffects: line.removeEffects } : {}),
      ...(line.clearEffects ? { clearEffects: true } : {}),
      ...(line.sfx?.length ? { sfx: line.sfx } : {}),
      ...(line.audio ? { audio: line.audio } : {}),
      ...(line.textLayout ? { textLayout: line.textLayout } : {}),
      ...(line.reveal ? { reveal: line.reveal } : {}),
      ...(line.pauseBeforeMs ? { pauseBeforeMs: line.pauseBeforeMs } : {}),
      ...(line.autoAdvanceMs !== undefined ? { autoAdvanceMs: line.autoAdvanceMs } : {}),
      ...(line.interruptAtPct ? { interruptAtPct: line.interruptAtPct } : {}),
      ...(line.props?.length ? { props: line.props } : {}),
      ...(line.removePropIds?.length ? { removePropIds: line.removePropIds } : {}),
      text: line.text
    }
  })
}

/** Explicit expression value that returns a speaker to their sheet's default look (instead of holding the last one). */
export const STAGE_EXPRESSION_DEFAULT = 'default'

/** Explicit Motion value that returns a character to their sheet's own Motion (instead of holding the last one). */
export const STAGE_MOTION_SHEET = -1

/** A stage actor wearing `look` in place of their current expression, flips and Motion. */
function withLook(actor: StageSlotActor, look: StageLook): StageSlotActor {
  const { lookAfter: _done, speakerExpression: _e, speakerFlipX: _x, speakerFlipY: _y, speakerMotion: _m, ...rest } = actor
  return {
    ...rest,
    ...(look.expression ? { speakerExpression: look.expression } : {}),
    ...(look.flipX !== undefined ? { speakerFlipX: look.flipX } : {}),
    ...(look.flipY !== undefined ? { speakerFlipY: look.flipY } : {}),
    ...(look.motion !== undefined ? { speakerMotion: look.motion } : {})
  }
}

/** A look with its unset fields left out. */
function definedLook(look: StageLook | undefined): StageLook {
  return {
    ...(look?.expression ? { expression: look.expression } : {}),
    ...(look?.flipX !== undefined ? { flipX: look.flipX } : {}),
    ...(look?.flipY !== undefined ? { flipY: look.flipY } : {}),
    ...(look?.motion !== undefined ? { motion: look.motion } : {})
  }
}

/** A line's own Motion over the held one; `STAGE_MOTION_SHEET` clears it back to the sheet's. */
function ownMotion(own: number | undefined, held: number | undefined): number | undefined {
  if (own === STAGE_MOTION_SHEET) return undefined
  return own ?? held
}

/** Where a line's stage value came from: set on this line, held from an earlier line, or the cast default. */
export type StageValueSource = 'set' | 'held' | 'default'

/** What a line changes on stage versus what it carries forward, for the director's inherited/changed indicators. */
export interface LineStageInfo {
  /** The speaker's effective slot (null on narrator and cue lines). */
  side: StageSlotSide | null
  sideSource: StageValueSource | null
  /** The speaker's effective expression (null = sheet default). */
  expression: string | null
  expressionSource: StageValueSource | null
  /** The speaker steps onto the stage on this line. */
  enters: boolean
  /** The speaker changes slot on this line. */
  moves: boolean
}

interface HeldActor {
  side: StageSlotSide
  expression?: string
  flipX?: boolean
  flipY?: boolean
  motion?: number
}

interface WalkedLine {
  info: LineStageInfo
  flipX?: boolean
  flipY?: boolean
  motion?: number
  /** Each stage direction's effective expression, flips and motion (its own, else held), keyed by cast id. */
  entering?: Map<string, HeldLook>
  /** The speaker's look after a this-line-only look. */
  after?: HeldLook
  /** Each this-line-only stage direction's look afterwards, keyed by cast id. */
  enteringAfter?: Map<string, HeldLook>
}

interface HeldLook {
  expression?: string
  flipX?: boolean
  flipY?: boolean
  motion?: number
}

/** Puts this line's stage directions on stage (entering, moving or restyling), moving anyone else out of their slots. */
function walkEntrances(
  line: StoryDialogueLine,
  onStage: Map<string, HeldActor>
): { entering: Map<string, HeldLook>; after: Map<string, HeldLook> } | undefined {
  if (!line.stageEnters?.length) return undefined
  const entering = new Map<string, HeldLook>()
  const after = new Map<string, HeldLook>()
  for (const e of line.stageEnters) {
    const key = `cast:${e.castId}`
    const prev = onStage.get(key)
    const own = e.expression?.trim()
    const expression = own ? (own === STAGE_EXPRESSION_DEFAULT ? undefined : own) : prev?.expression
    for (const [other, actor] of onStage) if (other !== key && actor.side === e.side) onStage.delete(other)
    const look = { expression, flipX: e.flipX ?? prev?.flipX, flipY: e.flipY ?? prev?.flipY, motion: ownMotion(e.motion, prev?.motion) }
    const kept = e.lookOnce ? heldLookOf(prev) : look
    onStage.set(key, { side: e.side, ...kept })
    entering.set(e.castId, look)
    if (e.lookOnce) after.set(e.castId, kept)
  }
  return { entering, after }
}

/** The look part of a held actor. */
function heldLookOf(actor: HeldActor | undefined): HeldLook {
  return { expression: actor?.expression, flipX: actor?.flipX, flipY: actor?.flipY, motion: actor?.motion }
}

const NO_SPEAKER: LineStageInfo = { side: null, sideSource: null, expression: null, expressionSource: null, enters: false, moves: false }

/**
 * Carries each speaker's slot, expression and flips forward across lines until a line changes them,
 * a Beat resets the stage, the stage is cleared, or the speaker exits.
 */
function walkSceneStage(
  raw: readonly StoryDialogueLine[],
  castById: ReadonlyMap<string, SceneCastMember>
): WalkedLine[] {
  const onStage = new Map<string, HeldActor>()
  return raw.map((line, i) => {
    if ((i > 0 && line.beatStart && !line.beatKeepStage) || line.clearStage) onStage.clear()
    if (line.exitSlots?.length) {
      for (const [key, actor] of onStage) if (line.exitSlots.includes(actor.side)) onStage.delete(key)
    }
    const walked = walkEntrances(line, onStage)
    const withEntrances = (w: WalkedLine): WalkedLine =>
      walked ? { ...w, entering: walked.entering, ...(walked.after.size ? { enteringAfter: walked.after } : {}) } : w
    if (line.cueOnly) return withEntrances({ info: NO_SPEAKER })
    const member = line.castId ? castById.get(line.castId) : undefined
    const key = lineSpeakerIdentity({
      ...line,
      speakerSheet: line.speakerSheet?.trim() || member?.sheetId,
      speakerName: line.speakerName?.trim() || member?.name,
      speakerImage: line.speakerImage?.trim() || member?.portrait
    })
    if (!key) return withEntrances({ info: NO_SPEAKER })

    const prev = onStage.get(key)
    const side: StageSlotSide = line.standeeSide ?? prev?.side ?? member?.defaultSide ?? 'left'
    const sideSource: StageValueSource = line.standeeSide ? 'set' : prev ? 'held' : 'default'
    const ownExpr = line.speakerExpression?.trim()
    const expression = ownExpr ? (ownExpr === STAGE_EXPRESSION_DEFAULT ? undefined : ownExpr) : prev?.expression
    const expressionSource: StageValueSource | null = ownExpr ? 'set' : prev?.expression ? 'held' : null
    const flipX = line.speakerFlipX ?? prev?.flipX
    const flipY = line.speakerFlipY ?? prev?.flipY
    const motion = ownMotion(line.speakerMotion, prev?.motion)

    for (const [other, actor] of onStage) if (other !== key && actor.side === side) onStage.delete(other)
    const kept = line.speakerLookOnce ? heldLookOf(prev) : { expression, flipX, flipY, motion }
    onStage.set(key, { side, ...kept })
    return withEntrances({
      ...(line.speakerLookOnce ? { after: kept } : {}),
      info: {
        side,
        sideSource,
        expression: expression ?? null,
        expressionSource,
        enters: !prev,
        moves: Boolean(prev && prev.side !== side)
      },
      ...(flipX !== undefined ? { flipX } : {}),
      ...(flipY !== undefined ? { flipY } : {}),
      ...(motion !== undefined ? { motion } : {})
    })
  })
}

/** Per-line stage changes vs carried state for a `scene_line` node (same order as `resolveSceneLines`). */
export function resolveSceneStageInfo(data: StoryNodeData): LineStageInfo[] {
  const raw = data.lines && data.lines.length > 0 ? data.lines : resolveSceneLines(data)
  return walkSceneStage(raw, new Map((data.cast ?? []).map((m) => [m.id, m]))).map((w) => w.info)
}

export interface StageSlotActor {
  slot: StageSlotSide
  /** Stable identity key for moving a speaker across slots without cloning them. */
  actorKey: string
  castId?: string
  speakerSheet?: string
  speakerName: string
  speakerImage?: string
  speakerExpression?: string
  speakerFlipX?: boolean
  speakerFlipY?: boolean
  /** Avatar Motion set by the story (held), else the sheet's own applies. */
  speakerMotion?: number
  /** Set while a this-line-only look shows: the look the character goes back to on the next line. */
  lookAfter?: StageLook
  /** True when this slot is the active speaker on the focused line. */
  speaking: boolean
}

export const ALL_STAGE_SLOTS: readonly StageSlotSide[] = [
  'back_left',
  'back_center',
  'back_right',
  'left',
  'center',
  'right'
]

export interface ResolvedStageSlots {
  left: StageSlotActor | null
  center: StageSlotActor | null
  right: StageSlotActor | null
  back_left: StageSlotActor | null
  back_center: StageSlotActor | null
  back_right: StageSlotActor | null
  /** Ordered array of currently occupied slots (background first, then silent foreground, active speaker last). */
  occupied: StageSlotActor[]
}

function lineSpeakerIdentity(line: StoryDialogueLine): string {
  if (line.castId?.trim()) return `cast:${line.castId.trim()}`
  if (line.speakerSheet?.trim()) return `sheet:${line.speakerSheet.trim()}`
  if (line.speakerName?.trim()) return `name:${line.speakerName.trim().toLowerCase()}`
  if (line.speakerImage?.trim()) return `img:${line.speakerImage.trim()}`
  return ''
}

export interface SceneBeatGroup {
  beatIndex: number
  startIndex: number
  title: string
  keepStage: boolean
  lineIndices: number[]
}

/** Splits a VN scene's line array into visual theatrical Beat sections using `beatStart` markers. */
export function groupLinesIntoBeats(lines: readonly StoryDialogueLine[]): SceneBeatGroup[] {
  if (!lines.length) return []
  const groups: SceneBeatGroup[] = []
  let current: SceneBeatGroup | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (i === 0 || line.beatStart) {
      const beatIndex = groups.length
      current = {
        beatIndex,
        startIndex: i,
        title: line.beatTitle?.trim() || `Beat ${beatIndex + 1}`,
        keepStage: Boolean(line.beatKeepStage),
        lineIndices: [i]
      }
      groups.push(current)
    } else if (current) {
      current.lineIndices.push(i)
    }
  }
  return groups
}

interface BeatBucket {
  title?: string
  keepStage: boolean
  beatEffects?: VisualEffectInstance[]
  items: StoryDialogueLine[]
}

function stripBeatHeader(line: StoryDialogueLine): StoryDialogueLine {
  const { beatStart: _bs, beatTitle: _bt, beatKeepStage: _bk, beatEffects: _bfx, ...rest } = line
  return rest
}

function toBeatBuckets(lines: readonly StoryDialogueLine[]): BeatBucket[] {
  const groups = groupLinesIntoBeats(lines)
  return groups.map((g) => {
    const head = lines[g.startIndex]
    return {
      title: head?.beatTitle?.trim() || undefined,
      keepStage: Boolean(head?.beatKeepStage),
      beatEffects: head?.beatEffects?.length ? head.beatEffects : undefined,
      items: g.lineIndices.map((idx) => stripBeatHeader(lines[idx]))
    }
  })
}

function flattenBeatBuckets(buckets: readonly BeatBucket[]): StoryDialogueLine[] {
  const out: StoryDialogueLine[] = []
  const nonEmpty = buckets.filter((b) => b.items.length > 0)
  for (let bi = 0; bi < nonEmpty.length; bi += 1) {
    const bucket = nonEmpty[bi]
    for (let li = 0; li < bucket.items.length; li += 1) {
      const base = stripBeatHeader(bucket.items[li])
      if (li === 0) {
        out.push({
          ...base,
          ...(bi > 0 ? { beatStart: true } : {}),
          ...(bucket.title ? { beatTitle: bucket.title } : {}),
          ...(bi > 0 && bucket.keepStage ? { beatKeepStage: true } : {}),
          ...(bucket.beatEffects?.length ? { beatEffects: bucket.beatEffects } : {})
        })
      } else {
        out.push(base)
      }
    }
  }
  return out
}

/**
 * Moves a dialogue line (`fromLineIndex`) to any position (`insertLocalIndex`) inside any
 * Beat (`targetBeatIndex`), cleanly preserving Beat titles & stage-reset boundaries even
 * when moving a Beat's head line or emptying a Beat.
 */
export function moveLineToBeatPosition(
  lines: readonly StoryDialogueLine[],
  fromLineIndex: number,
  targetBeatIndex: number,
  insertLocalIndex: number
): { lines: StoryDialogueLine[]; newIndex: number } {
  if (fromLineIndex < 0 || fromLineIndex >= lines.length) {
    return { lines: [...lines], newIndex: fromLineIndex }
  }
  const buckets = toBeatBuckets(lines)
  if (!buckets.length || targetBeatIndex < 0 || targetBeatIndex >= buckets.length) {
    return { lines: [...lines], newIndex: fromLineIndex }
  }

  let srcBeat = -1
  let srcLocal = -1
  let cursor = 0
  for (let bi = 0; bi < buckets.length; bi += 1) {
    const len = buckets[bi].items.length
    if (fromLineIndex < cursor + len) {
      srcBeat = bi
      srcLocal = fromLineIndex - cursor
      break
    }
    cursor += len
  }
  if (srcBeat < 0 || srcLocal < 0) {
    return { lines: [...lines], newIndex: fromLineIndex }
  }

  const [moved] = buckets[srcBeat].items.splice(srcLocal, 1)
  let destLocal = Math.max(0, insertLocalIndex)
  if (srcBeat === targetBeatIndex && srcLocal < destLocal) {
    destLocal = Math.max(0, destLocal - 1)
  }
  destLocal = Math.min(destLocal, buckets[targetBeatIndex].items.length)
  buckets[targetBeatIndex].items.splice(destLocal, 0, moved)

  const nextLines = flattenBeatBuckets(buckets)
  const newIndex = nextLines.findIndex((l) => l.id === moved.id)
  return { lines: nextLines, newIndex: newIndex >= 0 ? newIndex : 0 }
}

/** Reorders an entire Beat block (all its lines + title + reset flag) before/after another Beat. */
export function moveBeatGroup(
  lines: readonly StoryDialogueLine[],
  fromBeatIndex: number,
  insertBeatIndex: number
): { lines: StoryDialogueLine[]; newFocusIndex: number } {
  const buckets = toBeatBuckets(lines)
  if (fromBeatIndex < 0 || fromBeatIndex >= buckets.length) {
    return { lines: [...lines], newFocusIndex: 0 }
  }
  const [moved] = buckets.splice(fromBeatIndex, 1)
  let dest = Math.max(0, insertBeatIndex)
  if (fromBeatIndex < dest) dest = Math.max(0, dest - 1)
  dest = Math.min(dest, buckets.length)
  buckets.splice(dest, 0, moved)
  const nextLines = flattenBeatBuckets(buckets)
  const firstMovedId = moved.items[0]?.id
  const newFocusIndex = firstMovedId ? Math.max(0, nextLines.findIndex((l) => l.id === firstMovedId)) : 0
  return { lines: nextLines, newFocusIndex }
}

/**
 * Computes persistent multi-character Visual Novel stage occupancy (`left`, `center`, `right`)
 * at `lineIndex`.
 * - Within a Beat, characters accumulate and stay on stage in their slot across lines.
 * - At a new Beat (`beatStart: true` unless `beatKeepStage: true`), the stage cleanly resets
 *   all characters from the previous Beat — keeping any character who remains unchanged in
 *   the same slot without flickering.
 * - `cueOnly` lines preserve the current stage cast (dimmed) while playing VFX/SFX cues.
 */
export function resolveStageSlotsAtLine(
  lines: readonly StoryDialogueLine[],
  lineIndex: number
): ResolvedStageSlots {
  const slots: Record<StageSlotSide, StageSlotActor | null> = {
    left: null,
    center: null,
    right: null,
    back_left: null,
    back_center: null,
    back_right: null
  }
  const maxIdx = Math.min(Math.max(0, lineIndex), Math.max(0, lines.length - 1))

  for (let i = 0; i <= maxIdx && i < lines.length; i += 1) {
    const line = lines[i]
    for (const s of ALL_STAGE_SLOTS) {
      const actor = slots[s]
      if (actor?.lookAfter) slots[s] = withLook(actor, actor.lookAfter)
    }
    const shouldResetBeat = i > 0 && line.beatStart && !line.beatKeepStage
    if (line.clearStage || shouldResetBeat) {
      const incomingKey = line.cueOnly ? '' : lineSpeakerIdentity(line)
      const incomingSide: StageSlotSide = line.standeeSide ?? 'left'
      for (const s of ALL_STAGE_SLOTS) {
        if (shouldResetBeat && incomingKey && s === incomingSide && slots[s]?.actorKey === incomingKey) {
          continue
        }
        slots[s] = null
      }
    }
    if (line.exitSlots?.length) {
      for (const ex of line.exitSlots) slots[ex] = null
    }
    for (const e of line.stageEnters ?? []) {
      const key = `cast:${e.castId}`
      const prev = ALL_STAGE_SLOTS.map((s) => slots[s]).find((a) => a?.actorKey === key)
      for (const s of ALL_STAGE_SLOTS) if (s !== e.side && slots[s]?.actorKey === key) slots[s] = null
      slots[e.side] = {
        slot: e.side,
        actorKey: key,
        castId: e.castId,
        ...(e.speakerSheet ? { speakerSheet: e.speakerSheet } : {}),
        speakerName: e.speakerName ?? '',
        ...(e.speakerImage ? { speakerImage: e.speakerImage } : {}),
        ...(e.expression ? { speakerExpression: e.expression } : {}),
        ...((e.flipX ?? prev?.speakerFlipX) !== undefined ? { speakerFlipX: e.flipX ?? prev?.speakerFlipX } : {}),
        ...((e.flipY ?? prev?.speakerFlipY) !== undefined ? { speakerFlipY: e.flipY ?? prev?.speakerFlipY } : {}),
        ...((e.motion ?? prev?.speakerMotion) !== undefined ? { speakerMotion: e.motion ?? prev?.speakerMotion } : {}),
        ...(e.lookOnce ? { lookAfter: e.lookAfter ?? {} } : {}),
        speaking: false
      }
    }
    if (line.cueOnly) continue
    const actorKey = lineSpeakerIdentity(line)
    if (!actorKey) continue

    const side: StageSlotSide = line.standeeSide ?? 'left'
    // If this same speaker was previously standing in another slot, move them cleanly instead of cloning!
    for (const s of ALL_STAGE_SLOTS) {
      if (s !== side && slots[s]?.actorKey === actorKey) slots[s] = null
    }
    slots[side] = {
      slot: side,
      actorKey,
      ...(line.castId ? { castId: line.castId } : {}),
      ...(line.speakerSheet ? { speakerSheet: line.speakerSheet } : {}),
      speakerName: line.speakerName ?? '',
      ...(line.speakerImage ? { speakerImage: line.speakerImage } : {}),
      ...(line.speakerExpression ? { speakerExpression: line.speakerExpression } : {}),
      ...(line.speakerFlipX !== undefined ? { speakerFlipX: line.speakerFlipX } : {}),
      ...(line.speakerFlipY !== undefined ? { speakerFlipY: line.speakerFlipY } : {}),
      ...(line.speakerMotion !== undefined ? { speakerMotion: line.speakerMotion } : {}),
      ...(line.speakerLookOnce ? { lookAfter: line.speakerLookAfter ?? {} } : {}),
      speaking: false
    }
  }

  const activeLine = lines[maxIdx]
  const activeKey = activeLine && !activeLine.cueOnly ? lineSpeakerIdentity(activeLine) : ''
  const activeSide: StageSlotSide | null = activeKey ? (activeLine.standeeSide ?? 'left') : null
  if (activeSide && slots[activeSide]) {
    slots[activeSide] = { ...slots[activeSide]!, speaking: true }
  }

  const isBack = (s: StageSlotSide) => s.startsWith('back_')
  const occupied = ALL_STAGE_SLOTS.map((s) => slots[s])
    .filter((a): a is StageSlotActor => a !== null)
    .sort((a, b) => {
      const depthDiff = Number(isBack(b.slot)) - Number(isBack(a.slot))
      if (depthDiff !== 0) return depthDiff
      return Number(a.speaking) - Number(b.speaking)
    })

  return {
    left: slots.left,
    center: slots.center,
    right: slots.right,
    back_left: slots.back_left,
    back_center: slots.back_center,
    back_right: slots.back_right,
    occupied
  }
}

export interface ResolvedStageState {
  slots: ResolvedStageSlots
  /** Effective camera at `lineIndex` (carries across lines in the Beat until changed, reset via `cameraReset`, or a new Beat resets). */
  camera: StageCamera | null
  /** True when the effective camera was set by an earlier line/cue in the current Beat. */
  cameraInherited: boolean
  /** Full effective visual effects at `lineIndex`: scene base + Beat/line continuous FX + current-line one-shot impacts. */
  effects: VisualEffectInstance[]
  /** Continuous effects currently holding from the Beat or earlier lines (not directly set in `lines[lineIndex].effects`). */
  inheritedContinuousEffects: VisualEffectInstance[]
  /** Effective free-placed stage props active at `lineIndex` (scene base + Beat/line carryover, with per-line cues/removals applied). */
  props: StageProp[]
  /** Effective dialogue/text placement at `lineIndex` (per-line override or scene base). */
  textLayout: StageTextLayout | null
}

/**
 * Resolves the full persistent Visual Novel stage state at `lineIndex`:
 * - Persistent multi-character slots (`left` / `center` / `right`)
 * - Beat-persistent camera framing (zooming in on a character holds until changed, `cameraReset: true`, or a new Beat)
 * - Beat-persistent continuous visual effects (`vignette`, `noir`, `rain`, `lighting`, etc. hold across the entire Beat
 *   until turned off via `removeEffects` / `clearEffects` or reset at the next Beat, while one-shot impacts fire only on their line!)
 * - Beat-persistent Stage Props (images, signposts, gags, clickable image choices) with per-line cue animations/removals.
 */
export function resolveStageStateAtLine(
  lines: readonly StoryDialogueLine[],
  lineIndex: number,
  base?: {
    camera?: StageCamera | null
    effects?: readonly VisualEffectInstance[] | null
    props?: readonly StageProp[] | null
    textLayout?: StageTextLayout | null
  }
): ResolvedStageState {
  const slots = resolveStageSlotsAtLine(lines, lineIndex)
  const baseCamera = base?.camera ?? null
  const baseEffects = base?.effects ?? []
  const baseProps = base?.props ?? []
  const baseTextLayout = base?.textLayout ?? null
  const maxIdx = Math.min(Math.max(0, lineIndex), Math.max(0, lines.length - 1))

  const sceneContinuous = new Map<string, VisualEffectInstance>()
  const sceneOneshots: VisualEffectInstance[] = []
  for (const ef of baseEffects) {
    const def = visualEffectDef(ef.id)
    if (def?.mode === 'oneshot') sceneOneshots.push(ef)
    else sceneContinuous.set(ef.id, ef)
  }

  let currentCamera: StageCamera | null = baseCamera
  let cameraInherited = false
  const beatContinuous = new Map<string, VisualEffectInstance>()
  const suppressedSceneIds = new Set<string>()
  const activeProps = new Map<string, StageProp>()
  for (const bp of baseProps) {
    activeProps.set(bp.id, maxIdx === 0 ? bp : { ...bp, enterAnim: undefined, cueAnim: undefined, cueEffectId: undefined, cueSfx: undefined })
  }

  for (let i = 0; i <= maxIdx && i < lines.length; i += 1) {
    const line = lines[i]
    const shouldResetBeat = i > 0 && Boolean(line.beatStart) && !line.beatKeepStage
    if (shouldResetBeat) {
      currentCamera = baseCamera
      beatContinuous.clear()
      suppressedSceneIds.clear()
      activeProps.clear()
      for (const bp of baseProps) {
        activeProps.set(bp.id, i === maxIdx ? bp : { ...bp, enterAnim: undefined, cueAnim: undefined, cueEffectId: undefined, cueSfx: undefined })
      }
    }
    if ((i === 0 || line.beatStart) && line.beatEffects?.length) {
      for (const ef of line.beatEffects) {
        const def = visualEffectDef(ef.id)
        if (def?.mode === 'oneshot') continue
        suppressedSceneIds.delete(ef.id)
        beatContinuous.set(ef.id, ef)
      }
    }

    if (line.removePropIds?.length) {
      for (const pid of line.removePropIds) activeProps.delete(pid)
    }
    if (line.props?.length) {
      for (const p of line.props) {
        const isCurrentLine = i === maxIdx
        const prev = activeProps.get(p.id)
        activeProps.set(
          p.id,
          isCurrentLine
            ? p
            : { ...prev, ...p, enterAnim: undefined, cueAnim: undefined, cueEffectId: undefined, cueSfx: undefined }
        )
      }
    }

    if (line.cameraReset) {
      currentCamera = baseCamera
      cameraInherited = false
    } else if (line.camera) {
      currentCamera = line.camera
      cameraInherited = false
    } else if (i === maxIdx) {
      cameraInherited = currentCamera !== null && currentCamera !== baseCamera
    }

    if (line.clearEffects) {
      beatContinuous.clear()
      for (const id of sceneContinuous.keys()) suppressedSceneIds.add(id)
    }
    if (line.removeEffects?.length) {
      for (const id of line.removeEffects) {
        beatContinuous.delete(id)
        if (sceneContinuous.has(id)) suppressedSceneIds.add(id)
      }
    }
    if (line.effects?.length) {
      for (const ef of line.effects) {
        const def = visualEffectDef(ef.id)
        if (!def || def.mode === 'continuous') {
          suppressedSceneIds.delete(ef.id)
          beatContinuous.set(ef.id, ef)
        }
      }
    }
  }

  const activeLine = lines[maxIdx]
  const activeContinuous = new Map<string, VisualEffectInstance>()
  for (const [id, ef] of sceneContinuous) {
    if (!suppressedSceneIds.has(id)) activeContinuous.set(id, ef)
  }
  for (const [id, ef] of beatContinuous) {
    activeContinuous.set(id, ef)
  }

  const ownLineEffectIds = new Set((activeLine?.effects ?? []).map((e) => e.id))
  const inheritedContinuousEffects = [...activeContinuous.values()].filter(
    (ef) => !ownLineEffectIds.has(ef.id)
  )

  const activeOneshots: VisualEffectInstance[] = []
  if (maxIdx === 0 && !activeLine?.clearEffects) {
    for (const ef of sceneOneshots) {
      if (!activeLine?.removeEffects?.includes(ef.id)) activeOneshots.push(ef)
    }
  }
  for (const ef of activeLine?.effects ?? []) {
    if (visualEffectDef(ef.id)?.mode === 'oneshot') activeOneshots.push(ef)
  }

  // Per-line textLayout applies strictly to THAT line only (never bleeding onto other lines in the beat!)
  const resolvedTextLayout: StageTextLayout | null = activeLine?.textLayout ?? baseTextLayout

  return {
    slots,
    camera: currentCamera,
    cameraInherited,
    effects: [...activeContinuous.values(), ...activeOneshots],
    inheritedContinuousEffects,
    props: [...activeProps.values()],
    textLayout: resolvedTextLayout
  }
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
