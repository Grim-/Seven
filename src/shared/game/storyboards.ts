import { toId } from '../ids'
import type { ZoneMoodPreset } from './components/zone/ZoneAtmosphere'
import { cleanWorldMutations, type WorldMutation } from './mutations'

export type StoryboardTriggerMode = 'manual' | 'new_save' | 'enter_place' | 'enter_region' | 'on_flag'

export interface StoryboardTrigger {
  on: StoryboardTriggerMode
  refId?: string
  once?: boolean
}

export interface StoryScrollChoice {
  id: string
  label: string
  /** Optional check ID rolled via `dndChecks` / catalog checks (creates separate `pass` and `fail` output ports!). */
  checkId?: string
  dc?: number
  /** Optional story flag that must be truthy for this choice to appear. */
  requireFlag?: string
  /** Optional ECS component type the player (or a carried item) must possess to unlock this choice. */
  requireComponent?: string
  /** Optional atomic mutations fired immediately when picking this choice (or passing its check). */
  mutations?: WorldMutation[]
  /** Optional text shown inline if this choice ends without a connected next node. */
  outcomeText?: string
}

export type StoryNodeKind =
  | 'curtain'
  | 'narration'
  | 'story_scroll'
  | 'character_setup'
  | 'move_actor'
  | 'dialogue'
  | 'meta_event'
  | 'world_mutation'
  | 'atmosphere'
  | 'branch'

export interface StoryNodeData {
  // curtain
  curtainMode?: 'fade_black' | 'fade_in' | 'hold'
  durationMs?: number
  caption?: string
  // narration & story_scroll
  text?: string
  image?: string
  moodPreset?: ZoneMoodPreset
  ambientTrack?: string
  // story_scroll (Pathfinder: WOTR illustrated choice scroll)
  subtitle?: string
  choices?: StoryScrollChoice[]
  allowDmImprov?: boolean
  // character_setup
  allowPresets?: boolean
  allowAgentSynthesis?: boolean
  promptPlaceholder?: string
  // move_actor
  actorRef?: string
  placeKey?: string
  mapId?: string
  targetX?: number
  targetY?: number
  // dialogue
  speakerRef?: string
  openingLine?: string
  handoffToDm?: boolean
  // meta_event
  eventId?: string
  autoBegin?: boolean
  // world_mutation
  mutations?: WorldMutation[]
  // atmosphere
  weather?: string
  moodStrength?: number
  clockAdvanceMinutes?: number
  // branch
  flag?: string
  expected?: string
}

export interface StoryNode {
  id: string
  kind: StoryNodeKind
  title: string
  x: number
  y: number
  data: StoryNodeData
}

export interface StoryEdge {
  id: string
  fromNodeId: string
  fromPort: string
  toNodeId: string
  label?: string
}

export interface Storyboard {
  id: string
  worldId: string
  title: string
  description: string
  trigger: StoryboardTrigger
  entryNodeId: string
  nodes: StoryNode[]
  edges: StoryEdge[]
  updatedAt: number
}

export interface StoryPortSpec {
  id: string
  label: string
  tone: 'default' | 'ok' | 'alert' | 'accent' | 'cyan'
}

/**
 * Computes the typed output port sockets for any StoryNode.
 * Shared identically by the reusable Node Graph Editor AND the Play View Storyboard Runner!
 */
export function storyNodeOutputPorts(node: StoryNode): StoryPortSpec[] {
  if (node.kind === 'branch') {
    return [
      { id: 'true', label: 'True', tone: 'ok' },
      { id: 'false', label: 'False', tone: 'alert' }
    ]
  }
  if (node.kind === 'story_scroll') {
    const choices = node.data.choices ?? []
    if (!choices.length) return [{ id: 'next', label: 'Continue', tone: 'accent' }]
    const ports: StoryPortSpec[] = []
    choices.forEach((c, idx) => {
      const short = c.label.trim().slice(0, 22) || `Choice ${idx + 1}`
      if (c.checkId && (c.dc ?? 0) > 0) {
        ports.push({ id: `choice:${c.id}:pass`, label: `${short} · Pass`, tone: 'ok' })
        ports.push({ id: `choice:${c.id}:fail`, label: `${short} · Fail`, tone: 'alert' })
      } else {
        ports.push({ id: `choice:${c.id}`, label: short, tone: 'accent' })
      }
    })
    return ports
  }
  if (node.kind === 'meta_event') {
    return [{ id: 'next', label: 'After Scene', tone: 'cyan' }]
  }
  return [{ id: 'next', label: 'Next', tone: 'default' }]
}

export function nextNodeForPort(board: Storyboard, fromNodeId: string, fromPort: string): StoryNode | null {
  const edge = board.edges.find((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort)
  if (!edge) return null
  return board.nodes.find((n) => n.id === edge.toNodeId) ?? null
}

const VALID_KINDS: readonly StoryNodeKind[] = [
  'curtain',
  'narration',
  'story_scroll',
  'character_setup',
  'move_actor',
  'dialogue',
  'meta_event',
  'world_mutation',
  'atmosphere',
  'branch'
]

const VALID_TRIGGERS: readonly StoryboardTriggerMode[] = ['manual', 'new_save', 'enter_place', 'enter_region', 'on_flag']

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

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
  return {
    id,
    label,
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
  const kindRaw = str(v.kind) as StoryNodeKind
  const kind: StoryNodeKind = VALID_KINDS.includes(kindRaw) ? kindRaw : 'narration'
  const id = str(v.id).trim() || `node_${idx + 1}`
  const title = str(v.title).trim() || kind.replace(/_/g, ' ')
  const d = (v.data && typeof v.data === 'object' && !Array.isArray(v.data) ? v.data : {}) as Record<string, unknown>
  const choices = Array.isArray(d.choices)
    ? d.choices.map((c, ci) => cleanChoice(c, ci)).filter((c): c is StoryScrollChoice => c !== null)
    : undefined
  const mutations = d.mutations ? cleanWorldMutations(d.mutations) : undefined

  const data: StoryNodeData = {
    ...(str(d.curtainMode) ? { curtainMode: str(d.curtainMode) as StoryNodeData['curtainMode'] } : {}),
    ...(typeof d.durationMs === 'number' ? { durationMs: Math.max(0, Math.round(d.durationMs)) } : {}),
    ...(typeof d.caption === 'string' ? { caption: d.caption } : {}),
    ...(typeof d.text === 'string' ? { text: d.text } : {}),
    ...(typeof d.image === 'string' && d.image.trim() ? { image: d.image.trim() } : {}),
    ...(str(d.moodPreset) ? { moodPreset: str(d.moodPreset) as ZoneMoodPreset } : {}),
    ...(str(d.ambientTrack) ? { ambientTrack: str(d.ambientTrack) } : {}),
    ...(typeof d.subtitle === 'string' ? { subtitle: d.subtitle } : {}),
    ...(choices ? { choices } : {}),
    ...(typeof d.allowDmImprov === 'boolean' ? { allowDmImprov: d.allowDmImprov } : {}),
    ...(typeof d.allowPresets === 'boolean' ? { allowPresets: d.allowPresets } : {}),
    ...(typeof d.allowAgentSynthesis === 'boolean' ? { allowAgentSynthesis: d.allowAgentSynthesis } : {}),
    ...(typeof d.promptPlaceholder === 'string' ? { promptPlaceholder: d.promptPlaceholder } : {}),
    ...(str(d.actorRef) ? { actorRef: str(d.actorRef) } : {}),
    ...(str(d.placeKey) ? { placeKey: str(d.placeKey) } : {}),
    ...(str(d.mapId) ? { mapId: str(d.mapId) } : {}),
    ...(typeof d.targetX === 'number' ? { targetX: d.targetX } : {}),
    ...(typeof d.targetY === 'number' ? { targetY: d.targetY } : {}),
    ...(str(d.speakerRef) ? { speakerRef: str(d.speakerRef) } : {}),
    ...(typeof d.openingLine === 'string' ? { openingLine: d.openingLine } : {}),
    ...(typeof d.handoffToDm === 'boolean' ? { handoffToDm: d.handoffToDm } : {}),
    ...(str(d.eventId) ? { eventId: str(d.eventId) } : {}),
    ...(typeof d.autoBegin === 'boolean' ? { autoBegin: d.autoBegin } : {}),
    ...(mutations?.length ? { mutations } : {}),
    ...(str(d.weather) ? { weather: str(d.weather) } : {}),
    ...(typeof d.moodStrength === 'number' ? { moodStrength: d.moodStrength } : {}),
    ...(typeof d.clockAdvanceMinutes === 'number' ? { clockAdvanceMinutes: Math.max(0, Math.round(d.clockAdvanceMinutes)) } : {}),
    ...(str(d.flag) ? { flag: str(d.flag) } : {}),
    ...(typeof d.expected === 'string' ? { expected: d.expected } : {})
  }

  return {
    id,
    kind,
    title,
    x: Math.round(num(v.x, idx * 320 + 80)),
    y: Math.round(num(v.y, 120)),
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

  return {
    id,
    worldId: str(v.worldId).trim() || worldId,
    title,
    description: str(v.description),
    trigger,
    entryNodeId,
    nodes,
    edges,
    updatedAt: num(v.updatedAt, Date.now())
  }
}

export function starterOpeningStoryboard(worldId: string, id = 'opening_awakening'): Storyboard {
  return {
    id,
    worldId,
    title: 'Opening: Awakening',
    description: 'Fade from black, wake into the world, choose or synthesize your character, and begin the opening scene.',
    trigger: { on: 'new_save', once: true },
    entryNodeId: 'curtain_start',
    nodes: [
      {
        id: 'curtain_start',
        kind: 'curtain',
        title: 'Fade From Black',
        x: 60,
        y: 140,
        data: { curtainMode: 'fade_black', durationMs: 900, caption: 'Sunlight breaks across your closed eyelids…' }
      },
      {
        id: 'narration_wake',
        kind: 'narration',
        title: 'First Light',
        x: 380,
        y: 140,
        data: {
          text: 'You wake slowly, eyes blurring against morning light. Distant voices murmur beyond the doorway, and the scent of woodsmoke lingers in the air.',
          moodPreset: 'hearth'
        }
      },
      {
        id: 'char_setup',
        kind: 'character_setup',
        title: 'Who Are You?',
        x: 700,
        y: 140,
        data: {
          allowPresets: true,
          allowAgentSynthesis: true,
          promptPlaceholder: 'Describe who you are, what you carry, or how you ended up here…'
        }
      },
      {
        id: 'opening_scroll',
        kind: 'story_scroll',
        title: 'First Steps',
        x: 1040,
        y: 140,
        data: {
          subtitle: 'Prologue',
          text: 'Before you step outside, a worn pack rests beside the cot and voices rise from the yard below.',
          allowDmImprov: true,
          choices: [
            { id: 'c_listen', label: 'Listen at the door', checkId: 'perception', dc: 12, outcomeText: 'You catch hurried whispers about a dispute at the square.' },
            { id: 'c_step_out', label: 'Step straight outside', outcomeText: 'You shoulder your pack and push open the door.' }
          ]
        }
      }
    ],
    edges: [
      { id: 'e1', fromNodeId: 'curtain_start', fromPort: 'next', toNodeId: 'narration_wake' },
      { id: 'e2', fromNodeId: 'narration_wake', fromPort: 'next', toNodeId: 'char_setup' },
      { id: 'e3', fromNodeId: 'char_setup', fromPort: 'next', toNodeId: 'opening_scroll' }
    ],
    updatedAt: Date.now()
  }
}
