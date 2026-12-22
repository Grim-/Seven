import { resolveParams, type ParamSchema } from '../core/params'
import type { Catalog, CheckDef, DamageTypeDef, SlotDef, StatDef, TimeDef } from '../core/catalog'
import type { ComponentDef } from '../core/registry'
import type { Template } from '../core/GameEntity'
import type { RulesetDef } from '../core/RulesetDef'

export interface GameDef {
  id: string
  name: string
  notes: string
  values: Record<string, unknown>
}

export interface CatalogData {
  stats: StatDef[]
  damageTypes: DamageTypeDef[]
  formulas: Record<string, string>
  rulesets: Record<string, RulesetDef>
  times: TimeDef[]
  checks: CheckDef[]
  slots: SlotDef[]
  templates: Record<string, Record<string, ComponentDef>>
  entities: Record<string, Record<string, Template>>
}

export interface StarterDef {
  id: string
  name: string
  notes?: string
  values: Record<string, unknown>
}

export interface DefType {
  type: string
  kind?: string
  label: string
  plural: string
  icon: string
  description: string
  params: ParamSchema
  starter: StarterDef[]
  /** Where it is listed among the definition types (lower first). */
  order: number
  /** Logic Boards can reference definitions of this type: its port type id, Value node id and Inputs subgroup. */
  port?: DefPortSpec
  /** The tags one definition of this type carries, for those that have tags (Has Tag reads them). */
  tagsOf?(catalog: Catalog, id: string): string[]
  line(def: GameDef): string
  brief?(def: GameDef, holder: StatHolder | null): { title: string; text: string }
  addTo(data: CatalogData, def: GameDef): void
}

export interface DefPortSpec {
  /** Port type id (kept stable: stored boards name it). */
  type: string
  /** Value node id (kept stable: stored boards name it). */
  node: string
  /** Subgroup id within the Logic Board `inputs` group. */
  subgroup: string
  /** Definition id a new Value node starts on, when one is expected. */
  default?: string
}

export interface StatHolder {
  value(statId: string): number
}

const types = new Map<string, DefType>()
const typeListeners = new Set<() => void>()

export function registerDefType(type: DefType): void {
  types.set(type.type, type)
  for (const fn of typeListeners) fn()
}

/** Calls `fn` whenever a definition type is registered; returns the unsubscribe. */
export function onDefTypes(fn: () => void): () => void {
  typeListeners.add(fn)
  return () => typeListeners.delete(fn)
}

export function defTypes(): DefType[] {
  return [...types.values()].sort((a, b) => a.order - b.order)
}

/** Reads a definition's `tags` list from its stored template (Buffs, Traits, Items, Classes…). */
export const templateTags =
  (type: string) =>
  (catalog: Catalog, id: string): string[] => {
    const tags = catalog.template(type, id)?.tags
    return Array.isArray(tags) ? tags.map(String).filter(Boolean) : []
  }

export function defType(type: string): DefType | null {
  return types.get(type) ?? [...types.values()].find((t) => t.kind === type) ?? null
}

export function defId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

export function cleanDef(type: DefType, raw: unknown): GameDef | null {
  const v = obj(raw)
  const name = typeof v.name === 'string' ? v.name.trim() : ''
  const id = defId(typeof v.id === 'string' && v.id ? v.id : name)
  if (!name || !id) return null
  return { id, name, notes: typeof v.notes === 'string' ? v.notes : '', values: resolveParams(type.params, obj(v.values)) }
}

export function starterDefs(type: DefType): GameDef[] {
  return type.starter.map((s) => cleanDef(type, s)).filter((d): d is GameDef => d !== null)
}

export function emptyCatalogData(): CatalogData {
  return { stats: [], damageTypes: [], formulas: {}, rulesets: {}, times: [], checks: [], slots: [], templates: {}, entities: {} }
}

export function catalogData(defs: Record<string, GameDef[]>): CatalogData {
  const data = emptyCatalogData()
  for (const type of defTypes()) for (const def of defs[type.type] ?? []) type.addTo(data, def)
  return data
}

export function splitDefRef(ref: string): { id: string } {
  const at = ref.indexOf('/')
  return { id: at < 0 ? ref : ref.slice(at + 1) }
}
