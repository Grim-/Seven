import { Buffs } from '../components/Buffs'
import { Body } from '../components/Body'
import { Equipment, Inventory, Item } from '../components/Inventory'
import { Progression } from '../components/progression/Progression'
import { entityHasTag } from '../components/Tags'
import { Traits } from '../components/Traits'
import { registerCondition, test, type ConditionContext, type ConditionDef, type ConditionScope, type GameEntity, type ParamSpec } from '../core'
import { BUFF_TEMPLATES, CLASS_TEMPLATES, ITEM_TEMPLATES, TRAIT_TEMPLATES } from '../templateKinds'
import { registeredConditionKind, registeredConditionKinds, type ConditionKindMeta } from './conditionKinds'
import './scoped'

export type { ConditionKindMeta } from './conditionKinds'

/** A condition field naming a game definition of this template kind. */
const named = (templateKind: string, description: string): ParamSpec => ({ kind: 'template', templateKind, default: '', description })

/** A limit that may be left empty. */
const limit = (label: string, description: string, ends: { min?: number; max?: number } = {}): ParamSpec => ({ kind: 'number', label, default: '', description, ...ends })

const KINDS = [
  { kind: 'level', label: 'Level', description: 'Character or class minimum/maximum level.', icon: 'Award' },
  { kind: 'class', label: 'Has Class', description: 'Requires an owned class (optionally active and minimum level).', icon: 'Crown' },
  { kind: 'tag', label: 'Has Tag', description: 'Checks entity, active trait, class, or buff tags.', icon: 'Type' },
  { kind: 'trait', label: 'Has Trait', description: 'Checks whether a trait is present and active.', icon: 'Sparkles' },
  { kind: 'healthPct', label: 'Health %', description: 'Checks current health percentage range.', icon: 'Activity' },
  { kind: 'stat', label: 'Stat Check', description: 'Compares a stat value against a threshold.', icon: 'Activity' },
  { kind: 'hasBuff', label: 'Has Buff', description: 'Checks for a buff by template id or tag.', icon: 'WandSparkles' },
  { kind: 'hasItem', label: 'Has Item', description: 'Checks inventory or equipped gear.', icon: 'Boxes' },
  { kind: 'storyFlag', label: 'Story Flag', description: 'Checks a campaign/story state flag or signal payload key.', icon: 'Variable', asks: 'world' },
  { kind: 'is', label: 'Signal Field', description: 'Checks a signal payload field equality.', icon: 'CircleQuestionMark', asks: 'signal' },
  { kind: 'chance', label: 'Chance %', description: 'Deterministic seeded percent chance (0–100).', icon: 'Percent', asks: 'world' },
  { kind: 'all', label: 'All Of', description: 'Nested group where every child condition must pass.' },
  { kind: 'any', label: 'Any Of', description: 'Nested group where at least one child condition passes.' },
  { kind: 'not', label: 'Not', description: 'Inverts a child condition.' }
] as const

export type ConditionKind = (typeof KINDS)[number]['kind']
export type ConditionGroupKind = 'all' | 'any' | 'not'
export type ConditionLeafKind = Exclude<ConditionKind, ConditionGroupKind>

const REGISTERED: ConditionKindMeta[] = registeredConditionKinds().map(({ kind, label, description, icon, asks }) => ({ kind, label, description, icon, asks }))

export const CONDITION_KINDS: ConditionKindMeta[] = [...KINDS.slice(0, -3), ...REGISTERED, ...KINDS.slice(-3)]

export const CONDITION_LEAF_KINDS: readonly ConditionLeafKind[] = KINDS.map((k) => k.kind).filter(
  (k): k is ConditionLeafKind => k !== 'all' && k !== 'any' && k !== 'not'
)

const CONDITION_DEFAULTS: Record<string, () => ConditionDef> = {
  level: () => ({ type: 'level', min: 1 }),
  class: () => ({ type: 'class', id: '', minLevel: 1, activeOnly: true }),
  tag: () => ({ type: 'tag', tag: '' }),
  trait: () => ({ type: 'trait', id: '', activeOnly: true }),
  healthPct: () => ({ type: 'healthPct', max: 50 }),
  stat: () => ({ type: 'stat', stat: '', min: 10 }),
  hasBuff: () => ({ type: 'hasBuff', id: '', tag: '' }),
  hasItem: () => ({ type: 'hasItem', id: '', tag: '', equipped: false }),
  storyFlag: () => ({ type: 'storyFlag', key: '', value: '' }),
  is: () => ({ type: 'is', field: '', value: '' }),
  chance: () => ({ type: 'chance', percent: 50 }),
  all: () => ({ type: 'all', conditions: [] }),
  any: () => ({ type: 'any', conditions: [] }),
  not: () => ({ type: 'not', condition: { type: 'level', min: 1 } })
}

export function defaultCondition(kind: string): ConditionDef {
  return CONDITION_DEFAULTS[kind]?.() ?? registeredConditionKind(kind)?.make() ?? { type: kind }
}

export function conditionLeafMetas(): ConditionKindMeta[] {
  return CONDITION_KINDS.filter((m) => m.kind !== 'all' && m.kind !== 'any' && m.kind !== 'not')
}

export function makeConditionContext(
  self: GameEntity,
  opts: { payload?: Record<string, unknown>; flags?: Record<string, unknown>; seed?: string; scope?: ConditionScope } = {}
): ConditionContext {
  return {
    self,
    payload: opts.payload ?? {},
    flags: opts.flags,
    seed: opts.seed ?? self.uid,
    scope: opts.scope ?? self.scope ?? undefined,
    stat: (who, id) => who.stat(id) ?? 0
  }
}

export function conditionsHold(rules: ConditionDef[], self: GameEntity | null, seed?: string): boolean {
  if (!rules.length) return true
  if (!self) return false
  const ctx = makeConditionContext(self, { seed })
  return rules.every((rule) => test(rule, ctx))
}

registerCondition('level', (def, ctx) => {
  const clsId = String(def.class ?? '').trim()
  const actual = clsId ? (ctx.self.comp(Progression)?.classLevel(clsId) ?? 0) : (ctx.self.comp(Progression)?.level ?? 1)
  if (def.min !== undefined && actual < Number(def.min)) return false
  if (def.max !== undefined && actual > Number(def.max)) return false
  return true
}, {
  class: named(CLASS_TEMPLATES, 'The class whose level counts (empty: character level).'),
  min: limit('at least', 'The lowest level that passes. Empty: no lowest.', { min: 1 }),
  max: limit('at most', 'The highest level that passes. Empty: no highest.', { min: 1 })
})

registerCondition('class', (def, ctx) => {
  const id = String(def.id ?? '').trim()
  if (!id) return false
  const cls = ctx.self.comp(Progression)
  if (!cls) return false
  return cls.hasClass(id, {
    minLevel: def.minLevel !== undefined ? Number(def.minLevel) : undefined,
    activeOnly: def.activeOnly !== undefined ? Boolean(def.activeOnly) : false
  })
}, {
  id: { ...named(CLASS_TEMPLATES, 'The class.'), label: 'class' },
  minLevel: limit('at least level', 'The lowest level in it that passes. Empty: any.', { min: 1 }),
  activeOnly: { kind: 'flag', default: true, description: 'Only while the class is active.' }
})

registerCondition('tag', (def, ctx) => {
  const tag = String(def.tag ?? '').trim()
  return tag ? entityHasTag(ctx.self, tag) : false
}, { tag: { kind: 'gameTag', default: '', description: 'The tag.' } })

registerCondition('trait', (def, ctx) => {
  const id = String(def.id ?? '').trim()
  if (!id) return false
  const traits = ctx.self.comp(Traits)
  if (!traits) return false
  const activeOnly = def.activeOnly !== undefined ? Boolean(def.activeOnly) : true
  return activeOnly ? traits.hasActive(id) : traits.has(id)
}, {
  id: { ...named(TRAIT_TEMPLATES, 'The trait.'), label: 'trait' },
  activeOnly: { kind: 'flag', default: true, description: 'Only while the trait is active.' }
})

registerCondition('healthPct', (def, ctx) => {
  const health = ctx.self.comp(Body)
  if (!health) return false
  const max = Math.max(1, health.max())
  const pct = (health.get() / max) * 100
  if (def.min !== undefined && pct < Number(def.min)) return false
  if (def.max !== undefined && pct > Number(def.max)) return false
  return true
}, {
  min: limit('at least %', 'The lowest health, out of 100, that passes. Empty: no lowest.', { min: 0, max: 100 }),
  max: limit('at most %', 'The highest health, out of 100, that passes. Empty: no highest.', { min: 0, max: 100 })
})

registerCondition('hasBuff', (def, ctx) => {
  const buffs = ctx.self.comp(Buffs)
  if (!buffs) return false
  const id = String(def.id ?? '').trim()
  const tag = String(def.tag ?? '').trim()
  return buffs.matching(id, tag).length > 0
}, {
  id: { ...named(BUFF_TEMPLATES, 'The buff. Empty: any with the tag.'), label: 'buff' },
  tag: { kind: 'gameTag', default: '', description: 'A tag the buff must have. Empty: any.' }
})

registerCondition('hasItem', (def, ctx) => {
  const id = String(def.id ?? '').trim()
  const tag = String(def.tag ?? '').trim()
  const equippedOnly = Boolean(def.equipped)
  const items: Item[] = []
  const equip = ctx.self.comp(Equipment)
  if (equip) {
    for (const c of equip.comps) if (c instanceof Item) items.push(c)
  }
  if (!equippedOnly) {
    const inv = ctx.self.comp(Inventory)
    if (inv) items.push(...inv.items)
  }
  const fitting = items.filter((item) => {
    const idOk = !id || item.id === id
    const tagOk = !tag || ((item.params.tags as string[] | undefined) ?? []).includes(tag)
    return idOk && tagOk
  })
  const wanted = Number(def.count) || 1
  return wanted > 1 ? fitting.reduce((sum, item) => sum + item.count, 0) >= wanted : fitting.length > 0
}, {
  id: { ...named(ITEM_TEMPLATES, 'The item. Empty: any with the tag.'), label: 'item' },
  tag: { kind: 'gameTag', default: '', description: 'A tag the item must have. Empty: any.' },
  equipped: { kind: 'flag', default: false, description: 'Only what is worn or wielded.' },
  count: limit('at least', 'How many they must have, all stacks together. Empty: one.', { min: 1 })
})

registerCondition('storyFlag', (def, ctx) => {
  const key = String(def.key ?? '').trim()
  if (!key) return false
  const val = ctx.flags?.[key] ?? ctx.payload[key]
  if (def.value !== undefined && def.value !== '') return val === def.value
  return Boolean(val)
}, {
  key: { kind: 'text', default: '', description: 'The flag.' },
  value: { kind: 'text', default: '', description: 'What it must hold. Empty: anything but off.' }
})

const EXPLAINERS: Record<string, (def: ConditionDef) => string> = {
  level: (d) => {
    const scope = d.class ? `${String(d.class)} level` : 'Level'
    if (d.min !== undefined && d.max !== undefined) return `${scope} ${d.min}–${d.max}`
    if (d.min !== undefined) return `${scope} >= ${d.min}`
    if (d.max !== undefined) return `${scope} <= ${d.max}`
    return scope
  },
  class: (d) => {
    const id = String(d.id || '?')
    const lvl = d.minLevel ? ` (Lv ${d.minLevel}+)` : ''
    const act = d.activeOnly ? ' [active]' : ''
    return `Class ${id}${lvl}${act}`
  },
  tag: (d) => `Tag "${String(d.tag || '?')}"`,
  trait: (d) => `Trait ${String(d.id || '?')}`,
  healthPct: (d) => {
    if (d.max !== undefined && d.min !== undefined) return `HP ${d.min}%–${d.max}%`
    if (d.max !== undefined) return `HP <= ${d.max}%`
    if (d.min !== undefined) return `HP >= ${d.min}%`
    return 'HP %'
  },
  stat: (d) => {
    const parts = [String(d.stat || '?')]
    if (d.min !== undefined) parts.push(`>= ${d.min}`)
    if (d.max !== undefined) parts.push(`<= ${d.max}`)
    return parts.join(' ')
  },
  hasBuff: (d) => `Buff ${String(d.id || d.tag || '?')}`,
  hasItem: (d) => `${d.equipped ? 'Equipped' : 'Carrying'} ${Number(d.count) > 1 ? `${Number(d.count)}× ` : ''}${String(d.id || d.tag || 'item')}`,
  storyFlag: (d) => `Story flag "${String(d.key || '?')}"${d.value !== undefined && d.value !== '' ? ` = ${String(d.value)}` : ''}`,
  is: (d) => `${String(d.field || '?')} == ${String(d.value ?? '')}`,
  chance: (d) => `${Number(d.percent ?? 0)}% chance`,
  all: (d) => {
    const list = (d.conditions as ConditionDef[] | undefined) ?? []
    return list.length ? `All of (${list.map(explainOne).join('; ')})` : 'All (empty)'
  },
  any: (d) => {
    const list = (d.conditions as ConditionDef[] | undefined) ?? []
    return list.length ? `Any of (${list.map(explainOne).join(' OR ')})` : 'Any (empty)'
  },
  not: (d) => `Not (${explainOne((d.condition as ConditionDef) ?? { type: 'all', conditions: [] })})`
}

export function explainOne(def: ConditionDef): string {
  const fn = EXPLAINERS[def.type] ?? registeredConditionKind(def.type)?.explain
  return fn ? fn(def) : def.type
}

export function explainConditions(
  defs: ConditionDef[],
  ctx: ConditionContext
): { passed: boolean; reasons: string[]; checks: Array<{ ok: boolean; label: string }> } {
  const checks = defs.map((def) => ({ ok: test(def, ctx), label: explainOne(def) }))
  const reasons = checks.filter((c) => !c.ok).map((c) => c.label)
  return { passed: reasons.length === 0, reasons, checks }
}
