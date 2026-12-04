import { toId } from '../../ids'
import type { ZoneMoodPreset } from '../components/zone/ZoneAtmosphere'
import { cleanWorldMutations } from '../mutations'
import { STORY_NODE_BY_KIND, STORY_NODE_CATALOG } from './catalog'
import { STORYBOARD_HANDOFF_TARGETS, STORYBOARD_SEND_MODES } from './handoff'
import type {
  StageCameraMove,
  StoryBeat,
  StoryCompareOp,
  StoryDialogueLine,
  StoryEdge,
  StoryNode,
  StoryNodeData,
  StoryNodeKind,
  StoryScrollChoice,
  StoryVarOp,
  StoryVarOpKind,
  Storyboard,
  StoryboardInputParam,
  StoryboardPresentation,
  StoryboardTrigger,
  StoryboardTriggerMode
} from './types'

const VALID_KINDS = new Set<string>(STORY_NODE_CATALOG.map((c) => c.kind))
const VALID_TRIGGERS: readonly StoryboardTriggerMode[] = ['manual', 'new_save', 'enter_place', 'enter_region', 'on_flag']
const VALID_OPS = new Set<string>(['is_set', 'is_unset', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains'])
const VALID_TARGETS = new Set<string>(STORYBOARD_HANDOFF_TARGETS.map((t) => t.value))
const VALID_SEND_MODES = new Set<string>(STORYBOARD_SEND_MODES.map((m) => m.value))

const VALID_CAMERA_MOVES = new Set<string>(['none', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'drift_up'])

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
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
  const requireFlag = str(v.requireFlag).trim()
  const requireComponent = str(v.requireComponent).trim()
  const mutations = cleanWorldMutations(v.mutations)
  const outcomeText = str(v.outcomeText).trim()
  const image = str(v.image).trim()
  return {
    id,
    label,
    ...(image ? { image } : {}),
    ...(checkId ? { checkId } : {}),
    ...(dc ? { dc } : {}),
    ...(requireFlag ? { requireFlag } : {}),
    ...(requireComponent ? { requireComponent } : {}),
    ...(mutations.length ? { mutations } : {}),
    ...(outcomeText ? { outcomeText } : {})
  }
}

export function cleanStoryNode(raw: unknown, idx = 0): StoryNode | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const kindRaw = str(v.kind)
  const kind: StoryNodeKind = VALID_KINDS.has(kindRaw) ? (kindRaw as StoryNodeKind) : 'narration'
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

  const beats: StoryBeat[] | undefined = Array.isArray(d.beats)
    ? d.beats.map((raw, bi) => {
        if (typeof raw !== 'object' || raw === null) return { id: `beat_${bi + 1}`, text: String(raw ?? '') }
        const b = raw as Record<string, unknown>
        return {
          id: str(b.id).trim() || `beat_${bi + 1}`,
          text: str(b.text),
          ...(str(b.image).trim() ? { image: str(b.image).trim() } : {})
        }
      })
    : undefined

  const lines: StoryDialogueLine[] | undefined = Array.isArray(d.lines)
    ? d.lines
        .filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === 'object')
        .map((l, li) => ({
          id: str(l.id).trim() || `line_${li + 1}`,
          ...(typeof l.speakerSheet === 'string' && l.speakerSheet.trim() ? { speakerSheet: l.speakerSheet.trim() } : {}),
          ...(typeof l.speakerName === 'string' && l.speakerName.trim() ? { speakerName: l.speakerName } : {}),
          ...(typeof l.speakerImage === 'string' && l.speakerImage.trim() ? { speakerImage: l.speakerImage.trim() } : {}),
          ...(l.standeeSide === 'left' || l.standeeSide === 'center' || l.standeeSide === 'right'
            ? { standeeSide: l.standeeSide as 'left' | 'center' | 'right' }
            : {}),
          ...(typeof l.image === 'string' && l.image.trim() ? { image: l.image.trim() } : {}),
          text: str(l.text)
        }))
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

  const nodeOverrides: Record<string, Record<string, string | number | boolean>> | undefined =
    d.nodeOverrides && typeof d.nodeOverrides === 'object' && !Array.isArray(d.nodeOverrides)
      ? (() => {
          const out: Record<string, Record<string, string | number | boolean>> = {}
          for (const [childId, rawFields] of Object.entries(d.nodeOverrides as Record<string, unknown>)) {
            if (!childId.trim() || !rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) continue
            const cleanedFields: Record<string, string | number | boolean> = {}
            for (const [fk, fv] of Object.entries(rawFields as Record<string, unknown>)) {
              if (!fk.trim()) continue
              if (typeof fv === 'string' || typeof fv === 'number' || typeof fv === 'boolean') cleanedFields[fk.trim()] = fv
            }
            if (Object.keys(cleanedFields).length) out[childId.trim()] = cleanedFields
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
    ...(typeof d.durationMs === 'number' ? { durationMs: Math.max(0, Math.round(d.durationMs)) } : {}),
    ...(typeof d.caption === 'string' ? { caption: d.caption } : {}),
    ...(typeof d.text === 'string' ? { text: d.text } : {}),
    ...(beats ? { beats } : {}),
    ...(typeof d.image === 'string' && d.image.trim() ? { image: d.image.trim() } : {}),
    ...(str(d.frameImage) ? { frameImage: str(d.frameImage) } : {}),
    ...(str(d.overlayImage) ? { overlayImage: str(d.overlayImage) } : {}),
    ...(str(d.layout) ? { layout: str(d.layout) } : {}),
    ...(str(d.enterFx) ? { enterFx: str(d.enterFx) } : {}),
    ...(typeof d.enterMs === 'number' ? { enterMs: Math.max(0, Math.min(8000, Math.round(d.enterMs))) } : {}),
    ...(str(d.exitFx) ? { exitFx: str(d.exitFx) } : {}),
    ...(typeof d.exitMs === 'number' ? { exitMs: Math.max(0, Math.min(8000, Math.round(d.exitMs))) } : {}),
    ...(typeof d.letterbox === 'boolean' ? { letterbox: d.letterbox } : {}),
    ...(VALID_CAMERA_MOVES.has(str(d.cameraMove)) ? { cameraMove: str(d.cameraMove) as StageCameraMove } : {}),
    ...(typeof d.autoAdvanceMs === 'number' ? { autoAdvanceMs: Math.max(0, Math.round(d.autoAdvanceMs)) } : {}),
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
    ...(d.standeeSide === 'left' || d.standeeSide === 'center' || d.standeeSide === 'right' ? { standeeSide: d.standeeSide } : {}),
    ...(lines ? { lines } : {}),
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
    ...(d.audioAction === 'play' || d.audioAction === 'stop' ? { audioAction: d.audioAction } : {}),
    ...(typeof d.allowPresets === 'boolean' ? { allowPresets: d.allowPresets } : {}),
    ...(typeof d.allowAgentSynthesis === 'boolean' ? { allowAgentSynthesis: d.allowAgentSynthesis } : {}),
    ...(typeof d.promptPlaceholder === 'string' ? { promptPlaceholder: d.promptPlaceholder } : {}),
    ...(str(d.actorRef) ? { actorRef: str(d.actorRef) } : {}),
    ...(str(d.placeKey) ? { placeKey: str(d.placeKey) } : {}),
    ...(str(d.mapId) ? { mapId: str(d.mapId) } : {}),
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
    ...(str(d.style) ? { style: str(d.style) } : {}),
    ...(attachRefs?.length ? { attachRefs } : {}),
    ...(typeof d.directorNote === 'string' ? { directorNote: d.directorNote } : {}),
    ...(typeof d.openingPrompt === 'string' ? { openingPrompt: d.openingPrompt } : {}),
    ...(typeof d.includeChronicle === 'boolean' ? { includeChronicle: d.includeChronicle } : {}),
    ...(VALID_TARGETS.has(str(d.targetView))
      ? { targetView: str(d.targetView) as StoryNodeData['targetView'] }
      : {}),
    ...(str(d.targetWorldId) ? { targetWorldId: str(d.targetWorldId) } : {}),
    ...(VALID_SEND_MODES.has(str(d.handoffSendMode))
      ? { handoffSendMode: str(d.handoffSendMode) as StoryNodeData['handoffSendMode'] }
      : {}),
    ...(typeof d.newSession === 'boolean' ? { newSession: d.newSession } : {})
  }

  const exposedFields = Array.isArray(v.exposedFields)
    ? [...new Set(v.exposedFields.map((x) => String(x).trim()).filter(Boolean))]
    : undefined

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
          ...(str(e.label).trim() ? { label: str(e.label).trim() } : {})
        }))
        .filter((e) => nodeIds.has(e.fromNodeId) && nodeIds.has(e.toNodeId) && e.fromNodeId !== e.toNodeId)
    : []

  const trigObj = (v.trigger && typeof v.trigger === 'object' ? v.trigger : {}) as Record<string, unknown>
  const trigOnRaw = str(trigObj.on) as StoryboardTriggerMode
  const trigger: StoryboardTrigger = {
    on: VALID_TRIGGERS.includes(trigOnRaw) ? trigOnRaw : 'manual',
    ...(str(trigObj.refId).trim() ? { refId: str(trigObj.refId).trim() } : {}),
    once: trigObj.once !== false
  }
  const entryRaw = str(v.entryNodeId).trim()
  const entryNodeId = nodeIds.has(entryRaw) ? entryRaw : (nodes[0]?.id ?? '')

  const tags = Array.isArray(v.tags)
    ? v.tags.map((t) => String(t).trim()).filter(Boolean)
    : undefined
  const presentation: StoryboardPresentation | undefined =
    v.presentation === 'inline' || v.presentation === 'stage' ? v.presentation : undefined
  const inputs: StoryboardInputParam[] | undefined = Array.isArray(v.inputs)
    ? v.inputs
        .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
        .map((p) => {
          const key = str(p.key).trim()
          const rawKind = str(p.kind)
          const kind: StoryboardInputParam['kind'] =
            rawKind === 'number' || rawKind === 'boolean' || rawKind === 'art' ? rawKind : 'text'
          return {
            key,
            label: str(p.label).trim() || key,
            kind,
            ...(typeof p.defaultValue === 'string' && p.defaultValue !== '' ? { defaultValue: p.defaultValue } : {})
          }
        })
        .filter((p) => Boolean(p.key))
    : undefined

  return {
    id,
    worldId: str(v.worldId).trim() || worldId,
    title,
    description: str(v.description),
    ...(tags?.length ? { tags } : {}),
    ...(presentation ? { presentation } : {}),
    ...(inputs?.length ? { inputs } : {}),
    trigger,
    entryNodeId,
    nodes,
    edges,
    updatedAt: num(v.updatedAt, Date.now())
  }
}
