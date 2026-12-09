import { Equipment, Inventory, Item, Progression, recordHealth, recordStat, resourcesOf } from '../components'
import { GameEntity, type Catalog, type EntityRecord } from '../core'
import type { StoryVarOpKind } from './types'

export function actorHasComponentOrItem(
  game: EntityRecord | null,
  catalog: Catalog | null,
  compType?: string,
  itemId?: string
): boolean {
  if (!compType && !itemId) return true
  if (!game) return false
  const hasComp = !compType || game.comps.some((c) => c.type === compType)
  if (!catalog) return hasComp && !itemId
  const ent = GameEntity.fromRecord(game, catalog)
  const bag = ent.comp(Inventory)?.items ?? []
  const worn = ent.comp(Equipment)?.comps ?? []
  const allItems = [...bag, ...worn]
  const compOk = !compType || hasComp || allItems.some((item) => item.comps.some((c) => c.type === compType))
  const itemOk = !itemId || allItems.some((item) => item instanceof Item && item.id === itemId)
  return compOk && itemOk
}

const STAT_READERS = new Map<string, (game: EntityRecord, catalog: Catalog) => number>([
  [
    'hp_pct',
    (game, catalog) => {
      const hp = recordHealth(game, catalog)
      return hp ? Math.round((hp.cur / Math.max(1, hp.max)) * 100) : 0
    }
  ],
  ['gold', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Inventory)?.gold ?? 0],
  ['level', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Progression)?.level ?? 1],
  ['xp', (game, catalog) => GameEntity.fromRecord(game, catalog).comp(Progression)?.xp ?? 0]
])

export function readActorStat(game: EntityRecord | null, catalog: Catalog | null, statKey: string): number {
  const key = statKey.trim()
  if (!key || !game || !catalog) return 0
  const builtin = STAT_READERS.get(key)
  if (builtin) return builtin(game, catalog)
  const ent = GameEntity.fromRecord(game, catalog)
  const res = resourcesOf(ent).find((r) => r.stat === key || r.label.toLowerCase() === key.toLowerCase())
  if (res) return res.current
  return recordStat(game, catalog, key) ?? 0
}

type VarOpFn = (
  copy: Record<string, string | number | boolean>,
  key: string,
  rawValue: string
) => string | number | boolean | null

const parseScalar = (rawValue: string): string | number | boolean => {
  const trimmed = rawValue.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed !== '' && Number.isFinite(Number(trimmed))) return Number(trimmed)
  return trimmed
}

const VAR_OPS = new Map<string, VarOpFn>([
  [
    'clear',
    (copy, key) => {
      delete copy[key]
      return null
    }
  ],
  [
    'toggle',
    (copy, key) => {
      const toggled = !Boolean(copy[key])
      copy[key] = toggled
      return toggled
    }
  ],
  [
    'add',
    (copy, key, raw) => {
      const result = (Number(copy[key]) || 0) + (Number(raw) || 0)
      copy[key] = result
      return result
    }
  ],
  [
    'sub',
    (copy, key, raw) => {
      const result = (Number(copy[key]) || 0) - (Number(raw) || 0)
      copy[key] = result
      return result
    }
  ],
  [
    'set',
    (copy, key, raw) => {
      const parsed = parseScalar(raw)
      copy[key] = parsed
      return parsed
    }
  ]
])

export function applyVarOperation(
  prev: Record<string, string | number | boolean>,
  varName: string,
  varOp: StoryVarOpKind | undefined,
  rawValue: string
): { next: Record<string, string | number | boolean>; writtenValue: string | number | boolean | null } {
  const copy = { ...prev }
  const fn = VAR_OPS.get(varOp ?? 'set') ?? VAR_OPS.get('set')!
  const writtenValue = fn(copy, varName, rawValue)
  return { next: copy, writtenValue }
}
