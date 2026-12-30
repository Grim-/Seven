import { componentClass, type ComponentDef } from './registry'
import { cleanVisualEffects } from '../../visualEffects/types'
import { sourcedEffectId, visualEffectOwnerOf, visualEffectSourceOf } from '../../visualEffects/sources'
import { ABILITY_TEMPLATES, STATS, TRAIT_TEMPLATES } from '../templateKinds'
import { cleanParamValue, paramRefs, registerParamKind, swapParamRefs, type ParamKindDef } from './paramKinds'
import type { WorldSpot } from '../../maps'

export type ParamKind =
  | 'number'
  | 'duration'
  | 'text'
  | 'choice'
  | 'formula'
  | 'template'
  | 'list'
  | 'flag'
  | 'values'
  | 'components'
  | 'storedAction'
  | 'entry'
  | 'worldEvent'
  | 'signal'
  | 'gameTag'
  | 'storyFlag'
  | 'conditions'
  | 'classRewards'
  | 'clutchTriggers'
  | 'worldPlace'
  | 'worldFaction'
  | 'factionRank'
  | 'worldSpawner'
  | 'mapLayer'
  | 'mapSpace'
  | 'placeDoor'
  | 'boardable'
  | 'interactionPoints'
  | 'mapPoint'
  | 'image'
  | 'visualEffects'
  | 'boardInputs'
  | 'inlineBoard'
  | 'color'

export interface ParamSpec {
  kind: ParamKind
  default: unknown
  description: string
  label?: string
  min?: number
  max?: number
  choices?: string[]
  labels?: Record<string, string>
  templateKind?: string
  entryKind?: string
  /** For `components`, the host it builds for; for a `mapSpace`, the param holding the map whose map layers it picks from; for a `placeDoor`, the param holding the place. */
  host?: string
  long?: boolean
  of?: ParamSpec
  section?: string
  more?: boolean
  /** Edited by this other param's editor, never on its own. */
  editedWith?: string
  /** For an `entry` one world owns (a map of it): the param naming that world. It comes and goes with that world. */
  world?: string
  /** For a `factionRank`: the param holding the faction whose ladder it picks from. */
  faction?: string
}

export type ParamSchema = Record<string, ParamSpec>

/** A spot on one of a world's maps (its map layer and point there), maybe at a Place. */
export interface MapPoint extends WorldSpot {
  place?: string
}

export function mapPoint(value: unknown): MapPoint | null {
  const p = value as Partial<MapPoint> | null
  if (!p?.map || typeof p.map !== 'string' || !p.layer || typeof p.layer !== 'string' || !p.at || !Number.isFinite(p.at.x) || !Number.isFinite(p.at.y)) return null
  return { map: p.map, layer: p.layer, at: { x: p.at.x, y: p.at.y }, place: typeof p.place === 'string' ? p.place : undefined }
}

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const objects = (spec: ParamSpec, raw: unknown): unknown => (Array.isArray(raw) ? raw.filter(isObject) : spec.default)
const named = (v: unknown): v is string => typeof v === 'string' && v !== ''
const NUMBER: ParamKindDef = {
  // Scrubbed where it has a start and both ends; the param's own editor also shows one that is not set.
  port: ({ min, max, default: start }) =>
    typeof start === 'number' && min !== undefined && max !== undefined ? { type: 'float', span: { min, max, step: max - min > 10 ? 1 : 0.05 } } : { type: 'float', ownEditor: true },
  clean: (spec, raw) => {
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(n)) return spec.default
    return Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, n))
  }
}

registerParamKind('number', { ...NUMBER, schema: () => ({ type: ['number', 'null'] }) })
registerParamKind('duration', { ...NUMBER, port: () => ({ type: 'float', ownEditor: true }) })
registerParamKind('gameTag', { port: () => ({ type: 'string', ownEditor: true }) })
registerParamKind('flag', { port: () => ({ type: 'bool' }), clean: (_, raw) => raw === true, schema: () => ({ type: ['boolean', 'null'] }) })
registerParamKind('text', { port: () => ({ type: 'string' }) })
registerParamKind('signal', { port: () => ({ type: 'signal' }) })
registerParamKind('worldPlace', { port: () => ({ type: 'place' }) })
registerParamKind('worldFaction', { port: () => ({ type: 'faction' }) })
registerParamKind('formula', {
  port: () => ({ type: 'dice', ownEditor: true }),
  clean: (spec, raw) => (typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : typeof raw === 'string' ? raw : spec.default),
  schema: () => ({ type: ['string', 'number', 'null'] })
})
registerParamKind('color', {
  clean: (spec, raw) => (typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : spec.default),
  schema: () => ({ type: ['string', 'null'], pattern: '^#[0-9a-fA-F]{6}$' })
})
registerParamKind('choice', {
  port: (spec) => ({ type: 'string', choices: (spec.choices ?? []).map((value) => ({ value, label: choiceLabel(spec, value) })) }),
  clean: (spec, raw) => (typeof raw === 'string' && spec.choices?.includes(raw) ? raw : spec.default),
  schema: (spec) => (spec.choices?.length ? { enum: [...spec.choices, null] } : { type: ['string', 'null'] })
})
registerParamKind('template', {
  refs: (spec, value, walk) => walk.template(spec.templateKind, value),
  swap: (spec, value, swap) => (named(value) && spec.templateKind ? swap.entry(value, spec.templateKind) : value),
  names: (spec) => spec.templateKind
})
registerParamKind('entry', {
  refs: (spec, value, walk) => {
    if (!spec.world) walk.entry(spec.entryKind, value)
  },
  swap: (spec, value, swap) => (named(value) && spec.entryKind && !spec.world ? swap.entry(value, spec.entryKind) : value),
  names: (spec) => (spec.world ? undefined : spec.entryKind)
})
registerParamKind('storedAction', {
  refs: (_, value, walk) => walk.entry('storyboard', value),
  swap: (_, value, swap) => (named(value) ? swap.entry(value, 'storyboard') : value),
  port: () => ({ type: 'storyboardRef' })
})
registerParamKind('values', {
  clean: (spec, raw) => (isObject(raw) ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) : spec.default),
  schema: () => ({ oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { type: 'number' } }] }),
  refs: (spec, value, walk) => {
    if (isObject(value)) for (const key of Object.keys(value)) walk.template(spec.templateKind, key)
  },
  swap: (spec, value, swap) => {
    const kind = spec.templateKind
    return isObject(value) && kind ? Object.fromEntries(Object.entries(value).map(([k, v]) => [swap.entry(k, kind), v])) : value
  }
})
registerParamKind('list', {
  clean: (spec, raw) => (Array.isArray(raw) ? raw.map((item) => (spec.of ? cleanParamValue(spec.of, item) : item)) : spec.default),
  schema: (spec, of) => ({ oneOf: [{ type: 'null' }, { type: 'array', items: spec.of ? of(spec.of) : { type: 'string' } }] }),
  refs: (spec, value, walk) => {
    if (spec.of && Array.isArray(value)) for (const item of value) paramRefs(spec.of, item, walk)
  },
  swap: (spec, value, swap) => {
    const of = spec.of
    return of && Array.isArray(value) ? value.map((item) => swapParamRefs(of, item, swap)) : value
  }
})
registerParamKind('components', {
  clean: (_, raw) => cleanComponents(raw),
  schema: () => ({ oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'object' } }] }),
  refs: (_, value, walk) => walk.components(value),
  swap: (_, value, swap) => swap.components(value)
})
registerParamKind('conditions', {
  clean: (spec, raw) => (Array.isArray(raw) ? raw.filter((item) => isObject(item) && typeof item.type === 'string') : spec.default),
  refs: (_, value, walk) => walk.conditions(value),
  swap: (_, value, swap) => swap.conditions(value)
})
registerParamKind('classRewards', {
  clean: objects,
  refs: (_, value, walk) => {
    if (!Array.isArray(value)) return
    for (const reward of value.filter(isObject)) {
      if (isObject(reward.stats)) for (const s of Object.keys(reward.stats)) walk.template(STATS, s)
      if (Array.isArray(reward.traits)) for (const t of reward.traits) walk.template(TRAIT_TEMPLATES, t)
      if (Array.isArray(reward.abilities)) for (const a of reward.abilities) walk.template(ABILITY_TEMPLATES, a)
    }
  },
  swap: (_, value, swap) => {
    if (!Array.isArray(value)) return value
    const ids = (list: unknown[], kind: string) => list.map((id) => (typeof id === 'string' ? swap.entry(id, kind) : id))
    return value.map((reward) =>
      isObject(reward)
        ? {
            ...reward,
            ...(isObject(reward.stats) ? { stats: Object.fromEntries(Object.entries(reward.stats).map(([k, v]) => [swap.entry(k, STATS), v])) } : {}),
            ...(Array.isArray(reward.traits) ? { traits: ids(reward.traits, TRAIT_TEMPLATES) } : {}),
            ...(Array.isArray(reward.abilities) ? { abilities: ids(reward.abilities, ABILITY_TEMPLATES) } : {})
          }
        : reward
    )
  }
})
registerParamKind('clutchTriggers', {
  clean: objects,
  refs: (_, value, walk) => {
    if (Array.isArray(value)) for (const trig of value.filter(isObject)) walk.conditions(trig.when)
  },
  swap: (_, value, swap) => (Array.isArray(value) ? value.map((trig) => (isObject(trig) ? { ...trig, when: swap.conditions(trig.when) } : trig)) : value)
})
registerParamKind('interactionPoints', { clean: (_, raw) => cleanInteractionPoints(raw) })
registerParamKind('mapPoint', {
  clean: (_, raw) => mapPoint(raw),
  schema: () => ({
    type: ['object', 'null'],
    properties: {
      map: { type: 'string', description: 'Map id' },
      layer: { type: 'string', description: 'Map layer id' },
      at: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'], description: 'Spot, in map layer pixels' }
    },
    required: ['map', 'layer', 'at']
  }),
  refs: (_, value, walk) => walk.entry('map', mapPoint(value)?.map),
  swap: (_, value, swap) => {
    const point = mapPoint(value)
    return point ? mapPoint({ ...point, map: swap.entry(point.map, 'map') }) : value
  }
})
/** A placed effect's library entry, when a store holds it (`vfx:` / `light:` ids, or a customised built-in). */
const effectRef = (raw: unknown) => (isObject(raw) && typeof raw.id === 'string' ? visualEffectOwnerOf(raw.id) : null)
registerParamKind('visualEffects', {
  clean: (_, raw) => cleanVisualEffects(raw),
  refs: (_, value, walk) => {
    if (Array.isArray(value)) for (const raw of value) {
      const owner = effectRef(raw)
      if (owner) walk.entry(owner.source.kind, owner.key)
    }
  },
  swap: (_, value, swap) =>
    Array.isArray(value)
      ? value.map((raw) => {
          const owner = effectRef(raw)
          if (!owner || !isObject(raw)) return raw
          const key = swap.entry(owner.key, owner.source.kind)
          return { ...raw, id: visualEffectSourceOf(String(raw.id)) ? sourcedEffectId(owner.source.prefix, key) : key }
        })
      : value
})
registerParamKind('boardInputs', { clean: (spec, raw) => (isObject(raw) ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string')) : spec.default) })
registerParamKind('inlineBoard', {
  clean: (spec, raw) => (isObject(raw) ? raw : spec.default),
  refs: (_, value, walk) => {
    if (isObject(value)) walk.board(value)
  },
  swap: (_, value, swap) => (isObject(value) ? swap.board(value) : value)
})

export const choiceLabel = (spec: ParamSpec, value: string): string => spec.labels?.[value] ?? value

/** A param's name for people: its own label, or its key made readable. */
export const paramLabel = (key: string, spec: ParamSpec): string => spec.label ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

export function cleanInteractionPoints(raw: unknown): ComponentDef[] {
  return cleanComponents(raw).filter(def => componentClass(def.type)?.AUTHORING === 'interactionPoints')
}

export function cleanComponents(raw: unknown): ComponentDef[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): ComponentDef[] => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const { type, comps, ...rest } = item as Record<string, unknown>
    if (typeof type !== 'string' || !type) return []
    const Class = componentClass(type)
    if (!Class) return [item as ComponentDef]
    return [{ type, ...resolveParams(Class.PARAMS, rest), comps: cleanComponents(comps) }]
  })
}

export function resolveParams(schema: ParamSchema, raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(schema).map(([key, spec]) => [key, cleanParamValue(spec, raw[key])]))
}
