import { cleanComponents } from '../core/params'
import { boardNodeRegistry } from '../../extensions/nodes/registry'
import { toId } from '../../ids'
import { MOTION_SETTING } from '../../avatars/lookSettings'
import { cleanSfxCues, cleanStageAudioPatch } from '../../audio'
import { cleanGraphProperties, EDITOR_KEY_PREFIX } from '../../graphTypes'
import { cleanStageCamera } from '../../stageCamera'
import { cleanBackdrop, PERMISSION_MODES, THINKING_LEVELS, type PermissionMode, type ThinkingLevel, type ToolChoiceMode } from '../../types'
import { cleanVisualEffects } from '../../visualEffects/types'
import type { ZoneMoodPreset } from '../components/zone/ZoneAtmosphere'
import { cleanWorldMutations } from '../mutations'
import { STORY_NODE_BY_KIND, STORY_NODE_CATALOG } from './catalog'
import { logicNodeRegistry } from '../logicBoards/nodes'
import { STORYBOARD_HANDOFF_TARGETS, STORYBOARD_SEND_MODES } from './handoff'
import { storyboardEntryNodeId } from './ports'
import { STAGE_MOTION_SHEET } from './vars'
import { cleanStageTextReveal } from './linePacing'
import { cleanStageProps, cleanStageTextLayout } from './stageElements'
import type {
  AgentWantField,
  AgentWantFieldKind,
  AgentWantsBack,
  CharacterSplashStyle,
  ComicBubbleStyle,
  ComicLayoutKind,
  LocationBannerStyle,
  SceneCastMember,
  StageCameraMove,
  StoryComicPanel,
  StoryCompareOp,
  StoryDialogueLine,
  StoryEdge,
  StoryNode,
  StoryNodeData,
  StoryNodeKind,
  StoryNodeOverridePatch,
  StoryScrollChoice,
  StorySelectOption,
  StoryVarOp,
  StoryVarOpKind,
  StoryboardChatSettings,
  Storyboard,
  StoryboardInputParam,
  StoryboardInputParamKind,
  StoryboardPresentation,
  StoryboardTrigger,
  StoryboardTriggerMode,
  StoryboardViewport,
  TargetWorldMode
} from './types'

const VALID_KINDS = new Set<string>(STORY_NODE_CATALOG.map((c) => c.kind))
const VALID_TRIGGERS: readonly StoryboardTriggerMode[] = ['manual', 'new_save', 'enter_place', 'enter_region', 'voyage_segment', 'arrive', 'on_flag']
const VALID_OPS = new Set<string>(['is_set', 'is_unset', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains'])
const VALID_TARGETS = new Set<string>(STORYBOARD_HANDOFF_TARGETS.map((t) => t.value))
const VALID_SEND_MODES = new Set<string>(STORYBOARD_SEND_MODES.map((m) => m.value))

const VALID_SLOTS = new Set<string>(['left', 'center', 'right', 'back_left', 'back_center', 'back_right'])
const isStageSlot = (v: unknown): v is 'left' | 'center' | 'right' | 'back_left' | 'back_center' | 'back_right' =>
  typeof v === 'string' && VALID_SLOTS.has(v)

/** A stage character's avatar Motion, kept within the avatar Motion dial's own range. */
function cleanStageMotion(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  if (v === STAGE_MOTION_SHEET) return v
  return Math.round(Math.max(MOTION_SETTING.min ?? 0, Math.min(MOTION_SETTING.max ?? 2, v)) * 100) / 100
}

const VALID_THINKING = new Set<string>(THINKING_LEVELS)
const VALID_PERMISSION = new Set<string>(PERMISSION_MODES.map((m) => m.id))
const VALID_TOOL_CHOICE = new Set<string>(['auto', 'force_reason', 'required', 'none'])

function cleanChatSettings(raw: unknown): StoryboardChatSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const out: StoryboardChatSettings = {}
  const thinking = str(r.thinking)
  if (VALID_THINKING.has(thinking)) out.thinking = thinking as ThinkingLevel
  const reasoningStyle = str(r.reasoningStyle).trim()
  if (reasoningStyle) out.reasoningStyle = reasoningStyle
  const toolChoice = str(r.toolChoice)
  if (VALID_TOOL_CHOICE.has(toolChoice)) out.toolChoice = toolChoice as ToolChoiceMode
  const permissionMode = str(r.permissionMode)
  if (VALID_PERMISSION.has(permissionMode)) out.permissionMode = permissionMode as PermissionMode
  if (typeof r.incognito === 'boolean') out.incognito = r.incognito
  if (typeof r.dmMode === 'boolean') out.dmMode = r.dmMode
  return Object.keys(out).length ? out : undefined
}

const VALID_CAMERA_MOVES = new Set<string>(['none', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'drift_up', 'drift_down', 'handheld'])

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const WANTS_BACK: readonly AgentWantsBack[] = ['text', 'choices', 'fields', 'create', 'task']
const WANT_FIELD_KINDS: readonly AgentWantFieldKind[] = ['text', 'number', 'boolean', 'entry']

/** The named values an `agent_turn` asks for, keeping only those with a usable key and kind. */
function cleanWantFields(raw: unknown): AgentWantField[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((f) => (f && typeof f === 'object' ? (f as Record<string, unknown>) : {}))
    .map((f) => ({
      key: str(f.key).trim(),
      kind: (WANT_FIELD_KINDS.find((k) => k === f.kind) ?? 'text') as AgentWantFieldKind,
      ...(str(f.label).trim() ? { label: str(f.label).trim() } : {}),
      ...(str(f.entryKind).trim() ? { entryKind: str(f.entryKind).trim() } : {})
    }))
    .filter((f) => Boolean(f.key))
}

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

function cleanOp(raw: unknown): StoryCompareOp {
  const s = str(raw)
  return VALID_OPS.has(s) ? (s as StoryCompareOp) : 'is_set'
}

function cleanChoice(raw: unknown, idx: number): StoryScrollChoice | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const id = str(v.id).trim() || `choice_${idx + 1}`
  const label = str(v.label).trim() || `Option ${idx + 1}`
  const checkId = str(v.checkId).trim()
  const dc = typeof v.dc === 'number' && Number.isFinite(v.dc) ? Math.max(1, Math.round(v.dc)) : undefined
  const chancePercent =
    typeof v.chancePercent === 'number' && Number.isFinite(v.chancePercent) && v.chancePercent > 0
      ? Math.max(1, Math.min(99, Math.round(v.chancePercent)))
      : undefined
  const requireFlag = str(v.requireFlag).trim()
  const requireComponent = str(v.requireComponent).trim()
  const mutations = cleanWorldMutations(v.mutations)
  const outcomeText = str(v.outcomeText).trim()
  const failOutcomeText = str(v.failOutcomeText).trim()
  const image = str(v.image).trim()
  return {
    id,
    label,
    ...(image ? { image } : {}),
    ...(checkId ? { checkId } : {}),
    ...(dc ? { dc } : {}),
    ...(chancePercent ? { chancePercent } : {}),
    ...(requireFlag ? { requireFlag } : {}),
    ...(requireComponent ? { requireComponent } : {}),
    ...(mutations.length ? { mutations } : {}),
    ...(outcomeText ? { outcomeText } : {}),
    ...(failOutcomeText ? { failOutcomeText } : {}),
    ...(str(v.outValue).trim() ? { outValue: str(v.outValue).trim() } : {}),
    ...(str(v.outVar).trim() ? { outVar: str(v.outVar).trim() } : {})
  }
}

function cleanSelectOption(raw: unknown, idx: number): StorySelectOption | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const image = str(v.image).trim()
  const description = str(v.description).trim()
  const value = str(v.value).trim()
  return {
    id: str(v.id).trim() || `opt_${idx + 1}`,
    label: str(v.label).trim() || `Option ${idx + 1}`,
    ...(image ? { image } : {}),
    ...(description ? { description } : {}),
    ...(value ? { value } : {})
  }
}

export function cleanStoryNode(raw: unknown, idx = 0): StoryNode | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const kindRaw = str(v.kind)
  const exposedFields = Array.isArray(v.exposedFields)
    ? [...new Set(v.exposedFields.map((x) => String(x).trim()).filter(Boolean))]
    : undefined
  const wasNarration = kindRaw === 'narration'
  // Only Seven's own Storyboard nodes are read field by field below. Any other (a Logic Board's, a Module's, or one
  // nothing registers now) keeps its type and settings as they were saved.
  if (logicNodeRegistry.has(kindRaw) || (kindRaw && !wasNarration && !VALID_KINDS.has(kindRaw))) {
    const id = str(v.id).trim() || `node_${idx + 1}`
    const title = str(v.title).trim() || (logicNodeRegistry.get(kindRaw)?.label ?? boardNodeRegistry.get(kindRaw)?.label ?? kindRaw)
    const rawData = v.data && typeof v.data === 'object' && !Array.isArray(v.data) ? (v.data as Record<string, unknown>) : {}
    const safeData: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(rawData)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
      if (val !== undefined) safeData[k] = val
    }
    return {
      id,
      kind: kindRaw as StoryNodeKind,
      title,
      x: num(v.x, 80 + idx * 240),
      y: num(v.y, 140),
      ...(exposedFields?.length ? { exposedFields } : {}),
      data: safeData as StoryNodeData
    }
  }
  const kind: StoryNodeKind = VALID_KINDS.has(kindRaw) ? (kindRaw as StoryNodeKind) : 'scene_line'
  const id = str(v.id).trim() || `node_${idx + 1}`
  const title = str(v.title).trim() || STORY_NODE_BY_KIND[kind].label
  const d = (v.data && typeof v.data === 'object' && !Array.isArray(v.data) ? v.data : {}) as Record<string, unknown>

  const choices = Array.isArray(d.choices)
    ? d.choices.map((c, ci) => cleanChoice(c, ci)).filter((c): c is StoryScrollChoice => c !== null)
    : undefined
  const mutations = d.mutations ? cleanWorldMutations(d.mutations) : undefined

  const cases = Array.isArray(d.cases)
    ? d.cases
        .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
        .map((c, ci) => ({
          id: str(c.id).trim() || `c_${ci + 1}`,
          label: str(c.label).trim() || `Case ${ci + 1}`,
          op: cleanOp(c.op || 'eq'),
          value: str(c.value)
        }))
    : undefined

  const options = Array.isArray(d.options)
    ? d.options
        .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === 'object')
        .map((o, oi) => ({
          id: str(o.id).trim() || `o_${oi + 1}`,
          label: str(o.label).trim() || `Option ${oi + 1}`,
          weight: Math.max(1, Math.round(num(o.weight, 1)))
        }))
    : undefined

  const rules = Array.isArray(d.rules)
    ? d.rules
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
        .map((r) => ({
          flag: str(r.flag).trim(),
          op: cleanOp(r.op),
          expected: str(r.expected)
        }))
    : undefined

  const choiceOptions = Array.isArray(d.choiceOptions)
    ? d.choiceOptions.map((x) => String(x)).filter((x) => x.trim().length > 0)
    : undefined

  const attachRefs = Array.isArray(d.attachRefs)
    ? d.attachRefs.map((x) => String(x).trim()).filter(Boolean)
    : undefined

  const legacyBeatsAsLines: StoryDialogueLine[] | undefined =
    wasNarration && !Array.isArray(d.lines)
      ? Array.isArray(d.beats) && d.beats.length > 0
        ? d.beats.map((raw, bi) => {
            if (typeof raw !== 'object' || raw === null) {
              return { id: `l_${bi + 1}`, text: String(raw ?? '') }
            }
            const b = raw as Record<string, unknown>
            const bCam = cleanStageCamera(b.camera)
            const bFx = cleanVisualEffects(b.effects)
            const bSfx = cleanSfxCues(b.sfx)
            const bAudio = cleanStageAudioPatch(b.audio)
            return {
              id: str(b.id).trim() || `l_${bi + 1}`,
              ...(str(b.image).trim() ? { image: str(b.image).trim() } : {}),
              ...(bCam ? { camera: bCam } : {}),
              ...(bFx.length ? { effects: bFx } : {}),
              ...(bSfx.length ? { sfx: bSfx } : {}),
              ...(bAudio ? { audio: bAudio } : {}),
              text: str(b.text)
            }
          })
        : typeof d.text === 'string'
          ? [{ id: 'l_1', text: d.text }]
          : undefined
      : undefined

  const cast: SceneCastMember[] | undefined = Array.isArray(d.cast)
    ? d.cast
        .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
        .map((c, ci) => {
          const side = isStageSlot(c.defaultSide) ? c.defaultSide : 'left'
          return {
            id: str(c.id).trim() || `cast_${ci + 1}`,
            ...(typeof c.sheetId === 'string' && c.sheetId.trim() ? { sheetId: c.sheetId.trim() } : {}),
            name: str(c.name).trim() || `Speaker ${ci + 1}`,
            ...(typeof c.portrait === 'string' && c.portrait.trim() ? { portrait: c.portrait.trim() } : {}),
            defaultSide: side
          }
        })
    : undefined

  const lines: StoryDialogueLine[] | undefined = Array.isArray(d.lines)
    ? d.lines
        .filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === 'object')
        .map((l, li) => {
          const lCam = cleanStageCamera(l.camera)
          const lBeatFx = cleanVisualEffects(l.beatEffects)
          const lFx = cleanVisualEffects(l.effects)
          const lRemoveFx = Array.isArray(l.removeEffects)
            ? Array.from(
                new Set(
                  l.removeEffects
                    .filter((x): x is string => typeof x === 'string')
                    .map((x) => x.trim().toLowerCase())
                    .filter(Boolean)
                )
              )
            : []
          const lSfx = cleanSfxCues(l.sfx)
          const lAudio = cleanStageAudioPatch(l.audio)
          const lTextLayout = cleanStageTextLayout(l.textLayout)
          const lReveal = cleanStageTextReveal(l.reveal)
          const lProps = cleanStageProps(l.props)
          const lRemoveProps = Array.isArray(l.removePropIds)
            ? Array.from(new Set(l.removePropIds.map((x) => String(x).trim()).filter(Boolean)))
            : []
          const exitSlots = Array.isArray(l.exitSlots)
            ? Array.from(new Set(l.exitSlots.filter(isStageSlot)))
            : []
          const stageEnters = Array.isArray(l.stageEnters)
            ? l.stageEnters.flatMap((e: unknown) => {
                if (!e || typeof e !== 'object') return []
                const v = e as Record<string, unknown>
                const castId = typeof v.castId === 'string' ? v.castId.trim() : ''
                if (!castId || !isStageSlot(v.side)) return []
                const expression = typeof v.expression === 'string' ? v.expression.trim() : ''
                return [
                  {
                    castId,
                    side: v.side,
                    ...(expression ? { expression } : {}),
                    ...(typeof v.flipX === 'boolean' ? { flipX: v.flipX } : {}),
                    ...(typeof v.flipY === 'boolean' ? { flipY: v.flipY } : {}),
                    ...(cleanStageMotion(v.motion) !== undefined ? { motion: cleanStageMotion(v.motion) } : {}),
                    ...(v.lookOnce === true ? { lookOnce: true } : {})
                  }
                ]
              })
            : []
          return {
            id: str(l.id).trim() || `line_${li + 1}`,
            ...(typeof l.castId === 'string' && l.castId.trim() ? { castId: l.castId.trim() } : {}),
            ...(typeof l.speakerSheet === 'string' && l.speakerSheet.trim() ? { speakerSheet: l.speakerSheet.trim() } : {}),
            ...(typeof l.speakerName === 'string' && l.speakerName.trim() ? { speakerName: l.speakerName } : {}),
            ...(typeof l.speakerImage === 'string' && l.speakerImage.trim() ? { speakerImage: l.speakerImage.trim() } : {}),
            ...(isStageSlot(l.standeeSide) ? { standeeSide: l.standeeSide } : {}),
            ...(typeof l.speakerExpression === 'string' && l.speakerExpression.trim()
              ? { speakerExpression: l.speakerExpression.trim().toLowerCase() }
              : {}),
            ...(typeof l.speakerFlipX === 'boolean' ? { speakerFlipX: l.speakerFlipX } : {}),
            ...(typeof l.speakerFlipY === 'boolean' ? { speakerFlipY: l.speakerFlipY } : {}),
            ...(cleanStageMotion(l.speakerMotion) !== undefined ? { speakerMotion: cleanStageMotion(l.speakerMotion) } : {}),
            ...(l.speakerLookOnce === true ? { speakerLookOnce: true } : {}),
            ...(l.beatStart === true ? { beatStart: true } : {}),
            ...(typeof l.beatTitle === 'string' && l.beatTitle.trim() ? { beatTitle: l.beatTitle.trim() } : {}),
            ...(l.beatKeepStage === true ? { beatKeepStage: true } : {}),
            ...(lBeatFx.length ? { beatEffects: lBeatFx } : {}),
            ...(l.cueOnly === true ? { cueOnly: true } : {}),
            ...(typeof l.cueHoldMs === 'number' && Number.isFinite(l.cueHoldMs) && l.cueHoldMs >= -1
              ? { cueHoldMs: Math.round(l.cueHoldMs) }
              : {}),
            ...(exitSlots.length ? { exitSlots } : {}),
            ...(stageEnters.length ? { stageEnters } : {}),
            ...(l.clearStage === true ? { clearStage: true } : {}),
            ...(typeof l.image === 'string' && l.image.trim() ? { image: l.image.trim() } : {}),
            ...(lCam ? { camera: lCam } : {}),
            ...(l.cameraReset === true ? { cameraReset: true } : {}),
            ...(lFx.length ? { effects: lFx } : {}),
            ...(lRemoveFx.length ? { removeEffects: lRemoveFx } : {}),
            ...(l.clearEffects === true ? { clearEffects: true } : {}),
            ...(lSfx.length ? { sfx: lSfx } : {}),
            ...(lAudio ? { audio: lAudio } : {}),
            ...(lTextLayout ? { textLayout: lTextLayout } : {}),
            ...(lReveal ? { reveal: lReveal } : {}),
            ...(typeof l.pauseBeforeMs === 'number' && Number.isFinite(l.pauseBeforeMs) && l.pauseBeforeMs > 0
              ? { pauseBeforeMs: Math.round(Math.min(10000, l.pauseBeforeMs)) }
              : {}),
            ...(typeof l.autoAdvanceMs === 'number' && Number.isFinite(l.autoAdvanceMs) && l.autoAdvanceMs >= 0
              ? { autoAdvanceMs: Math.round(Math.min(60000, l.autoAdvanceMs)) }
              : {}),
            ...(typeof l.interruptAtPct === 'number' && l.interruptAtPct >= 1 && l.interruptAtPct <= 99
              ? { interruptAtPct: Math.round(l.interruptAtPct) }
              : {}),
            ...(lProps?.length ? { props: lProps } : {}),
            ...(lRemoveProps.length ? { removePropIds: lRemoveProps } : {}),
            text: str(l.text)
          }
        })
    : undefined

  const VALID_VAR_OPS = new Set<string>(['set', 'toggle', 'clear', 'add', 'sub'])
  const varOps: StoryVarOp[] | undefined = Array.isArray(d.varOps)
    ? d.varOps
        .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === 'object')
        .map((o) => ({
          varName: str(o.varName).trim(),
          varOp: (VALID_VAR_OPS.has(str(o.varOp)) ? str(o.varOp) : 'set') as StoryVarOpKind,
          varValue: str(o.varValue)
        }))
    : undefined

  const subInputs: Record<string, string> | undefined =
    d.subInputs && typeof d.subInputs === 'object' && !Array.isArray(d.subInputs)
      ? Object.fromEntries(
          Object.entries(d.subInputs as Record<string, unknown>)
            .map(([k, val]) => [k.trim(), val === undefined || val === null ? '' : String(val)] as const)
            .filter(([k]) => Boolean(k))
        )
      : undefined

  const nodeOverrides: Record<string, StoryNodeOverridePatch> | undefined =
    d.nodeOverrides && typeof d.nodeOverrides === 'object' && !Array.isArray(d.nodeOverrides)
      ? (() => {
          const out: Record<string, StoryNodeOverridePatch> = {}
          for (const [childId, rawFields] of Object.entries(d.nodeOverrides as Record<string, unknown>)) {
            if (!childId.trim() || !rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) continue
            const cleanedFields: Record<string, unknown> = {}
            for (const [fk, fv] of Object.entries(rawFields as Record<string, unknown>)) {
              const key = fk.trim()
              if (!key || fv === undefined) continue
              cleanedFields[key] = fv
            }
            if (Object.keys(cleanedFields).length) out[childId.trim()] = cleanedFields as StoryNodeOverridePatch
          }
          return Object.keys(out).length ? out : undefined
        })()
      : undefined

  const data: StoryNodeData = {
    ...(typeof d.branchCount === 'number' ? { branchCount: Math.max(1, Math.min(12, Math.round(d.branchCount))) } : {}),
    ...(cases ? { cases } : {}),
    ...(options ? { options } : {}),
    ...(str(d.storyboardId) ? { storyboardId: str(d.storyboardId) } : {}),
    ...(subInputs && Object.keys(subInputs).length ? { subInputs } : {}),
    ...(nodeOverrides ? { nodeOverrides } : {}),
    ...(str(d.onceKey) ? { onceKey: str(d.onceKey) } : {}),
    ...(typeof d.repeatCount === 'number' ? { repeatCount: Math.max(1, Math.min(50, Math.round(d.repeatCount))) } : {}),
    ...(str(d.whileFlag) ? { whileFlag: str(d.whileFlag) } : {}),
    ...(typeof d.percent === 'number' ? { percent: Math.max(0, Math.min(100, Math.round(d.percent))) } : {}),
    ...(d.forceStatus === 'pass' || d.forceStatus === 'fail' ? { forceStatus: d.forceStatus } : {}),
    ...(str(d.cooldownKey) ? { cooldownKey: str(d.cooldownKey) } : {}),
    ...(typeof d.cooldownMinutes === 'number' ? { cooldownMinutes: Math.max(1, Math.round(d.cooldownMinutes)) } : {}),
    ...(str(d.flag) ? { flag: str(d.flag) } : {}),
    ...(str(d.op) ? { op: cleanOp(d.op) } : {}),
    ...(typeof d.expected === 'string' ? { expected: d.expected } : {}),
    ...(d.logicOp === 'and' || d.logicOp === 'or' || d.logicOp === 'not' ? { logicOp: d.logicOp } : {}),
    ...(rules ? { rules } : {}),
    ...(d.condition &&
    typeof d.condition === 'object' &&
    !Array.isArray(d.condition) &&
    typeof (d.condition as Record<string, unknown>).type === 'string'
      ? { condition: d.condition as StoryNodeData['condition'] }
      : {}),
    ...(str(d.checkId) ? { checkId: str(d.checkId) } : {}),
    ...(typeof d.dc === 'number' ? { dc: Math.max(1, Math.round(d.dc)) } : {}),
    ...(typeof d.critBranches === 'boolean' ? { critBranches: d.critBranches } : {}),
    ...(d.againstMode === 'dc' || d.againstMode === 'creature' ? { againstMode: d.againstMode } : {}),
    ...(str(d.creatureId) ? { creatureId: str(d.creatureId) } : {}),
    ...(str(d.creatureCheckId) ? { creatureCheckId: str(d.creatureCheckId) } : {}),
    ...(typeof d.hideDc === 'boolean' ? { hideDc: d.hideDc } : {}),
    ...(typeof d.passNote === 'string' && d.passNote.trim() ? { passNote: d.passNote } : {}),
    ...(typeof d.failNote === 'string' && d.failNote.trim() ? { failNote: d.failNote } : {}),
    ...(str(d.requireComponent) ? { requireComponent: str(d.requireComponent) } : {}),
    ...(str(d.statKey) ? { statKey: str(d.statKey) } : {}),
    ...(typeof d.threshold === 'number' ? { threshold: d.threshold } : {}),
    ...(str(d.regionKey) ? { regionKey: str(d.regionKey) } : {}),
    ...(str(d.dayPhase) ? { dayPhase: str(d.dayPhase) as StoryNodeData['dayPhase'] } : {}),
    ...(str(d.factionId) ? { factionId: str(d.factionId) } : {}),
    ...(str(d.stance) ? { stance: str(d.stance) } : {}),
    ...(typeof d.minPower === 'number' ? { minPower: d.minPower } : {}),
    ...(str(d.actorStatus) ? { actorStatus: str(d.actorStatus) as StoryNodeData['actorStatus'] } : {}),
    ...(str(d.curtainMode) ? { curtainMode: str(d.curtainMode) as StoryNodeData['curtainMode'] } : {}),
    ...(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(str(d.curtainColor).trim()) ? { curtainColor: str(d.curtainColor).trim() } : {}),
    ...(typeof d.durationMs === 'number' ? { durationMs: Math.max(0, Math.round(d.durationMs)) } : {}),
    ...(typeof d.caption === 'string' ? { caption: d.caption } : {}),
    ...(typeof d.text === 'string' ? { text: d.text } : {}),
    ...(typeof d.image === 'string' && d.image.trim() ? { image: d.image.trim() } : {}),
    ...(str(d.frameImage) ? { frameImage: str(d.frameImage) } : {}),
    ...(str(d.overlayImage) ? { overlayImage: str(d.overlayImage) } : {}),
    ...(d.stageSource === 'place' || d.stageSource === 'inline' ? { stageSource: d.stageSource } : {}),
    ...(str(d.stagePlaceRef) ? { stagePlaceRef: str(d.stagePlaceRef) } : {}),
    ...(str(d.layout) ? { layout: str(d.layout) } : {}),
    ...(str(d.enterFx) ? { enterFx: str(d.enterFx) } : {}),
    ...(typeof d.enterMs === 'number' ? { enterMs: Math.max(0, Math.min(8000, Math.round(d.enterMs))) } : {}),
    ...(str(d.exitFx) ? { exitFx: str(d.exitFx) } : {}),
    ...(typeof d.exitMs === 'number' ? { exitMs: Math.max(0, Math.min(8000, Math.round(d.exitMs))) } : {}),
    ...(typeof d.letterbox === 'boolean' ? { letterbox: d.letterbox } : {}),
    ...(VALID_CAMERA_MOVES.has(str(d.cameraMove)) ? { cameraMove: str(d.cameraMove) as StageCameraMove } : {}),
    ...(cleanStageCamera(d.camera) ? { camera: cleanStageCamera(d.camera) } : {}),
    ...(cleanVisualEffects(d.effects).length ? { effects: cleanVisualEffects(d.effects) } : {}),
    ...(cleanStageTextLayout(d.textLayout) ? { textLayout: cleanStageTextLayout(d.textLayout) } : {}),
    ...(cleanStageProps(d.props) ? { props: cleanStageProps(d.props) } : {}),
    ...(typeof d.autoAdvanceMs === 'number' ? { autoAdvanceMs: Math.max(0, Math.round(d.autoAdvanceMs)) } : {}),
    ...(cleanStageTextReveal(d.reveal) ? { reveal: cleanStageTextReveal(d.reveal) } : {}),
    ...(typeof d.typewriter === 'boolean' ? { typewriter: d.typewriter } : {}),
    ...(typeof d.typeSpeedMs === 'number' ? { typeSpeedMs: Math.max(4, Math.min(200, Math.round(d.typeSpeedMs))) } : {}),
    ...(str(d.moodPreset) ? { moodPreset: str(d.moodPreset) as ZoneMoodPreset } : {}),
    ...(str(d.ambientTrack) ? { ambientTrack: str(d.ambientTrack) } : {}),
    ...(typeof d.subtitle === 'string' ? { subtitle: d.subtitle } : {}),
    ...(choices ? { choices } : {}),
    ...(typeof d.allowDmImprov === 'boolean' ? { allowDmImprov: d.allowDmImprov } : {}),
    ...(str(d.speakerSheet).trim() ? { speakerSheet: str(d.speakerSheet).trim() } : {}),
    ...(typeof d.speakerName === 'string' ? { speakerName: d.speakerName } : {}),
    ...(typeof d.speakerImage === 'string' && d.speakerImage.trim() ? { speakerImage: d.speakerImage.trim() } : {}),
    ...(isStageSlot(d.standeeSide) ? { standeeSide: d.standeeSide } : {}),
    ...(cast?.length ? { cast } : {}),
    ...(lines ? { lines } : legacyBeatsAsLines ? { lines: legacyBeatsAsLines } : {}),
    ...(str(d.varName) ? { varName: str(d.varName) } : {}),
    ...(str(d.varOp) ? { varOp: str(d.varOp) as StoryNodeData['varOp'] } : {}),
    ...(typeof d.varValue === 'string' ? { varValue: d.varValue } : {}),
    ...(varOps ? { varOps } : {}),
    ...(d.inputMode === 'text' || d.inputMode === 'choices' || d.inputMode === 'slider' ? { inputMode: d.inputMode } : {}),
    ...(choiceOptions ? { choiceOptions } : {}),
    ...(typeof d.min === 'number' ? { min: d.min } : {}),
    ...(typeof d.max === 'number' ? { max: d.max } : {}),
    ...(d.deckKind === 'repo' || d.deckKind === 'deck' ? { deckKind: d.deckKind } : {}),
    ...(str(d.sourceId) ? { sourceId: str(d.sourceId) } : {}),
    ...(typeof d.drawCount === 'number' ? { drawCount: Math.max(1, Math.min(5, Math.round(d.drawCount))) } : {}),
    ...(d.cardSwap && typeof d.cardSwap === 'object'
      ? {
          cardSwap: {
            give: Array.isArray((d.cardSwap as Record<string, unknown>).give)
              ? ((d.cardSwap as Record<string, unknown>).give as unknown[]).map((x) => String(x).trim()).filter(Boolean)
              : [],
            take: Array.isArray((d.cardSwap as Record<string, unknown>).take)
              ? ((d.cardSwap as Record<string, unknown>).take as unknown[]).map((x) => String(x).trim()).filter(Boolean)
              : []
          }
        }
      : {}),
    ...(str(d.damageAmount) ? { damageAmount: str(d.damageAmount) } : {}),
    ...(str(d.damageType) ? { damageType: str(d.damageType) } : {}),
    ...(str(d.healAmount) ? { healAmount: str(d.healAmount) } : {}),
    ...(str(d.lootTableId) ? { lootTableId: str(d.lootTableId) } : {}),
    ...(Array.isArray(d.shopStock)
      ? { shopStock: d.shopStock.map((x) => String(x).trim()).filter(Boolean) }
      : {}),
    ...(str(d.shopTableId) ? { shopTableId: str(d.shopTableId) } : {}),
    ...(typeof d.buyRate === 'number' && Number.isFinite(d.buyRate) ? { buyRate: Math.max(0, d.buyRate) } : {}),
    ...(typeof d.sellRate === 'number' && Number.isFinite(d.sellRate) ? { sellRate: Math.max(0, d.sellRate) } : {}),
    ...(d.audioAction === 'play' || d.audioAction === 'stop' ? { audioAction: d.audioAction } : {}),
    ...(cleanStageAudioPatch(d.audio) ? { audio: cleanStageAudioPatch(d.audio) } : {}),
    ...(typeof d.allowPresets === 'boolean' ? { allowPresets: d.allowPresets } : {}),
    ...(typeof d.allowAgentSynthesis === 'boolean' ? { allowAgentSynthesis: d.allowAgentSynthesis } : {}),
    ...(typeof d.allowSheetWalkthrough === 'boolean' ? { allowSheetWalkthrough: d.allowSheetWalkthrough } : {}),
    ...(typeof d.promptPlaceholder === 'string' ? { promptPlaceholder: d.promptPlaceholder } : {}),
    ...(d.assignTarget === 'player' || d.assignTarget === 'variable' || d.assignTarget === 'party_member'
      ? { assignTarget: d.assignTarget }
      : {}),
    ...(str(d.targetVarName).trim() ? { targetVarName: str(d.targetVarName).trim() } : {}),
    ...(typeof d.alsoAddToParty === 'boolean' ? { alsoAddToParty: d.alsoAddToParty } : {}),
    ...(typeof d.pickerHeading === 'string' && d.pickerHeading.trim() ? { pickerHeading: d.pickerHeading } : {}),
    ...(typeof d.pickerActionLabel === 'string' && d.pickerActionLabel.trim() ? { pickerActionLabel: d.pickerActionLabel } : {}),
    ...(Array.isArray(d.creatorSteps)
      ? {
          creatorSteps: d.creatorSteps.filter(
            (s): s is 'identity' | 'calling' | 'stats' | 'gear' =>
              s === 'identity' || s === 'calling' || s === 'stats' || s === 'gear'
          )
        }
      : {}),
    ...(d.buffAction === 'apply' || d.buffAction === 'remove' || d.buffAction === 'remove_stacks' || d.buffAction === 'extend'
      ? { buffAction: d.buffAction }
      : {}),
    ...(typeof d.buffStacks === 'number' ? { buffStacks: Math.max(1, Math.round(d.buffStacks)) } : {}),
    ...(typeof d.buffRounds === 'number' ? { buffRounds: Math.round(d.buffRounds) } : {}),
    ...(d.statAction === 'modify' || d.statAction === 'refill' ? { statAction: d.statAction } : {}),
    ...(typeof d.statDelta === 'string' && d.statDelta.trim() ? { statDelta: d.statDelta.trim() } : {}),
    ...(d.inventoryAction === 'give' || d.inventoryAction === 'take' ? { inventoryAction: d.inventoryAction } : {}),
    ...(d.mortalityAction === 'kill' || d.mortalityAction === 'revive' || d.mortalityAction === 'mark_dead' || d.mortalityAction === 'mark_alive'
      ? { mortalityAction: d.mortalityAction }
      : {}),
    ...(d.partyAction === 'recruit' || d.partyAction === 'dismiss' ? { partyAction: d.partyAction } : {}),
    ...(str(d.verb).trim() ? { verb: str(d.verb).trim() } : {}),
    ...(Array.isArray(d.pieces) ? { pieces: cleanComponents(d.pieces) } : {}),
    ...(str(d.spawnerId).trim() ? { spawnerId: str(d.spawnerId).trim() } : {}),
    ...(d.spawnerAction === 'enable' || d.spawnerAction === 'disable' || d.spawnerAction === 'trigger' || d.spawnerAction === 'reset'
      ? { spawnerAction: d.spawnerAction }
      : {}),
    ...(str(d.objectId).trim() ? { objectId: str(d.objectId).trim() } : {}),
    ...(str(d.layerId).trim() ? { layerId: str(d.layerId).trim() } : {}),
    ...(typeof d.layerVisible === 'boolean' ? { layerVisible: d.layerVisible } : {}),
    ...(typeof d.layerCollision === 'string' ? { layerCollision: d.layerCollision.trim() } : {}),
    ...(d.authorityAction === 'grant' || d.authorityAction === 'revoke' ? { authorityAction: d.authorityAction } : {}),
    ...(typeof d.authorityTitle === 'string' && d.authorityTitle.trim() ? { authorityTitle: d.authorityTitle } : {}),
    ...(typeof d.authorityRank === 'string' && d.authorityRank.trim() ? { authorityRank: d.authorityRank.trim() } : {}),
    ...(typeof d.placeNow === 'string' ? { placeNow: d.placeNow } : {}),
    ...(typeof d.placeLooks === 'string' ? { placeLooks: d.placeLooks } : {}),
    ...(typeof d.regionSummary === 'string' ? { regionSummary: d.regionSummary } : {}),
    ...(str(d.emitEventName).trim() ? { emitEventName: str(d.emitEventName).trim() } : {}),
    ...(typeof d.emitEventPayload === 'string' ? { emitEventPayload: d.emitEventPayload } : {}),
    ...(str(d.actorRef) ? { actorRef: str(d.actorRef) } : {}),
    ...(str(d.placeKey) ? { placeKey: str(d.placeKey) } : {}),
    ...(str(d.mapId) ? { mapId: str(d.mapId) } : {}),
    ...(str(d.targetLayer) ? { targetLayer: str(d.targetLayer) } : {}),
    ...(typeof d.targetX === 'number' ? { targetX: d.targetX } : {}),
    ...(typeof d.targetY === 'number' ? { targetY: d.targetY } : {}),
    ...(typeof d.travelMinutes === 'number' ? { travelMinutes: Math.max(0, Math.round(d.travelMinutes)) } : {}),
    ...(str(d.monsterId) ? { monsterId: str(d.monsterId) } : {}),
    ...(typeof d.count === 'number' ? { count: Math.max(1, Math.round(d.count)) } : {}),
    ...(str(d.speakerRef) ? { speakerRef: str(d.speakerRef) } : {}),
    ...(typeof d.openingLine === 'string' ? { openingLine: d.openingLine } : {}),
    ...(typeof d.handoffToDm === 'boolean' ? { handoffToDm: d.handoffToDm } : {}),
    ...(str(d.eventId) ? { eventId: str(d.eventId) } : {}),
    ...(typeof d.autoBegin === 'boolean' ? { autoBegin: d.autoBegin } : {}),
    ...(mutations?.length ? { mutations } : {}),
    ...(str(d.weather) ? { weather: str(d.weather) } : {}),
    ...(typeof d.moodStrength === 'number' ? { moodStrength: d.moodStrength } : {}),
    ...(typeof d.clockAdvanceMinutes === 'number' ? { clockAdvanceMinutes: Math.max(0, Math.round(d.clockAdvanceMinutes)) } : {}),
    ...(d.restKind === 'none' || d.restKind === 'short' || d.restKind === 'long' ? { restKind: d.restKind } : {}),
    ...(str(d.itemId) ? { itemId: str(d.itemId) } : {}),
    ...(typeof d.quantity === 'number' ? { quantity: Math.max(1, Math.round(d.quantity)) } : {}),
    ...(typeof d.gold === 'number' ? { gold: Math.round(d.gold) } : {}),
    ...(typeof d.xp === 'number' ? { xp: Math.round(d.xp) } : {}),
    ...(str(d.buffId) ? { buffId: str(d.buffId) } : {}),
    ...(typeof d.reason === 'string' ? { reason: d.reason } : {}),
    ...(typeof d.powerDelta === 'number' ? { powerDelta: Math.round(d.powerDelta) } : {}),
    ...(typeof d.boardMessage === 'string' ? { boardMessage: d.boardMessage } : {}),
    ...(str(d.knowledgeKey) ? { knowledgeKey: str(d.knowledgeKey) } : {}),
    ...(str(d.agentId) ? { agentId: str(d.agentId) } : {}),
    ...(str(d.modelId) ? { modelId: str(d.modelId) } : {}),
    ...(typeof d.autoLoadModel === 'boolean' ? { autoLoadModel: d.autoLoadModel } : {}),
    ...(typeof d.skipIfReady === 'boolean' ? { skipIfReady: d.skipIfReady } : {}),
    ...(typeof d.autoContinue === 'boolean' ? { autoContinue: d.autoContinue } : {}),
    ...(typeof d.allowFollowUp === 'boolean' ? { allowFollowUp: d.allowFollowUp } : {}),
    ...(typeof d.prompt === 'string' ? { prompt: d.prompt } : {}),
    ...(str(d.outputVar).trim() ? { outputVar: str(d.outputVar).trim() } : {}),
    ...(str(d.outputSheetVar).trim() ? { outputSheetVar: str(d.outputSheetVar).trim() } : {}),
    ...(WANTS_BACK.includes(d.wantsBack as AgentWantsBack) ? { wantsBack: d.wantsBack as AgentWantsBack } : {}),
    ...(cleanWantFields(d.wantFields).length ? { wantFields: cleanWantFields(d.wantFields) } : {}),
    ...(str(d.wantCreateKind).trim() ? { wantCreateKind: str(d.wantCreateKind).trim() } : {}),
    ...(typeof d.wantChoiceCount === 'number' && Number.isFinite(d.wantChoiceCount)
      ? { wantChoiceCount: Math.max(2, Math.min(8, Math.floor(d.wantChoiceCount))) }
      : {}),
    ...(typeof d.recordToChronicle === 'boolean' ? { recordToChronicle: d.recordToChronicle } : {}),
    ...(str(d.style) ? { style: str(d.style) } : {}),
    ...(attachRefs?.length ? { attachRefs } : {}),
    ...(typeof d.directorNote === 'string' ? { directorNote: d.directorNote } : {}),
    ...(typeof d.openingPrompt === 'string' ? { openingPrompt: d.openingPrompt } : {}),
    ...(typeof d.includeChronicle === 'boolean' ? { includeChronicle: d.includeChronicle } : {}),
    ...(VALID_TARGETS.has(str(d.targetView))
      ? { targetView: str(d.targetView) as StoryNodeData['targetView'] }
      : {}),
    ...(str(d.targetWorldId) ? { targetWorldId: str(d.targetWorldId) } : {}),
    ...(d.playHandoffMode === 'enter_save' || d.playHandoffMode === 'new_adventure'
      ? { playHandoffMode: d.playHandoffMode }
      : {}),
    ...(str(d.playerSheetRef).trim() ? { playerSheetRef: str(d.playerSheetRef).trim() } : {}),
    ...(d.userCharacterMode === 'default' || d.userCharacterMode === 'set' || d.userCharacterMode === 'unset'
      ? { userCharacterMode: d.userCharacterMode }
      : {}),
    ...(d.agentCharacterMode === 'default' || d.agentCharacterMode === 'set' || d.agentCharacterMode === 'unset'
      ? { agentCharacterMode: d.agentCharacterMode }
      : {}),
    ...(str(d.agentSheetRef).trim() ? { agentSheetRef: str(d.agentSheetRef).trim() } : {}),
    ...(VALID_SEND_MODES.has(str(d.handoffSendMode))
      ? { handoffSendMode: str(d.handoffSendMode) as StoryNodeData['handoffSendMode'] }
      : {}),
    ...(typeof d.newSession === 'boolean' ? { newSession: d.newSession } : {}),
    ...(d.promptMode === 'append' || d.promptMode === 'prepend' || d.promptMode === 'replace'
      ? { promptMode: d.promptMode }
      : {}),
    ...(typeof d.agentPrompt === 'string' && d.agentPrompt.trim() ? { agentPrompt: d.agentPrompt } : {}),
    ...(typeof d.openingMessage === 'string' && d.openingMessage.trim() ? { openingMessage: d.openingMessage } : {}),
    ...(() => {
      const cs = cleanChatSettings(d.chatSettings)
      return cs ? { chatSettings: cs } : {}
    })(),
    ...(d.chatBackdropMode === 'keep' || d.chatBackdropMode === 'set' || d.chatBackdropMode === 'clear'
      ? { chatBackdropMode: d.chatBackdropMode }
      : {}),
    ...(() => {
      const cb = cleanBackdrop(d.chatBackdrop)
      return cb ? { chatBackdrop: cb } : {}
    })(),
    ...(str(d.chatPlaceStageRef).trim() ? { chatPlaceStageRef: str(d.chatPlaceStageRef).trim() } : {}),
    ...(str(d.choiceVar).trim() ? { choiceVar: str(d.choiceVar).trim() } : {}),
    ...(Array.isArray(d.selectOptions)
      ? {
          selectOptions: d.selectOptions
            .map((o, oi) => cleanSelectOption(o, oi))
            .filter((o): o is StorySelectOption => o !== null)
        }
      : {}),
    ...(typeof d.branchPerOption === 'boolean' ? { branchPerOption: d.branchPerOption } : {}),
    ...(str(d.pickKind).trim() ? { pickKind: str(d.pickKind).trim() } : {}),
    ...(Array.isArray(d.pickTags) && d.pickTags.length
      ? { pickTags: d.pickTags.map((t) => str(t).trim().toLowerCase()).filter(Boolean) }
      : {}),
    ...(Array.isArray(d.pickExclude) && d.pickExclude.length
      ? { pickExclude: d.pickExclude.map((t) => str(t).trim()).filter(Boolean) }
      : {}),
    ...(typeof d.pickLimit === 'number' && d.pickLimit > 0 ? { pickLimit: Math.floor(d.pickLimit) } : {}),
    ...(Array.isArray(d.presetSheets)
      ? { presetSheets: d.presetSheets.map((s) => String(s).trim()).filter(Boolean) }
      : {}),
    ...(Array.isArray(d.includeTags)
      ? { includeTags: d.includeTags.map((s) => String(s).trim()).filter(Boolean) }
      : {}),
    ...(Array.isArray(d.excludeSheets)
      ? { excludeSheets: d.excludeSheets.map((s) => String(s).trim()).filter(Boolean) }
      : {}),
    ...(Array.isArray(d.pinnedSheets)
      ? { pinnedSheets: d.pinnedSheets.map((s) => String(s).trim()).filter(Boolean) }
      : {}),
    ...(d.splashStyle === 'hades' || d.splashStyle === 'borderlands' || d.splashStyle === 'manga'
      ? { splashStyle: d.splashStyle as CharacterSplashStyle }
      : {}),
    ...(typeof d.epithet === 'string' ? { epithet: d.epithet } : {}),
    ...(Array.isArray(d.traitChips)
      ? { traitChips: d.traitChips.map((s) => String(s).trim()).filter(Boolean) }
      : {}),
    ...(d.comicLayout === 'split_2' ||
    d.comicLayout === 'strip_3' ||
    d.comicLayout === 'manga_4' ||
    d.comicLayout === 'splash_3' ||
    d.comicLayout === 'tall_2'
      ? { comicLayout: d.comicLayout as ComicLayoutKind }
      : {}),
    ...(Array.isArray(d.comicPanels)
      ? {
          comicPanels: d.comicPanels
            .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
            .map((p, pi): StoryComicPanel => {
              const bs = str(p.bubbleStyle)
              const bubbleStyle: ComicBubbleStyle =
                bs === 'speech' || bs === 'shout' || bs === 'thought' || bs === 'narration' || bs === 'none'
                  ? bs
                  : 'speech'
              const pSfx = cleanSfxCues(p.sfx)
              return {
                id: str(p.id).trim() || `panel_${pi + 1}`,
                ...(str(p.image).trim() ? { image: str(p.image).trim() } : {}),
                ...(str(p.speaker).trim() ? { speaker: str(p.speaker).trim() } : {}),
                ...(typeof p.text === 'string' && p.text ? { text: p.text } : {}),
                bubbleStyle,
                ...(str(p.sfxStamp).trim() ? { sfxStamp: str(p.sfxStamp).trim() } : {}),
                ...(pSfx.length ? { sfx: pSfx } : {})
              }
            })
        }
      : {}),
    ...(d.revealMode === 'sequential' || d.revealMode === 'all' ? { revealMode: d.revealMode } : {}),
    ...(d.bannerStyle === 'souls' || d.bannerStyle === 'persona' || d.bannerStyle === 'storybook'
      ? { bannerStyle: d.bannerStyle as LocationBannerStyle }
      : {}),
    ...(typeof d.stampMeta === 'string' ? { stampMeta: d.stampMeta } : {}),
    ...(typeof d.grantItemOnView === 'boolean' ? { grantItemOnView: d.grantItemOnView } : {})
  }

  // Preserve non-runtime editor presentation flags (`ui:collapsed`, `ui:settingsOpen`, `ui:settingsTab`)
  const dataRec = data as Record<string, unknown>
  for (const [k, val] of Object.entries(d)) {
    if (k.startsWith(EDITOR_KEY_PREFIX) && (typeof val === 'boolean' || typeof val === 'string')) {
      dataRec[k] = val
    }
  }

  return {
    id,
    kind,
    title,
    x: Math.round(num(v.x, idx * 320 + 80)),
    y: Math.round(num(v.y, 120)),
    ...(exposedFields?.length ? { exposedFields } : {}),
    data
  }
}

export function cleanStoryboard(raw: unknown, worldId: string, fallbackId?: string): Storyboard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const title = str(v.title).trim() || fallbackId || 'Untitled Storyboard'
  const rawId = str(v.id).trim() || fallbackId || toId(title)
  const id = toId(rawId) || rawId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'storyboard'
  const nodes = Array.isArray(v.nodes)
    ? v.nodes.map((n, i) => cleanStoryNode(n, i)).filter((n): n is StoryNode => n !== null)
    : []
  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges: StoryEdge[] = Array.isArray(v.edges)
    ? v.edges
        .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object' && !Array.isArray(e))
        .map((e, i) => ({
          id: str(e.id).trim() || `edge_${i + 1}`,
          fromNodeId: str(e.fromNodeId).trim(),
          fromPort: str(e.fromPort).trim() || 'next',
          toNodeId: str(e.toNodeId).trim(),
          ...(str(e.toPort).trim() ? { toPort: str(e.toPort).trim() } : {}),
          ...(str(e.label).trim() ? { label: str(e.label).trim() } : {})
        }))
        .filter((e) => nodeIds.has(e.fromNodeId) && nodeIds.has(e.toNodeId) && e.fromNodeId !== e.toNodeId)
    : []

  const trigObj = (v.trigger && typeof v.trigger === 'object' ? v.trigger : {}) as Record<string, unknown>
  const trigOnRaw = str(trigObj.on) as StoryboardTriggerMode
  const trigSignals = Array.isArray(trigObj.signals)
    ? trigObj.signals.map((s) => String(s).trim()).filter(Boolean)
    : []
  const trigger: StoryboardTrigger = {
    on: VALID_TRIGGERS.includes(trigOnRaw) ? trigOnRaw : 'manual',
    ...(str(trigObj.refId).trim() ? { refId: str(trigObj.refId).trim() } : {}),
    ...(trigSignals.length ? { signals: [...new Set(trigSignals)] } : {}),
    once: trigObj.once !== false
  }
  const logicRoot = nodes.find((n) => logicNodeRegistry.get(n.kind)?.isEntry)
  const entryNodeId = logicRoot ? logicRoot.id : storyboardEntryNodeId({ nodes, edges })

  const tags = Array.isArray(v.tags)
    ? v.tags.map((t) => String(t).trim()).filter(Boolean)
    : undefined
  const boardKind = v.boardKind === 'logic' ? 'logic' : v.boardKind === 'storyboard' ? 'storyboard' : undefined
  const dmCallable = v.dmCallable === true ? true : undefined
  const presentation: StoryboardPresentation | undefined =
    v.presentation === 'inline' || v.presentation === 'stage' ? v.presentation : undefined
  const VALID_INPUT_KINDS = new Set<string>(['text', 'number', 'boolean', 'art', 'actor', 'item', 'place', 'region', 'faction'])
  const inputs: StoryboardInputParam[] | undefined = Array.isArray(v.inputs)
    ? v.inputs
        .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
        .map((p) => {
          const key = str(p.key).trim()
          const rawKind = str(p.kind)
          const kind: StoryboardInputParamKind = VALID_INPUT_KINDS.has(rawKind)
            ? (rawKind as StoryboardInputParamKind)
            : 'text'
          return {
            key,
            label: str(p.label).trim() || key,
            kind,
            ...(typeof p.defaultValue === 'string' && p.defaultValue !== '' ? { defaultValue: p.defaultValue } : {})
          }
        })
        .filter((p) => Boolean(p.key))
    : undefined

  const properties = boardKind === 'logic' ? cleanGraphProperties(v.properties) : []

  const targetWorldMode: TargetWorldMode | undefined =
    v.targetWorldMode === 'running' || v.targetWorldMode === 'specific' ? v.targetWorldMode : undefined
  const targetWorldId = str(v.targetWorldId).trim() || undefined
  const rawVp = v.viewport && typeof v.viewport === 'object' && !Array.isArray(v.viewport)
    ? (v.viewport as Record<string, unknown>)
    : null
  const viewport: StoryboardViewport | undefined =
    rawVp &&
    typeof rawVp.x === 'number' &&
    Number.isFinite(rawVp.x) &&
    typeof rawVp.y === 'number' &&
    Number.isFinite(rawVp.y) &&
    typeof rawVp.zoom === 'number' &&
    Number.isFinite(rawVp.zoom) &&
    rawVp.zoom > 0
      ? {
          x: Math.round(rawVp.x * 100) / 100,
          y: Math.round(rawVp.y * 100) / 100,
          zoom: Math.max(0.1, Math.min(8, Math.round(rawVp.zoom * 1000) / 1000)),
          ...(str(rawVp.lastSelectedNodeId).trim() ? { lastSelectedNodeId: str(rawVp.lastSelectedNodeId).trim() } : {})
        }
      : undefined

  return {
    id,
    worldId: str(v.worldId).trim() || worldId,
    ...(boardKind ? { boardKind } : {}),
    ...(dmCallable ? { dmCallable } : {}),
    title,
    description: str(v.description),
    ...(tags?.length ? { tags } : {}),
    ...(presentation ? { presentation } : {}),
    ...(targetWorldMode ? { targetWorldMode } : {}),
    ...(targetWorldId ? { targetWorldId } : {}),
    ...(viewport ? { viewport } : {}),
    ...(inputs?.length ? { inputs } : {}),
    ...(properties.length ? { properties } : {}),
    trigger,
    entryNodeId,
    nodes,
    edges,
    updatedAt: num(v.updatedAt, Date.now())
  }
}
