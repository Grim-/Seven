import { cleanComponents, type ComponentDef } from '@shared/game/core'
import { evaluateHeadlessGraph } from '@shared/game/headlessGraph'
import { cleanStoryboard, type Storyboard } from '@shared/game/storyboards'
import { toId } from '@shared/ids'

/** A Trigger Action as it was stored in the retired `triggerActions.json`; read only to convert it into a Storyboard. */
export interface StoredTriggerAction {
  id: string
  name: string
  description: string
  effects: ComponentDef[]
  graph?: Storyboard | null
  tags: string[]
  actionType?: string
  params?: Record<string, unknown>
}

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** The oldest Trigger Actions held one `actionType` and its params instead of pieces; each reads into the pieces it meant. */
const OLD_ACTION_TYPES: Readonly<Record<string, (p: Record<string, unknown>) => ComponentDef[]>> = {
  give_item: (p) => [{ type: 'action.giveItem', item: String(p.itemId ?? ''), count: String(num(p.count, 1)), gold: String(num(p.gold, 0)) }],
  modify_health: (p) =>
    num(p.amount, 0) >= 0
      ? [{ type: 'action.heal', amount: String(num(p.amount, 0)) }]
      : [{ type: 'action.damage', amount: String(-num(p.amount, 0)), damageType: String(p.damageType ?? '') }],
  rest_party: (p) => [{ type: 'action.heal', amount: String(num(p.healAmount, 50)) }],
  remove_item: (p) => [{ type: 'action.takeItem', item: String(p.itemId ?? ''), count: String(num(p.count, 1)) }],
  change_map: (p) => [{ type: 'world.changeMap', map: String(p.map ?? ''), place: String(p.place ?? '') }],
  change_world: (p) => [{ type: 'world.changeWorld', world: String(p.world ?? ''), map: String(p.map ?? '') }],
  play_cue: (p) => [{ type: 'world.cue', message: String(p.message ?? ''), sound: String(p.sound ?? '') }],
  open_shop: (p) => [{ type: 'world.openShop', title: String(p.shopTitle ?? 'Shop'), table: String(p.lootTableId ?? '') }],
  recruit_party: (p) => [{ type: 'world.recruit', sheet: String(p.sheet ?? '') }],
  reset_spawner: (p) => [{ type: 'world.resetSpawner', spawner: String(p.spawnerId ?? '') }],
  roll_loot_table: (p) => [{ type: 'world.rollLoot', table: String(p.tableId ?? '') }],
  script_call: (p) => [{ type: 'world.runScript', script: String(p.scriptId ?? '') }],
  set_flag: (p) => [{ type: 'world.setFlag', flag: String(p.flag ?? ''), value: p.operation === 'clear' ? '' : String(p.value ?? 'true'), scope: 'world' }],
  spawn_creature: (p) => [{ type: 'world.spawn', creature: String(p.creatureTemplate ?? ''), faction: String(p.factionId ?? '') }],
  start_combat: () => [{ type: 'world.startCombat', creature: '' }]
}

/** The pieces a stored Trigger Action ran: its graph's, its own, or those its old action type meant. */
export function triggerActionEffects(a: StoredTriggerAction): ComponentDef[] {
  if (a.graph && a.graph.nodes.length > 0) return evaluateHeadlessGraph(a.graph).effects
  if (a.effects.length || !a.actionType) return a.effects
  return Object.hasOwn(OLD_ACTION_TYPES, a.actionType) ? OLD_ACTION_TYPES[a.actionType](a.params ?? {}) : []
}

export function cleanStoredTriggerAction(raw: unknown): StoredTriggerAction | null {
  const v = obj(raw)
  const name = str(v.name).trim()
  if (!name) return null
  const id = (str(v.id) && toId(str(v.id))) || toId(name)
  const tags = Array.isArray(v.tags) ? v.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => toId(t)) : []
  const effects = cleanComponents(v.effects)
  const graph = v.graph ? cleanStoryboard(v.graph, '', `tg_${id}`) : null
  const old = !effects.length && !graph && str(v.actionType).trim() ? { actionType: str(v.actionType).trim(), params: obj(v.params) } : {}
  return { id, name, description: str(v.description), effects, ...(graph ? { graph } : {}), tags, ...old }
}
