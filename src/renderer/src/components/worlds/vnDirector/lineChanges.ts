import {
  resolveStageStateAtLine,
  type ResolvedStageState,
  type StageEntrance,
  type StageProp,
  type StageSlotActor,
  type StageSlotSide,
  type StoryDialogueLine
} from '@shared/game/storyboards'
import type { StageCamera } from '@shared/stageCamera'
import { visualEffectDef, visualEffectGroupOf, type VisualEffectInstance } from '@shared/visualEffects'
import { effectDisplay } from '../../backdrop/effectSources'
import { VN_DIRECTOR_TOOLS, type VnDirectorToolModal } from './directorTools'

/** One thing a line changes on stage, shown as a chip under that line on the scene timeline. */
export interface LineChange {
  key: string
  icon: string
  label: string
  /** Something arrives or turns on, leaves or turns off, or changes. */
  tone: 'on' | 'off' | 'change'
  /** The slate that edits this change. */
  tool?: VnDirectorToolModal
  /** The stage direction behind this change, editable from its chip. */
  entrance?: StageEntrance
  /** The character this change is about. */
  actor?: StageSlotActor
  /** A slot this line exits, so its chip can take the exit back. */
  exitSide?: StageSlotSide
  /** A continuous effect this line turns on (or, with tone `off`, off). */
  effectId?: string
}

const SLOT_SHORT: Readonly<Record<StageSlotSide, string>> = {
  left: 'L',
  center: 'C',
  right: 'R',
  back_left: 'Back L',
  back_center: 'Back C',
  back_right: 'Back R'
}

const isOneShot = (id: string) => visualEffectDef(id)?.mode === 'oneshot'

function effectTool(id: string): VnDirectorToolModal | undefined {
  const group = visualEffectGroupOf(id)
  return VN_DIRECTOR_TOOLS.find((t) => t.effectGroup && t.effectGroup === group)?.id
}

const actorName = (a: StageSlotActor) => a.speakerName || 'Character'

function castChanges(line: StoryDialogueLine, prev: ResolvedStageState | null, cur: ResolvedStageState): LineChange[] {
  const out: LineChange[] = []
  const before = new Map((prev?.slots.occupied ?? []).map((a) => [a.actorKey, a]))
  const now = new Map(cur.slots.occupied.map((a) => [a.actorKey, a]))
  const entranceOf = (a: StageSlotActor) => (a.castId ? line.stageEnters?.find((e) => e.castId === a.castId) : undefined)
  for (const a of cur.slots.occupied) {
    const was = before.get(a.actorKey)
    const entrance = entranceOf(a)
    const base = { actor: a, tool: 'cast' as const, ...(entrance ? { entrance } : {}) }
    if (!was) {
      out.push({
        ...base,
        key: `in:${a.actorKey}`,
        icon: 'LogIn',
        tone: 'on',
        label: `${actorName(a)} enters ${SLOT_SHORT[a.slot]}${a.speakerExpression ? ` · ${a.speakerExpression}` : ''}`
      })
      continue
    }
    if (was.slot !== a.slot) out.push({ ...base, key: `mv:${a.actorKey}`, icon: 'MoveHorizontal', tone: 'change', label: `${actorName(a)} → ${SLOT_SHORT[a.slot]}` })
    if ((was.speakerExpression ?? '') !== (a.speakerExpression ?? ''))
      out.push({ ...base, key: `ex:${a.actorKey}`, icon: 'Smile', tone: 'change', label: `${actorName(a)}: ${a.speakerExpression || 'default'}` })
    if (Boolean(was.speakerFlipX) !== Boolean(a.speakerFlipX) || Boolean(was.speakerFlipY) !== Boolean(a.speakerFlipY))
      out.push({ ...base, key: `fl:${a.actorKey}`, icon: 'FlipHorizontal2', tone: 'change', label: `${actorName(a)} flipped` })
  }
  for (const a of prev?.slots.occupied ?? []) {
    if (now.has(a.actorKey)) continue
    out.push({
      key: `out:${a.actorKey}`,
      icon: 'LogOut',
      tone: 'off',
      label: `${actorName(a)} exits`,
      actor: a,
      tool: 'cast',
      ...(line.exitSlots?.includes(a.slot) ? { exitSide: a.slot } : {})
    })
  }
  return out
}

function effectChanges(line: StoryDialogueLine, prev: ResolvedStageState | null, cur: ResolvedStageState): LineChange[] {
  const out: LineChange[] = []
  const continuous = (s: ResolvedStageState | null) => new Map((s?.effects ?? []).filter((e) => !isOneShot(e.id)).map((e) => [e.id, e]))
  const before = continuous(prev)
  const now = continuous(cur)
  const chip = (e: VisualEffectInstance, tone: 'on' | 'off'): LineChange => {
    const shown = effectDisplay(e.id)
    return { key: `fx:${tone}:${e.id}`, icon: shown.icon, tone, label: `${shown.label} ${tone === 'on' ? 'on' : 'off'}`, effectId: e.id, tool: effectTool(e.id) }
  }
  for (const e of now.values()) if (!before.has(e.id)) out.push(chip(e, 'on'))
  for (const e of before.values()) if (!now.has(e.id)) out.push(chip(e, 'off'))
  for (const e of line.effects ?? []) {
    if (!isOneShot(e.id)) continue
    const shown = effectDisplay(e.id)
    out.push({ key: `hit:${e.id}`, icon: shown.icon, tone: 'change', label: shown.label, tool: effectTool(e.id) })
  }
  return out
}

function propChanges(prev: ResolvedStageState | null, cur: ResolvedStageState): LineChange[] {
  const name = (p: StageProp) => p.label?.trim() || 'Prop'
  const before = new Set((prev?.props ?? []).map((p) => p.id))
  const now = new Set(cur.props.map((p) => p.id))
  return [
    ...cur.props.filter((p) => !before.has(p.id)).map((p): LineChange => ({ key: `prop:in:${p.id}`, icon: 'Shapes', tone: 'on', label: `${name(p)} in`, tool: 'props' })),
    ...(prev?.props ?? []).filter((p) => !now.has(p.id)).map((p): LineChange => ({ key: `prop:out:${p.id}`, icon: 'Shapes', tone: 'off', label: `${name(p)} out`, tool: 'props' }))
  ]
}

function cameraLabel(c: StageCamera): string {
  return typeof c.zoom === 'number' && c.zoom !== 1 ? `Camera ${c.zoom.toFixed(1)}×` : 'Camera move'
}

function lineCueChanges(line: StoryDialogueLine): LineChange[] {
  const out: LineChange[] = []
  if (line.clearStage) out.push({ key: 'clear', icon: 'Eraser', tone: 'off', label: 'Clear stage', tool: 'cast' })
  if (line.image) out.push({ key: 'bg', icon: 'Image', tone: 'change', label: 'Backdrop', tool: 'backdrop' })
  if (line.cameraReset) out.push({ key: 'cam', icon: 'Camera', tone: 'off', label: 'Camera reset', tool: 'camera' })
  else if (line.camera) out.push({ key: 'cam', icon: 'Camera', tone: 'change', label: cameraLabel(line.camera), tool: 'camera' })
  if (line.clearEffects) out.push({ key: 'fxclear', icon: 'Eraser', tone: 'off', label: 'Effects cleared' })
  const music = line.audio?.music
  if (music && music.action !== 'keep') out.push({ key: 'music', icon: 'Music', tone: music.action === 'stop' ? 'off' : 'on', label: `Music ${music.action}`, tool: 'audio' })
  const amb = line.audio?.ambience
  if (amb && amb.action !== 'keep') out.push({ key: 'amb', icon: 'Wind', tone: amb.action === 'stop' ? 'off' : 'on', label: `Ambience ${amb.action}`, tool: 'audio' })
  const sfx = (line.sfx?.length ?? 0) + (line.audio?.sfx?.length ?? 0)
  if (sfx) out.push({ key: 'sfx', icon: 'AudioLines', tone: 'change', label: sfx > 1 ? `SFX ×${sfx}` : 'SFX', tool: 'sfx' })
  if (line.textLayout) out.push({ key: 'text', icon: 'MessageSquare', tone: 'change', label: 'Text box', tool: 'text_box' })
  return out
}

/**
 * What each line changes on stage compared with the line before it: characters entering, moving, changing look or
 * exiting, continuous effects turning on or off, impacts, props, backdrop, camera, audio and text box.
 */
export function sceneLineChanges(
  lines: readonly StoryDialogueLine[],
  base: Parameters<typeof resolveStageStateAtLine>[2]
): LineChange[][] {
  let prev: ResolvedStageState | null = null
  return lines.map((line, i) => {
    const cur = resolveStageStateAtLine(lines, i, base)
    const changes = [...castChanges(line, prev, cur), ...effectChanges(line, prev, cur), ...propChanges(prev, cur), ...lineCueChanges(line)]
    prev = cur
    return changes
  })
}
