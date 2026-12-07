import { toId } from '../ids'
import { cleanComponents } from './core/params'
import { effectToStoryNode } from './storyboardConverters'
import type { Storyboard, StoryEdge, StoryNode, StoryScrollChoice } from './storyboards'

export interface LegacyRawTrigger {
  id: string
  name: string
  type: string
  values: Record<string, unknown>
}

export const LEGACY_TRIGGER_TYPES = new Set<string>([
  'note',
  'play',
  'give_item',
  'change_map',
  'change_world',
  'check',
  'rolled',
  'shop',
  'effects'
])

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v.trim() : fallback)
const num = (v: unknown, fallback: number): number => (Number.isFinite(Number(v)) ? Number(v) : fallback)

function makeBoard(
  raw: LegacyRawTrigger,
  worldId: string,
  nodes: StoryNode[],
  edges: StoryEdge[],
  opts: { presentation?: 'inline' | 'stage' | 'background'; description?: string } = {}
): Storyboard {
  return {
    id: `trig_${toId(raw.id || raw.name) || 'converted'}`,
    worldId,
    title: raw.name || 'Trigger',
    description: opts.description ?? '',
    ...(opts.presentation ? { presentation: opts.presentation } : {}),
    trigger: { on: 'manual', once: false },
    entryNodeId: nodes[0]?.id ?? '',
    nodes,
    edges,
    updatedAt: Date.now()
  }
}

function edge(fromNodeId: string, fromPort: string, toNodeId: string, idx: number): StoryEdge {
  return { id: `e_${idx}`, fromNodeId, fromPort, toNodeId }
}

function mapNote(raw: LegacyRawTrigger, worldId: string): Storyboard {
  return makeBoard(
    raw,
    worldId,
    [{ id: 'note_1', kind: 'scene_line', title: raw.name || 'Note', x: 120, y: 140, data: { text: str(raw.values.text), lines: [{ id: 'l_1', text: str(raw.values.text) }] } }],
    [],
    { presentation: 'inline' }
  )
}

function mapGiveItem(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const itemId = str(raw.values.item)
  const quantity = Math.max(1, Math.round(num(raw.values.count, 1)))
  const gold = Math.max(0, Math.round(num(raw.values.gold, 0)))
  const text = str(raw.values.text)
  const nodes: StoryNode[] = [
    {
      id: 'grant_1',
      kind: 'grant_reward',
      title: raw.name || 'Find Items',
      x: 120,
      y: 140,
      data: { itemId, quantity, gold }
    }
  ]
  const edges: StoryEdge[] = []
  if (text) {
    nodes.push({ id: 'note_1', kind: 'scene_line', title: raw.name || 'Found', x: 440, y: 140, data: { text, lines: [{ id: 'l_1', text }] } })
    edges.push(edge('grant_1', 'next', 'note_1', 1))
  }
  return makeBoard(raw, worldId, nodes, edges, { presentation: text ? 'inline' : 'background' })
}

function mapChangeMap(raw: LegacyRawTrigger, worldId: string): Storyboard {
  return makeBoard(
    raw,
    worldId,
    [
      {
        id: 'portal_1',
        kind: 'travel_map',
        title: raw.name || 'Travel',
        x: 120,
        y: 140,
        data: { mapId: str(raw.values.map), placeKey: str(raw.values.place), travelMinutes: 0 }
      }
    ],
    [],
    { presentation: 'background' }
  )
}

function mapChangeWorld(raw: LegacyRawTrigger, worldId: string): Storyboard {
  return makeBoard(
    raw,
    worldId,
    [
      {
        id: 'portal_1',
        kind: 'travel_map',
        title: raw.name || 'Cross World',
        x: 120,
        y: 140,
        data: { targetWorldId: str(raw.values.world), mapId: str(raw.values.map), placeKey: str(raw.values.place) }
      }
    ],
    [],
    { presentation: 'background' }
  )
}

function mapCheck(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const v = raw.values
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []
  const againstMode = str(v.against) === 'creature' ? 'creature' : 'dc'

  nodes.push({
    id: 'chk_1',
    kind: 'skill_check',
    title: str(v.question) || raw.name || 'Skill Check',
    x: 80,
    y: 160,
    data: {
      text: str(v.question) || raw.name || 'Make a check.',
      checkId: str(v.check),
      againstMode,
      dc: num(v.dc, 12),
      hideDc: v.hideDc === true,
      creatureId: str(v.creature),
      creatureCheckId: str(v.creatureCheck),
      passNote: str(v.pass),
      failNote: str(v.fail)
    }
  })

  // Chain pass consequences (flag -> reward -> narration)
  let passPrev: { id: string; port: string } = { id: 'chk_1', port: 'pass' }
  let passX = 420
  const passFlag = str(v.passFlag)
  if (passFlag) {
    nodes.push({
      id: 'pass_flag',
      kind: 'set_var',
      title: `Set ${passFlag}`,
      x: passX,
      y: 60,
      data: { varOps: [{ varName: passFlag, varOp: 'set', varValue: 'true' }] }
    })
    edges.push(edge(passPrev.id, passPrev.port, 'pass_flag', edges.length + 1))
    passPrev = { id: 'pass_flag', port: 'next' }
    passX += 320
  }
  const passItem = str(v.passItem)
  const passGold = Math.max(0, Math.round(num(v.passGold, 0)))
  if (passItem || passGold > 0) {
    nodes.push({
      id: 'pass_reward',
      kind: 'grant_reward',
      title: 'Pass Reward',
      x: passX,
      y: 60,
      data: { itemId: passItem, quantity: Math.max(1, Math.round(num(v.passCount, 1))), gold: passGold }
    })
    edges.push(edge(passPrev.id, passPrev.port, 'pass_reward', edges.length + 1))
    passPrev = { id: 'pass_reward', port: 'next' }
    passX += 320
  }
  const passText = str(v.pass)
  if (passText) {
    nodes.push({ id: 'pass_note', kind: 'scene_line', title: 'Passed', x: passX, y: 60, data: { text: passText, lines: [{ id: 'l_1', text: passText }] } })
    edges.push(edge(passPrev.id, passPrev.port, 'pass_note', edges.length + 1))
  }

  // Chain fail consequences (flag -> narration)
  let failPrev: { id: string; port: string } = { id: 'chk_1', port: 'fail' }
  let failX = 420
  const failFlag = str(v.failFlag)
  if (failFlag) {
    nodes.push({
      id: 'fail_flag',
      kind: 'set_var',
      title: `Set ${failFlag}`,
      x: failX,
      y: 280,
      data: { varOps: [{ varName: failFlag, varOp: 'set', varValue: 'true' }] }
    })
    edges.push(edge(failPrev.id, failPrev.port, 'fail_flag', edges.length + 1))
    failPrev = { id: 'fail_flag', port: 'next' }
    failX += 320
  }
  const failText = str(v.fail)
  if (failText) {
    nodes.push({ id: 'fail_note', kind: 'scene_line', title: 'Failed', x: failX, y: 280, data: { text: failText, lines: [{ id: 'l_1', text: failText }] } })
    edges.push(edge(failPrev.id, failPrev.port, 'fail_note', edges.length + 1))
  }

  return makeBoard(raw, worldId, nodes, edges, { presentation: 'inline' })
}

function mapRolled(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const rawOptions = Array.isArray(raw.values.options)
    ? raw.values.options.map((x) => str(x)).filter(Boolean)
    : []
  const count = Math.max(2, rawOptions.length || num(raw.values.die, 6))
  const nodes: StoryNode[] = [
    {
      id: 'roll_1',
      kind: 'random_branch',
      title: str(raw.values.question) || raw.name || 'Roll Outcome',
      x: 80,
      y: 160,
      data: { branchCount: count }
    }
  ]
  const edges: StoryEdge[] = []
  for (let i = 0; i < count; i++) {
    const label = rawOptions[i] || `Roll ${i + 1}`
    const nodeId = `face_${i + 1}`
    nodes.push({ id: nodeId, kind: 'scene_line', title: `Face ${i + 1}`, x: 420, y: 40 + i * 140, data: { text: label, lines: [{ id: 'l_1', text: label }] } })
    edges.push(edge('roll_1', `branch_${i + 1}`, nodeId, edges.length + 1))
  }
  return makeBoard(raw, worldId, nodes, edges, { presentation: 'inline' })
}

function mapShop(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const shopStock = Array.isArray(raw.values.stock)
    ? raw.values.stock.map((x) => str(x)).filter(Boolean)
    : []
  return makeBoard(
    raw,
    worldId,
    [
      {
        id: 'shop_1',
        kind: 'open_shop',
        title: raw.name || 'Shop',
        x: 120,
        y: 140,
        data: {
          shopStock,
          shopTableId: '',
          buyRate: Math.max(0, num(raw.values.buyRate, 1)),
          sellRate: Math.max(0, num(raw.values.sellRate, 0.5)),
          text: str(raw.values.text)
        }
      }
    ],
    [],
    { presentation: 'background' }
  )
}

function mapEffects(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const defs = cleanComponents(raw.values.effects)
  const nodes: StoryNode[] = []
  const edges: StoryEdge[] = []
  defs.forEach((def, idx) => {
    const id = `eff_${idx + 1}`
    nodes.push(effectToStoryNode(def, id, 80 + idx * 320, 140))
    if (idx > 0) edges.push(edge(`eff_${idx}`, 'next', id, edges.length + 1))
  })
  if (!nodes.length) {
    nodes.push({ id: 'eff_1', kind: 'chronicle_note', title: raw.name || 'Trigger', x: 120, y: 140, data: { text: raw.name || 'Trigger fired.' } })
  }
  return makeBoard(raw, worldId, nodes, edges, { presentation: 'background' })
}

function parsePlayLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
}

function mapPlay(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const lines = [...parsePlayLines(str(raw.values.actions)), ...parsePlayLines(str(raw.values.decisions))]
  const choices: StoryScrollChoice[] = lines.map((line, i) => ({
    id: `c_${i + 1}`,
    label: line.slice(0, 80),
    outcomeText: line
  }))
  const nodes: StoryNode[] = [
    {
      id: 'scroll_1',
      kind: 'story_scroll',
      title: raw.name || 'Choices',
      x: 120,
      y: 140,
      data: {
        text: raw.name || 'Choose what to do.',
        allowDmImprov: true,
        choices: choices.length ? choices : [{ id: 'c_1', label: 'Investigate' }]
      }
    }
  ]
  return makeBoard(raw, worldId, nodes, [], { presentation: 'inline' })
}

type LegacyTriggerMapper = (raw: LegacyRawTrigger, worldId: string) => Storyboard

const LEGACY_TRIGGER_MAPPERS: Record<string, LegacyTriggerMapper> = {
  note: mapNote,
  play: mapPlay,
  give_item: mapGiveItem,
  change_map: mapChangeMap,
  change_world: mapChangeWorld,
  check: mapCheck,
  rolled: mapRolled,
  shop: mapShop,
  effects: mapEffects
}

export function convertLegacyTriggerToStoryboard(raw: LegacyRawTrigger, worldId: string): Storyboard {
  const mapper = LEGACY_TRIGGER_MAPPERS[raw.type]
  return mapper ? mapper(raw, worldId) : mapNote(raw, worldId)
}
