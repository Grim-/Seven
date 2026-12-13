import { sourcedEffectId, visualEffectOwnerOf } from '../../visualEffects/sources'
import type { ParamSpec } from '../core'
import { registeredConditionKind } from '../rules/conditionKinds'
import { BUFF_TEMPLATES, CLASS_TEMPLATES, ITEM_TEMPLATES, TRAIT_TEMPLATES } from '../templateKinds'
import { isDynamicActorRef } from './actors'

/**
 * What a storyboard node takes with it when its board is exported.
 *
 * Each node kind declares its own `exports` on its catalog entry: which of its data fields point at other
 * entries, and of what Kind. One walker reads those declarations both ways: on export it gathers the entries
 * to pack alongside the board, on import it rewrites each reference to the id the entry landed under.
 * Pictures and audio (asset ids) need no declaration: every exported value is scanned for them.
 */

export interface ExportRef {
  kind: string
  id: string
}

export interface ExportContext {
  /** World the board was saved in: bare sub-board ids are read relative to it. */
  world: string
}

/** A reference written in its own form (prefixed, world-qualified…), read into a plain Kind/id and written back. */
export interface ExportCodec {
  read(value: string, ctx: ExportContext): ExportRef | null
  write(value: string, id: string, ctx: ExportContext): string
}

export type ExportSpec =
  /** The value is the id of an entry of this Kind. */
  | string
  | { codec: ExportCodec }
  | { list: ExportSpec }
  /** Every value of a keyed record (e.g. per-child `nodeOverrides`). */
  | { values: ExportSpec }
  /** A nested object; a function when its fields are only known once every node is registered. */
  | { fields: ExportFields | (() => ExportFields) }
  /** The Kind is named by a sibling field (e.g. `deckKind`, `pickKind`). */
  | { kindFrom: string }
  /** A tagged object: the `union` field picks which fields it has. */
  | { union: string; cases: Readonly<Record<string, ExportFields>> | ((tag: string) => ExportFields | undefined) }

export type ExportFields = Readonly<Record<string, ExportSpec>>

/** Gets the id a reference should hold: the same id while exporting, the landed id while importing. */
export type ExportVisit = (ref: ExportRef) => string

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v))

function plainId(value: string): string | null {
  const clean = value.trim()
  if (!clean || clean.includes('{{') || clean.startsWith('data:')) return null
  return clean
}

function mapString(value: string, kind: string, visit: ExportVisit): string {
  const id = plainId(value)
  return id ? visit({ kind, id }) : value
}

function mapSpec(value: unknown, spec: ExportSpec, parent: Record<string, unknown>, ctx: ExportContext, visit: ExportVisit): unknown {
  if (typeof spec === 'string') return typeof value === 'string' ? mapString(value, spec, visit) : value
  if ('codec' in spec) {
    if (typeof value !== 'string') return value
    const ref = spec.codec.read(value, ctx)
    return ref ? spec.codec.write(value, visit(ref), ctx) : value
  }
  if ('list' in spec) return Array.isArray(value) ? value.map((item) => mapSpec(item, spec.list, parent, ctx, visit)) : value
  if ('values' in spec) {
    if (!isObj(value)) return value
    let changed = false
    const out = Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        const next = mapSpec(v, spec.values, value, ctx, visit)
        changed ||= next !== v
        return [k, next]
      })
    )
    return changed ? out : value
  }
  if ('fields' in spec) {
    if (!isObj(value)) return value
    return mapExports(value, typeof spec.fields === 'function' ? spec.fields() : spec.fields, ctx, visit)
  }
  if ('kindFrom' in spec) {
    const kind = parent[spec.kindFrom]
    return typeof value === 'string' && typeof kind === 'string' && kind ? mapString(value, kind, visit) : value
  }
  if (!isObj(value)) return value
  const tag = value[spec.union]
  const cases = spec.cases
  const fields = typeof tag !== 'string' ? undefined : typeof cases === 'function' ? cases(tag) : Object.hasOwn(cases, tag) ? cases[tag] : undefined
  return fields ? mapExports(value, fields, ctx, visit) : value
}

/** Runs `visit` over every reference `fields` declares in `value`, returning a copy holding the ids it gave back. */
export function mapExports<T extends object>(value: T, fields: ExportFields, ctx: ExportContext, visit: ExportVisit): T {
  const rec = value as Record<string, unknown>
  let out: Record<string, unknown> | null = null
  for (const [key, spec] of Object.entries(fields)) {
    if (rec[key] === undefined) continue
    const next = mapSpec(rec[key], spec, rec, ctx, visit)
    if (next === rec[key]) continue
    out ??= { ...rec }
    out[key] = next
  }
  return (out ?? value) as T
}

/** Every reference `fields` declares in `value`. */
export function exportRefs(value: object, fields: ExportFields, ctx: ExportContext): ExportRef[] {
  const out: ExportRef[] = []
  mapExports(value, fields, ctx, (ref) => {
    out.push(ref)
    return ref.id
  })
  return out
}

// ── Codecs ────────────────────────────────────────────────────────────────────

/** A stage effect id: `vfx:<id>`, `light:<id>`, or a built-in id a library store can customise (`mood_hearth`). */
export const EFFECT_ID: ExportCodec = {
  read(value) {
    const owner = visualEffectOwnerOf(value.trim())
    return owner ? { kind: owner.source.kind, id: owner.key } : null
  },
  write(value, id) {
    const owner = visualEffectOwnerOf(value.trim())
    if (!owner || id === owner.key) return value
    return sourcedEffectId(owner.source.prefix, id)
  }
}

/** A VFX prefab id, written bare or as `vfx:<id>`. */
export const VFX_ID: ExportCodec = {
  read(value) {
    const id = plainId(value.replace(/^vfx:/, ''))
    return id ? { kind: 'vfx', id } : null
  },
  write(value, id) {
    return value.trim().startsWith('vfx:') ? `vfx:${id}` : id
  }
}

/** A sub-board id: bare means the board's own world. Written back bare, as the runner looks it up in its own world. */
export const STORYBOARD_ID: ExportCodec = {
  read(value, ctx) {
    const id = plainId(value)
    if (!id) return null
    return { kind: 'storyboard', id: ctx.world && !id.includes('/') ? `${ctx.world}/${id}` : id }
  },
  write(_value, id) {
    return id.slice(id.indexOf('/') + 1)
  }
}

/** A Character Sheet id; `@player`, `@party:*` and other run-time actors are not entries. */
export const ACTOR_SHEET: ExportCodec = {
  read(value) {
    const id = plainId(value)
    return id && !id.startsWith('@') && !isDynamicActorRef(id) ? { kind: 'sheet', id } : null
  },
  write(_value, id) {
    return id
  }
}

/** An `@kind:id` link (attached refs, sent choice values); any other text is left alone. */
export const ENTRY_LINK: ExportCodec = {
  read(value) {
    const m = /^@([a-z][a-z0-9_.]*):(.+)$/i.exec(value.trim())
    const id = m ? plainId(m[2]) : null
    return m && id ? { kind: m[1].toLowerCase(), id } : null
  },
  write(value, id) {
    const m = /^@([a-z][a-z0-9_.]*):/i.exec(value.trim())
    return m ? `@${m[1]}:${id}` : value
  }
}

// ── Shared declarations nodes compose their own from ─────────────────────────

const SHEET = { codec: ACTOR_SHEET }
const VFX = { codec: VFX_ID }

export const EFFECTS_EXPORTS: ExportSpec = { list: { fields: { id: { codec: EFFECT_ID } } } }
export const EFFECT_IDS_EXPORTS: ExportSpec = { list: { codec: EFFECT_ID } }

/** The entry fields of a param schema, as its own declarations (`template` / `entry` params). */
function paramExports(params: readonly { key: string; spec: ParamSpec }[]): ExportFields {
  const out: Record<string, ExportSpec> = {}
  for (const { key, spec } of params) {
    const kind = spec.kind === 'template' ? spec.templateKind : spec.kind === 'entry' ? spec.entryKind : undefined
    if (kind) out[key] = kind
  }
  return out
}

const BUILTIN_CONDITIONS: Record<string, ExportFields> = {
  class: { id: CLASS_TEMPLATES },
  trait: { id: TRAIT_TEMPLATES },
  hasBuff: { id: BUFF_TEMPLATES },
  hasItem: { id: ITEM_TEMPLATES },
  stat: { stat: 'stat' }
}

/** A condition tree: built-in leaves, nested `all` / `any` / `not`, and registered kinds from their own param schemas. */
export const CONDITION_EXPORTS: ExportSpec = {
  union: 'type',
  cases: (tag) => {
    if (tag === 'all' || tag === 'any') return { conditions: { list: CONDITION_EXPORTS } }
    if (tag === 'not') return { condition: CONDITION_EXPORTS }
    if (Object.hasOwn(BUILTIN_CONDITIONS, tag)) return BUILTIN_CONDITIONS[tag]
    const registered = registeredConditionKind(tag)
    return registered ? paramExports(registered.sentence().flatMap((part) => (typeof part === 'string' ? [] : [part]))) : undefined
  }
}

export const MUTATIONS_EXPORTS: ExportSpec = {
  list: {
    union: 'kind',
    cases: {
      grant_item: { itemId: ITEM_TEMPLATES },
      shift_faction: { factionId: 'faction', targetFactionId: 'faction' },
      grant_faction_authority: { factionId: 'faction', actorSheet: SHEET },
      revoke_faction_authority: { factionId: 'faction', actorSheet: SHEET },
      toggle_map_layer: { mapId: 'map' },
      set_object_flag: { mapId: 'map' },
      move_npc: { mapId: 'map' }
    }
  }
}

export const PROPS_EXPORTS: ExportSpec = {
  list: {
    fields: {
      vfxPrefabId: VFX,
      cueVfxId: VFX,
      interaction: { fields: { checkId: 'check', clickVfxId: VFX, mutations: MUTATIONS_EXPORTS, outValue: { codec: ENTRY_LINK } } }
    }
  }
}

/** Every stage node owns effects (lighting, atmosphere, VFX) and props. */
export const STAGE_EXPORTS: ExportFields = {
  effects: EFFECTS_EXPORTS,
  props: PROPS_EXPORTS
}

export const LINES_EXPORTS: ExportSpec = {
  list: {
    fields: {
      speakerSheet: SHEET,
      stageEnters: { list: { fields: { speakerSheet: SHEET } } },
      beatEffects: EFFECTS_EXPORTS,
      effects: EFFECTS_EXPORTS,
      removeEffects: EFFECT_IDS_EXPORTS,
      props: PROPS_EXPORTS
    }
  }
}

export const CAST_EXPORTS: ExportSpec = { list: { fields: { sheetId: SHEET } } }

export const CHOICES_EXPORTS: ExportSpec = {
  list: { fields: { checkId: 'check', mutations: MUTATIONS_EXPORTS, outValue: { codec: ENTRY_LINK } } }
}

export const SELECT_OPTIONS_EXPORTS: ExportSpec = { list: { fields: { value: { codec: ENTRY_LINK } } } }

export const LINKS_EXPORTS: ExportSpec = { list: { codec: ENTRY_LINK } }

export const SHEET_EXPORTS: ExportSpec = SHEET
export const SHEETS_EXPORTS: ExportSpec = { list: SHEET }
export const STORYBOARD_EXPORTS: ExportSpec = { codec: STORYBOARD_ID }
export const BACKDROP_EXPORTS: ExportSpec = { fields: { slideshow: 'slideshow' } }
