import { cleanMap, mapObjects, type MapLayer } from '@shared/maps'
import { componentClass, type ParamSchema, type ParamSpec } from '@shared/game/core'
import { defId, type DefType, type GameDef } from '@shared/game/defs'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, type WorldEntity, type WorldLaunch, type WorldPost, type WorldSchema } from '@shared/world'
import { refsIn } from '@shared/story'
import type { EntryRef, Packing, Unpack } from '../library/packing'
import { freeName } from '../library/packing'
import { cleanCard, cleanSet } from '../../modules/cards/clean'
import { readDeckData } from '../cards/decks'
import { data } from '../data/hub'
import { agentAccess } from '../agents/access'
import { maps } from '../maps/store'
import { mapGraphStore } from '../mapGraphs/store'
import { subgraphIds, swapSubgraphs } from '@shared/mapGraphs'
import { worlds } from '../worlds/store'
import { knowledge } from '../worlds/knowledge'
import { KNOWLEDGE_SEGMENT, knowledgePart, type WorldKnowledge } from '@shared/worldKnowledge'
import { worldEvents } from '../worlds/events'
import { EVENT_SEGMENT, eventLink, type WorldEvent } from '@shared/game/worldEvents'
import { factions } from '../factions/store'
import type { StoredFaction } from '@shared/game/factions'
import { npcs } from '../worlds/npcs'
import { NPC_SEGMENT, npcActorId, splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import { saves } from '../worlds/saves'
import { tags as tagStore } from '../library/tags'
import { pageKindOf as pageKindForType, type AgentProfile } from '@shared/types'
import { boardExportRefs, mapBoardExports, type Storyboard } from '@shared/game/storyboards'
import { storyboards } from '../worlds/storyboards'
import type { TriggerDef } from '@shared/game/triggers'
import { vfxStore } from '../vfx/store'
import { noteFailure } from '../util/report'

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v))

function pushRef(out: EntryRef[], seen: Set<string>, kind: string | null | undefined, id: unknown): void {
  if (!kind || typeof id !== 'string') return
  const clean = id.trim()
  if (!clean || clean.startsWith('data:')) return
  const key = `${kind}/${clean}`
  if (seen.has(key)) return
  seen.add(key)
  out.push({ kind, id: clean })
}

function pageKindOfType(id: string): string | null {
  const meta = data.pages.metaFor(id)
  if (!meta?.type) return null
  return pageKindForType(meta.type)
}

const COMP_TYPE_TO_TEMPLATE_KIND: Record<string, string> = {
  character_class: 'game_class',
  trait: 'game_trait',
  ability: 'game_ability',
  item: 'game_item',
  buff: 'game_buff',
  health: 'game_stat',
  resource: 'game_stat'
}

function collectConditionRefs(conds: unknown, out: EntryRef[], seen: Set<string>): void {
  if (!Array.isArray(conds)) return
  for (const raw of conds) {
    if (!isObj(raw)) continue
    const type = typeof raw.type === 'string' ? raw.type : ''
    if (type === 'class') pushRef(out, seen, 'game_class', raw.id)
    else if (type === 'trait') pushRef(out, seen, 'game_trait', raw.id)
    else if (type === 'item') pushRef(out, seen, 'game_item', raw.id)
    else if (type === 'buff') pushRef(out, seen, 'game_buff', raw.id)
    else if (type === 'stat') pushRef(out, seen, 'game_stat', raw.id ?? raw.stat)
    else if (type === 'faction') pushRef(out, seen, 'faction', raw.id)
  }
}

function swapConditionRefs(conds: unknown, entry: Unpack['entry']): unknown {
  if (!Array.isArray(conds)) return conds
  return conds.map((raw) => {
    if (!isObj(raw)) return raw
    const type = typeof raw.type === 'string' ? raw.type : ''
    if (type === 'class' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'game_class') }
    if (type === 'trait' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'game_trait') }
    if (type === 'item' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'game_item') }
    if (type === 'buff' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'game_buff') }
    if (type === 'faction' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'faction') }
    if (type === 'stat' && typeof raw.id === 'string') return { ...raw, id: entry(raw.id, 'game_stat') }
    return raw
  })
}

function collectParamValueRefs(spec: ParamSpec, value: unknown, out: EntryRef[], seen: Set<string>): void {
  if (spec.kind === 'template') pushRef(out, seen, spec.templateKind, value)
  else if (spec.kind === 'entry') pushRef(out, seen, spec.entryKind, value)
  else if (spec.kind === 'storedAction') pushRef(out, seen, 'storyboard', value)
  else if (spec.kind === 'conditions') collectConditionRefs(value, out, seen)
  else if (spec.kind === 'values' && isObj(value) && spec.templateKind) {
    for (const key of Object.keys(value)) pushRef(out, seen, spec.templateKind, key)
  } else if (spec.kind === 'list' && spec.of && Array.isArray(value)) {
    for (const item of value) collectParamValueRefs(spec.of, item, out, seen)
  } else if (spec.kind === 'classRewards' && Array.isArray(value)) {
    for (const reward of value) {
      if (!isObj(reward)) continue
      if (isObj(reward.stats)) for (const s of Object.keys(reward.stats)) pushRef(out, seen, 'game_stat', s)
      if (Array.isArray(reward.traits)) for (const t of reward.traits) pushRef(out, seen, 'game_trait', t)
      if (Array.isArray(reward.abilities)) for (const a of reward.abilities) pushRef(out, seen, 'game_ability', a)
    }
  } else if (spec.kind === 'clutchTriggers' && Array.isArray(value)) {
    for (const trig of value) {
      if (isObj(trig)) collectConditionRefs(trig.when, out, seen)
    }
  } else if (spec.kind === 'components') {
    collectComponentListRefs(value, out, seen)
  }
}

function swapParamValueRefs(spec: ParamSpec, value: unknown, entry: Unpack['entry']): unknown {
  if (spec.kind === 'template' && typeof value === 'string' && value) return spec.templateKind ? entry(value, spec.templateKind) : value
  if (spec.kind === 'entry' && typeof value === 'string' && value) return spec.entryKind ? entry(value, spec.entryKind) : value
  if (spec.kind === 'storedAction' && typeof value === 'string' && value) return entry(value, 'storyboard')
  if (spec.kind === 'conditions') return swapConditionRefs(value, entry)
  if (spec.kind === 'values' && isObj(value) && spec.templateKind) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [entry(k, spec.templateKind!), v]))
  }
  if (spec.kind === 'list' && spec.of && Array.isArray(value)) {
    return value.map((item) => swapParamValueRefs(spec.of!, item, entry))
  }
  if (spec.kind === 'classRewards' && Array.isArray(value)) {
    return value.map((reward) => {
      if (!isObj(reward)) return reward
      return {
        ...reward,
        ...(isObj(reward.stats) ? { stats: Object.fromEntries(Object.entries(reward.stats).map(([k, v]) => [entry(k, 'game_stat'), v])) } : {}),
        ...(Array.isArray(reward.traits) ? { traits: reward.traits.map((t) => (typeof t === 'string' ? entry(t, 'game_trait') : t)) } : {}),
        ...(Array.isArray(reward.abilities) ? { abilities: reward.abilities.map((a) => (typeof a === 'string' ? entry(a, 'game_ability') : a)) } : {})
      }
    })
  }
  if (spec.kind === 'clutchTriggers' && Array.isArray(value)) {
    return value.map((trig) => (isObj(trig) ? { ...trig, when: swapConditionRefs(trig.when, entry) } : trig))
  }
  if (spec.kind === 'components') return swapComponentListRefs(value, entry)
  return value
}

const VFX_ID_KEYS = new Set(['vfxPrefabId', 'impactVfxId', 'cueVfxId', 'clickVfxId'])

function pushVfxRef(out: EntryRef[], seen: Set<string>, raw: unknown): void {
  if (typeof raw !== 'string') return
  const clean = raw.trim()
  if (!clean) return
  const id = clean.startsWith('vfx:') ? clean.slice(4).trim() : clean
  if (!id || !vfxStore.isCustom(id)) return
  pushRef(out, seen, 'vfx', id)
}

export function collectVfxRefsInValue(value: unknown, out: EntryRef[], seen: Set<string>): void {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) collectVfxRefsInValue(item, out, seen)
    return
  }
  const rec = value as Record<string, unknown>
  for (const [k, v] of Object.entries(rec)) {
    if (VFX_ID_KEYS.has(k) && typeof v === 'string') {
      pushVfxRef(out, seen, v)
    } else if (k === 'id' && typeof v === 'string' && v.startsWith('vfx:')) {
      pushVfxRef(out, seen, v)
    } else if (v && typeof v === 'object') {
      collectVfxRefsInValue(v, out, seen)
    }
  }
}

export function swapVfxRefsInValue<T>(value: T, entry: Unpack['entry']): T {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => swapVfxRefsInValue(item, entry)) as unknown as T
  const rec = value as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(rec)) {
    if (VFX_ID_KEYS.has(k) && typeof v === 'string' && v.trim()) {
      out[k] = entry(v.trim(), 'vfx')
    } else if (k === 'id' && typeof v === 'string' && v.startsWith('vfx:')) {
      const bare = v.slice(4).trim()
      out[k] = bare ? `vfx:${entry(bare, 'vfx')}` : v
    } else if (v && typeof v === 'object') {
      out[k] = swapVfxRefsInValue(v, entry)
    } else {
      out[k] = v
    }
  }
  return out as T
}

/** What a board's nodes need, each node kind reading its own `exports` declaration. */
export function collectStoryboardRefs(board: Storyboard, out: EntryRef[], seen: Set<string>): void {
  for (const ref of boardExportRefs(board, { world: board.worldId ?? '' })) pushRef(out, seen, ref.kind, ref.id)
}

/** Re-points a board's references at the entries they landed as. `fromWorld` is the world it was exported from. */
export function swapStoryboardRefs(board: Storyboard, entry: Unpack['entry'], fromWorld = board.worldId ?? ''): Storyboard {
  return mapBoardExports(board, { world: fromWorld }, (ref) => entry(ref.id, ref.kind))
}

export function collectComponentListRefs(list: unknown, out: EntryRef[], seen: Set<string>): void {
  if (!Array.isArray(list)) return
  for (const item of list) {
    if (!isObj(item)) continue
    const compType = typeof item.type === 'string' ? item.type : ''
    const params = isObj(item.params) ? item.params : item
    const tplKind = COMP_TYPE_TO_TEMPLATE_KIND[compType]
    if (tplKind && typeof params.id === 'string') pushRef(out, seen, tplKind, params.id)
    if (typeof params.sourceClass === 'string') pushRef(out, seen, 'game_class', params.sourceClass)
    if (typeof params.stat === 'string') pushRef(out, seen, 'game_stat', params.stat)
    if (typeof params.damageType === 'string') pushRef(out, seen, 'game_damage_type', params.damageType)
    if (typeof params.buff === 'string') pushRef(out, seen, 'game_buff', params.buff)
    if (typeof params.item === 'string') pushRef(out, seen, 'game_item', params.item)
    if (typeof params.vfxPrefabId === 'string') pushVfxRef(out, seen, params.vfxPrefabId)
    if (typeof params.impactVfxId === 'string') pushVfxRef(out, seen, params.impactVfxId)
    const Cls = componentClass(compType)
    if (Cls) {
      for (const [k, spec] of Object.entries(Cls.PARAMS)) collectParamValueRefs(spec, params[k], out, seen)
    }
    if (Array.isArray(item.comps)) collectComponentListRefs(item.comps, out, seen)
  }
}

export function swapComponentListRefs(list: unknown, entry: Unpack['entry']): unknown {
  if (!Array.isArray(list)) return list
  return list.map((item) => {
    if (!isObj(item)) return item
    const compType = typeof item.type === 'string' ? item.type : ''
    const tplKind = COMP_TYPE_TO_TEMPLATE_KIND[compType]
    const Cls = componentClass(compType)
    const swapContainer = (bag: Record<string, unknown>): Record<string, unknown> => {
      const next = { ...bag }
      if (tplKind && typeof next.id === 'string' && next.id) next.id = entry(next.id, tplKind)
      if (typeof next.sourceClass === 'string' && next.sourceClass) next.sourceClass = entry(next.sourceClass, 'game_class')
      if (typeof next.stat === 'string' && next.stat) next.stat = entry(next.stat, 'game_stat')
      if (typeof next.damageType === 'string' && next.damageType) next.damageType = entry(next.damageType, 'game_damage_type')
      if (typeof next.buff === 'string' && next.buff) next.buff = entry(next.buff, 'game_buff')
      if (typeof next.item === 'string' && next.item) next.item = entry(next.item, 'game_item')
      if (typeof next.vfxPrefabId === 'string' && next.vfxPrefabId) next.vfxPrefabId = entry(next.vfxPrefabId, 'vfx')
      if (typeof next.impactVfxId === 'string' && next.impactVfxId) next.impactVfxId = entry(next.impactVfxId, 'vfx')
      if (Cls) {
        for (const [k, spec] of Object.entries(Cls.PARAMS)) {
          if (k in next) next[k] = swapParamValueRefs(spec, next[k], entry)
        }
      }
      return next
    }
    const swapped = isObj(item.params) ? { ...item, params: swapContainer(item.params) } : swapContainer(item)
    return Array.isArray(swapped.comps) ? { ...swapped, comps: swapComponentListRefs(swapped.comps, entry) } : swapped
  })
}

export function gameDefUses(type: DefType, def: GameDef): EntryRef[] {
  const out: EntryRef[] = []
  const seen = new Set<string>()
  const params = type.params as ParamSchema
  for (const [k, spec] of Object.entries(params)) {
    collectParamValueRefs(spec, def.values[k], out, seen)
  }
  collectVfxRefsInValue(def.values, out, seen)
  return out
}

export function gameDefSwap(type: DefType, def: GameDef, entry: Unpack['entry']): GameDef {
  const params = type.params as ParamSchema
  const values: Record<string, unknown> = { ...def.values }
  for (const [k, spec] of Object.entries(params)) {
    if (k in values) values[k] = swapParamValueRefs(spec, values[k], entry)
  }
  return { ...def, values: swapVfxRefsInValue(values, entry) }
}

function collectAvatarRef(ref: unknown, out: EntryRef[], seen: Set<string>): void {
  if (!isObj(ref)) return
  if (ref.kind === 'avatar' && typeof ref.id === 'string' && ref.id) {
    pushRef(out, seen, 'avatar', ref.id)
  } else if (ref.kind === 'sheet' && typeof ref.sheetId === 'string' && ref.sheetId) {
    pushRef(out, seen, 'sheet', ref.sheetId)
  }
}

function swapAvatarRef(ref: unknown, entry: Unpack['entry']): unknown {
  if (!isObj(ref)) return ref
  if (ref.kind === 'avatar' && typeof ref.id === 'string' && ref.id) {
    return { ...ref, id: entry(ref.id, 'avatar') }
  }
  if (ref.kind === 'sheet' && typeof ref.sheetId === 'string' && ref.sheetId) {
    return { ...ref, sheetId: entry(ref.sheetId, 'sheet') }
  }
  return ref
}

export function sheetRefs(): { uses(value: unknown): EntryRef[]; swap(value: unknown, entry: Unpack['entry']): unknown } {
  return {
    uses(value: unknown): EntryRef[] {
      const out: EntryRef[] = []
      const seen = new Set<string>()
      if (!isObj(value)) return out
      collectAvatarRef(value.avatarRef, out, seen)
      if (isObj(value.mind) && typeof value.mind.reasoningStyle === 'string') pushRef(out, seen, 'style', value.mind.reasoningStyle)
      if (typeof value.faction === 'string') pushRef(out, seen, 'faction', value.faction)
      if (Array.isArray(value.relationships)) {
        for (const rel of value.relationships) {
          if (isObj(rel) && typeof rel.target === 'string' && data.pages.metaFor(rel.target)) pushRef(out, seen, 'sheet', rel.target)
        }
      }
      if (isObj(value.game)) {
        if (isObj(value.game.template) && typeof value.game.template.kind === 'string' && typeof value.game.template.id === 'string') {
          pushRef(out, seen, value.game.template.kind, value.game.template.id)
        }
        collectComponentListRefs(value.game.comps, out, seen)
      }
      collectVfxRefsInValue(value, out, seen)
      return out
    },
    swap(value: unknown, entry: Unpack['entry']): unknown {
      if (!isObj(value)) return value
      const next: Record<string, unknown> = { ...value }
      if ('avatarRef' in next) next.avatarRef = swapAvatarRef(next.avatarRef, entry)
      if (isObj(next.mind) && typeof next.mind.reasoningStyle === 'string' && next.mind.reasoningStyle) {
        next.mind = { ...next.mind, reasoningStyle: entry(next.mind.reasoningStyle, 'style') }
      }
      if (typeof next.faction === 'string' && next.faction) next.faction = entry(next.faction, 'faction')
      if (Array.isArray(next.relationships)) {
        next.relationships = next.relationships.map((rel) =>
          isObj(rel) && typeof rel.target === 'string' && rel.target ? { ...rel, target: entry(rel.target, 'sheet') } : rel
        )
      }
      if (isObj(next.game)) {
        const tpl = isObj(next.game.template) ? next.game.template : null
        next.game = {
          ...next.game,
          ...(tpl && typeof tpl.kind === 'string' && typeof tpl.id === 'string'
            ? { template: { ...tpl, id: entry(tpl.id, tpl.kind) } }
            : {}),
          comps: swapComponentListRefs(next.game.comps, entry)
        }
      }
      return swapVfxRefsInValue(next, entry)
    }
  }
}

export function cardRefsFor(pageType: string): { uses(value: unknown): EntryRef[]; swap(value: unknown, entry: Unpack['entry']): unknown } | undefined {
  if (pageType === 'cards:card') {
    return {
      uses(value) {
        const out: EntryRef[] = []
        const seen = new Set<string>()
        try {
          const c = cleanCard(value)
          pushRef(out, seen, 'cards:layout', c.layout)
          if (c.action) {
            for (const chk of c.action.checks) {
              pushRef(out, seen, 'storyboard', chk.passAction)
              pushRef(out, seen, 'storyboard', chk.failAction)
            }
          }
          if (c.decision) {
            for (const opt of c.decision.options) {
              if (opt.action) pushRef(out, seen, 'storyboard', opt.action)
            }
          }
          if (c.opposed) {
            for (const side of [c.opposed.a, c.opposed.b]) {
              if (side.sheet) pushRef(out, seen, 'sheet', side.sheet)
              if (side.action) pushRef(out, seen, 'storyboard', side.action)
              if (side.effects?.length) collectComponentListRefs(side.effects, out, seen)
            }
          }
          if (c.gameplay) {
            pushRef(out, seen, 'storyboard', c.gameplay.hit)
            pushRef(out, seen, 'storyboard', c.gameplay.miss)
          }
        } catch (err) {
          noteFailure(err, 'portability', 'Could not read card dependencies')
        }
        return out
      },
      swap(value, entry) {
        if (!isObj(value)) return value
        const next: Record<string, unknown> = { ...value }
        if (typeof next.layout === 'string' && next.layout) next.layout = entry(next.layout, 'cards:layout')
        if (isObj(next.action) && Array.isArray(next.action.checks)) {
          next.action = {
            ...next.action,
            checks: next.action.checks.map((chk) =>
              isObj(chk)
                ? {
                    ...chk,
                    ...(typeof chk.passAction === 'string' && chk.passAction ? { passAction: entry(chk.passAction, 'storyboard') } : {}),
                    ...(typeof chk.failAction === 'string' && chk.failAction ? { failAction: entry(chk.failAction, 'storyboard') } : {})
                  }
                : chk
            )
          }
        }
        if (isObj(next.decision) && Array.isArray(next.decision.options)) {
          next.decision = {
            ...next.decision,
            options: next.decision.options.map((opt) =>
              isObj(opt) && typeof opt.action === 'string' && opt.action ? { ...opt, action: entry(opt.action, 'storyboard') } : opt
            )
          }
        }
        if (isObj(next.opposed)) {
          const swapSide = (side: unknown) => {
            if (!isObj(side)) return side
            return {
              ...side,
              ...(typeof side.sheet === 'string' && side.sheet ? { sheet: entry(side.sheet, 'sheet') } : {}),
              ...(typeof side.action === 'string' && side.action ? { action: entry(side.action, 'storyboard') } : {}),
              ...(Array.isArray(side.effects) ? { effects: swapComponentListRefs(side.effects, entry) } : {})
            }
          }
          next.opposed = {
            ...next.opposed,
            ...('a' in next.opposed ? { a: swapSide(next.opposed.a) } : {}),
            ...('b' in next.opposed ? { b: swapSide(next.opposed.b) } : {})
          }
        }
        if (isObj(next.gameplay)) {
          next.gameplay = {
            ...next.gameplay,
            ...(typeof next.gameplay.hit === 'string' && next.gameplay.hit ? { hit: entry(next.gameplay.hit, 'storyboard') } : {}),
            ...(typeof next.gameplay.miss === 'string' && next.gameplay.miss ? { miss: entry(next.gameplay.miss, 'storyboard') } : {})
          }
        }
        return next
      }
    }
  }
  if (pageType === 'cards:set') {
    return {
      uses(value) {
        const out: EntryRef[] = []
        const seen = new Set<string>()
        try {
          for (const e of cleanSet(value).cards) pushRef(out, seen, 'cards:card', e.card)
        } catch (err) {
          noteFailure(err, 'portability', 'Could not read card set dependencies')
        }
        return out
      },
      swap(value, entry) {
        if (!isObj(value) || !Array.isArray(value.cards)) return value
        return {
          ...value,
          cards: value.cards.map((e) => (isObj(e) && typeof e.card === 'string' ? { ...e, card: entry(e.card, 'cards:card') } : e))
        }
      }
    }
  }
  if (pageType === 'cards:deck') {
    return {
      uses(value) {
        const out: EntryRef[] = []
        const seen = new Set<string>()
        const d = readDeckData(value, 'Deck')
        for (const e of d.cards) pushRef(out, seen, 'cards:card', e.card)
        if (d.owner && 'character' in d.owner) pushRef(out, seen, 'sheet', d.owner.character)
        else if (d.owner && 'agent' in d.owner) pushRef(out, seen, 'agent', d.owner.agent)
        return out
      },
      swap(value, entry) {
        if (!isObj(value)) return value
        const swapList = (list: unknown) =>
          Array.isArray(list) ? list.map((e) => (isObj(e) && typeof e.card === 'string' ? { ...e, card: entry(e.card, 'cards:card') } : e)) : list
        const next: Record<string, unknown> = {
          ...value,
          ...(Array.isArray(value.cards) ? { cards: swapList(value.cards) } : {})
        }
        if (isObj(next.owner)) {
          if (typeof next.owner.character === 'string' && next.owner.character) {
            next.owner = { ...next.owner, character: entry(next.owner.character, 'sheet') }
          } else if (typeof next.owner.agent === 'string' && next.owner.agent) {
            next.owner = { ...next.owner, agent: entry(next.owner.agent, 'agent') }
          }
        }
        return next
      }
    }
  }
  return undefined
}

function collectMapLayerRefs(layers: MapLayer[], out: EntryRef[], seen: Set<string>): void {
  for (const obj of mapObjects(layers)) {
    if (obj.entry) {
      const k = pageKindOfType(obj.entry) ?? 'sheet'
      pushRef(out, seen, k, obj.entry)
    }
    if (obj.storyboardId) pushRef(out, seen, 'storyboard', obj.storyboardId)
    if (obj.graph) collectStoryboardRefs(obj.graph, out, seen)
    collectComponentListRefs(obj.comps, out, seen)
  }
}

function swapMapLayers(layers: MapLayer[], entry: Unpack['entry']): MapLayer[] {
  return layers.map((layer) => {
    if (layer.kind === 'group') return { ...layer, layers: swapMapLayers(layer.layers, entry) }
    if (layer.kind === 'object') {
      const k = layer.entry ? (pageKindOfType(layer.entry) ?? 'sheet') : null
      return {
        ...layer,
        ...(layer.entry && k ? { entry: entry(layer.entry, k) } : {}),
        ...(layer.storyboardId ? { storyboardId: entry(layer.storyboardId, 'storyboard') } : {}),
        ...(layer.graph ? { graph: swapStoryboardRefs(layer.graph, entry) } : {}),
        ...(layer.comps?.length ? { comps: swapComponentListRefs(layer.comps, entry) as typeof layer.comps } : {})
      }
    }
    return layer
  })
}

function collectTriggerRefs(
  triggers: readonly TriggerDef[] | undefined,
  out: EntryRef[],
  seen: Set<string>,
  localBoardIds?: ReadonlySet<string>
): void {
  for (const t of triggers ?? []) {
    collectConditionRefs(t.conditions, out, seen)
    for (const target of t.targets ?? []) {
      if (target.kind === 'board' && target.boardId && !localBoardIds?.has(target.boardId)) {
        pushRef(out, seen, 'storyboard', target.boardId)
      }
    }
  }
}

function swapTriggers(triggers: readonly TriggerDef[] | undefined, entry: Unpack['entry']): TriggerDef[] | undefined {
  if (!triggers?.length) return triggers as TriggerDef[] | undefined
  return triggers.map((t) => ({
    ...t,
    conditions: swapConditionRefs(t.conditions, entry) as TriggerDef['conditions'],
    targets: (t.targets ?? []).map((target) =>
      target.kind === 'board' && target.boardId
        ? { ...target, boardId: entry(target.boardId, 'storyboard') }
        : target
    )
  }))
}

export function mapPacking(): Packing {
  return {
    pack(id) {
      const found = maps.get(id)
      if (!found) throw new Error(`Map ${id} not found`)
      return found
    },
    uses(id) {
      const found = maps.get(id)
      if (!found) return []
      const out: EntryRef[] = []
      const seen = new Set<string>()
      collectMapLayerRefs(found.layers, out, seen)
      collectTriggerRefs(found.triggers, out, seen)
      for (const sub of found.generator ? subgraphIds(found.generator) : []) if (mapGraphStore.has(sub)) out.push({ kind: 'mapgraph', id: sub })
      return out
    },
    unpack(value, how) {
      if (!isObj(value)) throw new Error('The map in this bundle is damaged')
      const base = cleanMap(value, typeof value.id === 'string' && value.id ? value.id : 'map')
      const layers = swapMapLayers(base.layers, how.entry)
      const triggers = swapTriggers(base.triggers, how.entry)
      if (base.generator) base.generator = swapSubgraphs(base.generator, (sub) => how.entry(sub, 'mapgraph'))
      const taken = new Set(maps.list().map((m) => m.name.toLowerCase()))
      const name = how.replace ? base.name : freeName(base.name, (n) => taken.has(n.toLowerCase()))
      if (how.replace && maps.get(how.replace)) {
        return maps.save({ ...base, id: how.replace, name, layers, ...(triggers ? { triggers } : {}) }).id
      }
      const { id: _id, name: _n, updatedAt: _u, ...init } = base
      return maps.create(name, { ...init, layers, ...(triggers ? { triggers } : {}) }).id
    }
  }
}

interface WorldPack {
  name: string
  player: string | null
  rules: string
  tags: string[]
  flags: Record<string, string | number | boolean>
  launch?: WorldLaunch
  schema: WorldSchema
  entities: Record<string, Record<string, WorldEntity>>
  board: WorldPost[]
  mapUses: ReturnType<typeof worlds.mapUses>
  knowledge?: WorldKnowledge[]
  events?: WorldEvent[]
  factions?: StoredFaction[]
  npcs?: WorldNpc[]
  storyboards?: Storyboard[]
  saves?: ReturnType<typeof saves.list>
}

const FACTION_SEGMENT = 'faction'

function collectFactionRefs(f: StoredFaction, out: EntryRef[], seen: Set<string>): void {
  if (f.leaderSheet && !splitNpcRef(f.leaderSheet)) pushRef(out, seen, 'sheet', f.leaderSheet)
  for (const m of f.members ?? []) {
    if (!splitNpcRef(m)) pushRef(out, seen, 'sheet', m)
  }
}

function collectWorldEventRefs(ev: WorldEvent, out: EntryRef[], seen: Set<string>): void {
  if (ev.scope?.level === 'map' && ev.scope.refId) pushRef(out, seen, 'map', ev.scope.refId)
  for (const o of ev.outcomes ?? []) {
    if (o.storyboardId) pushRef(out, seen, 'storyboard', o.storyboardId)
    if (o.graph) collectStoryboardRefs(o.graph, out, seen)
  }
}

function remapWorldEvent(ev: WorldEvent, targetWorld: string, entry: Unpack['entry']): WorldEvent {
  return {
    ...ev,
    worldId: targetWorld,
    scope:
      ev.scope?.level === 'map' && ev.scope.refId
        ? { ...ev.scope, refId: entry(ev.scope.refId, 'map') }
        : ev.scope?.refId?.includes('/')
          ? { ...ev.scope, refId: `${targetWorld}/${ev.scope.refId.split('/').pop()}` }
          : ev.scope,
    outcomes: (ev.outcomes ?? []).map((o) => ({
      ...o,
      ...(o.storyboardId ? { storyboardId: entry(o.storyboardId, 'storyboard') } : {}),
      ...(o.graph ? { graph: { ...swapStoryboardRefs(o.graph, entry), worldId: targetWorld } } : {})
    }))
  }
}

export function worldPacking(): Packing {
  return {
    pack(id, opts?: Record<string, unknown>) {
      const npcRef = splitNpcRef(id)
      if (npcRef) {
        const npc = npcs.get(npcRef.id, npcRef.world, 'play')
        return { worldId: npcRef.world, segment: NPC_SEGMENT, key: npc.id, npc }
      }
      if (id.includes('/')) {
        const [w, segment, ...rest] = id.split('/')
        const key = rest.join('/')
        if (!w || !segment || !key) throw new Error(`Record ${id} not found`)
        if (segment === FACTION_SEGMENT) {
          const faction = factions.get(key, w, 'template')
          return { worldId: w, segment: FACTION_SEGMENT, key: faction.id, faction }
        }
        if (segment === KNOWLEDGE_SEGMENT) {
          const entry = knowledge.get(w, key)
          return { worldId: w, segment: KNOWLEDGE_SEGMENT, key: entry.id, knowledge: entry }
        }
        if (segment === EVENT_SEGMENT) {
          const event = worldEvents.get(key, w)
          return { worldId: w, segment: EVENT_SEGMENT, key: event.id, event }
        }
        const ent = worlds.get(w, segment, key, true, 'template')
        if (!ent) throw new Error(`Record ${id} not found`)
        return { worldId: w, typeKey: segment, key, name: String(ent.Name ?? key), entity: ent }
      }
      const meta = worlds.meta(id)
      const schema = worlds.schema(id)
      const entities: Record<string, Record<string, WorldEntity>> = {
        [REGION_TYPE_KEY]: worlds.entities(id, REGION_TYPE_KEY, true, 'template'),
        [PLACE_TYPE_KEY]: worlds.entities(id, PLACE_TYPE_KEY, true, 'template')
      }
      for (const typeKey of Object.keys(schema.types)) {
        entities[typeKey] = worlds.entities(id, typeKey, true, 'template')
      }
      const includeSaves = Boolean(opts?.includeSaves)
      const pack: WorldPack = {
        name: meta.name,
        player: meta.player ?? null,
        rules: meta.rules ?? '',
        tags: meta.tags ?? [],
        flags: meta.flags ?? {},
        ...(meta.launch ? { launch: meta.launch } : {}),
        schema,
        entities,
        board: worlds.board(id),
        mapUses: worlds.mapUses(id),
        knowledge: knowledge.list(id),
        events: worldEvents.listDefinitions(id),
        factions: factions.list(id, 'template'),
        npcs: npcs.list(id, 'template'),
        storyboards: storyboards.list(id),
        ...(includeSaves ? { saves: saves.list().filter((s) => s.world === id) } : {})
      }
      return pack
    },
    uses(id) {
      const npcRef = splitNpcRef(id)
      if (npcRef) {
        const out: EntryRef[] = []
        const seen = new Set<string>()
        const npc = npcs.find(npcRef.id, npcRef.world, 'play')
        if (npc?.image) pushRef(out, seen, 'asset', npc.image)
        collectAvatarRef(npc?.avatarRef, out, seen)
        if (npc?.lootTableId) pushRef(out, seen, 'loot_table', npc.lootTableId)
        for (const val of Object.values(npc?.values ?? {})) {
          for (const r of refsIn(val)) {
            if (r.kind === 'repo' || r.kind === 'page') pushRef(out, seen, r.kind, r.ref)
          }
        }
        return out
      }
      if (id.includes('/')) {
        const [w, segment, ...rest] = id.split('/')
        const key = rest.join('/')
        const out: EntryRef[] = []
        const seen = new Set<string>()
        if (!w || !segment || !key) return out
        if (segment === FACTION_SEGMENT) {
          const f = factions.find(key, w, 'template')
          if (f) collectFactionRefs(f, out, seen)
        } else if (segment === EVENT_SEGMENT) {
          const ev = worldEvents.find(key, w)
          if (ev) collectWorldEventRefs(ev, out, seen)
        } else if (segment === REGION_TYPE_KEY && worlds.exists(w)) {
          const regions = worlds.entities(w, REGION_TYPE_KEY, true, 'template')
          for (const [rKey, r] of Object.entries(regions)) {
            if (rKey !== key && r.Parent === key) pushRef(out, seen, 'world', `${w}/${REGION_TYPE_KEY}/${rKey}`)
          }
          const places = worlds.entities(w, PLACE_TYPE_KEY, true, 'template')
          for (const [pKey, p] of Object.entries(places)) {
            if (p.Region === key) pushRef(out, seen, 'world', `${w}/${PLACE_TYPE_KEY}/${pKey}`)
          }
        } else if (segment === PLACE_TYPE_KEY && worlds.exists(w)) {
          const places = worlds.entities(w, PLACE_TYPE_KEY, true, 'template')
          const p = places[key]
          if (p && typeof p.Files === 'string') {
            for (const r of refsIn(p.Files)) {
              if (r.kind === 'sheet' || r.kind === 'page' || r.kind === 'agent') pushRef(out, seen, r.kind, r.ref)
            }
          }
          for (const [cKey, child] of Object.entries(places)) {
            if (cKey !== key && child.Inside === key) pushRef(out, seen, 'world', `${w}/${PLACE_TYPE_KEY}/${cKey}`)
          }
        }
        return out
      }
      const out: EntryRef[] = []
      const seen = new Set<string>()
      const meta = worlds.meta(id)
      if (meta.player && !splitNpcRef(meta.player)) pushRef(out, seen, 'sheet', meta.player)
      if (meta.launch?.startingMap) pushRef(out, seen, 'map', meta.launch.startingMap)
      const localBoards = storyboards.list(id)
      const localBoardIds = new Set(localBoards.map((sb) => sb.id))
      for (const sb of localBoards) collectStoryboardRefs(sb, out, seen)
      for (const sId of meta.launch?.openingStoryboardIds ?? []) {
        if (!localBoardIds.has(sId)) pushRef(out, seen, 'storyboard', sId)
      }
      for (const p of Object.values(worlds.entities(id, PLACE_TYPE_KEY, true, 'template'))) {
        if (typeof p.Files === 'string') {
          for (const r of refsIn(p.Files)) {
            if (r.kind === 'sheet' || r.kind === 'page' || r.kind === 'agent') pushRef(out, seen, r.kind, r.ref)
          }
        }
      }
      for (const f of factions.list(id, 'template')) collectFactionRefs(f, out, seen)
      for (const ev of worldEvents.listDefinitions(id)) collectWorldEventRefs(ev, out, seen)
      for (const npc of npcs.list(id, 'template')) {
        if (npc.image) pushRef(out, seen, 'asset', npc.image)
        collectAvatarRef(npc.avatarRef, out, seen)
        if (npc.lootTableId) pushRef(out, seen, 'loot_table', npc.lootTableId)
        for (const val of Object.values(npc.values)) {
          for (const r of refsIn(val)) {
            if (r.kind === 'repo' || r.kind === 'page') pushRef(out, seen, r.kind, r.ref)
          }
        }
      }
      for (const u of worlds.mapUses(id)) {
        pushRef(out, seen, 'map', u.map)
        if (u.instance?.layers) collectMapLayerRefs(u.instance.layers, out, seen)
        if (u.instance?.triggers) collectTriggerRefs(u.instance.triggers, out, seen, localBoardIds)
        for (const sId of Object.keys(u.stand ?? {})) {
          if (!splitNpcRef(sId)) pushRef(out, seen, 'sheet', sId)
        }
      }
      return out
    },
    unpack(value, how) {
      if (!isObj(value)) throw new Error('The world in this bundle is damaged')
      const targetWorldOf = () => {
        const fromReplace = how.replace?.split('/')[0]
        if (fromReplace && worlds.exists(fromReplace)) return fromReplace
        if (how.targetWorld && worlds.exists(how.targetWorld)) return how.targetWorld
        return worlds.list()[0]?.id
      }
      const remapActor = (worldId: string, actorRef: string): string => {
        const split = splitNpcRef(actorRef)
        if (split) return npcActorId(worldId, split.id)
        return how.entry(actorRef, 'sheet')
      }
      if (value.segment === NPC_SEGMENT && isObj(value.npc)) {
        const targetWorld = targetWorldOf()
        if (!targetWorld) throw new Error('Create or select a world first to import a world NPC.')
        const rawNpc = value.npc as Record<string, unknown>
        const image = typeof rawNpc.image === 'string' && rawNpc.image ? how.entry(rawNpc.image, 'asset') : null
        const avatarRef = 'avatarRef' in rawNpc ? swapAvatarRef(rawNpc.avatarRef, how.entry) : undefined
        const saved = npcs.saveTemplate(targetWorld, { ...rawNpc, image, ...(avatarRef !== undefined ? { avatarRef } : {}) })
        return npcActorId(targetWorld, saved.id)
      }
      if (value.segment === FACTION_SEGMENT && isObj(value.faction)) {
        const targetWorld = targetWorldOf()
        if (!targetWorld) throw new Error('Create or select a world first to import a faction.')
        const f = value.faction as unknown as StoredFaction
        const saved = factions.save(
          {
            ...f,
            ...(f.leaderSheet ? { leaderSheet: remapActor(targetWorld, f.leaderSheet) } : {}),
            ...(f.members?.length ? { members: f.members.map((m) => remapActor(targetWorld, m)) } : {})
          },
          targetWorld,
          how.replace?.split('/')[2] ?? null
        )
        return `${targetWorld}/${FACTION_SEGMENT}/${saved.id}`
      }
      if (value.segment === KNOWLEDGE_SEGMENT && isObj(value.knowledge)) {
        const targetWorld = targetWorldOf()
        if (!targetWorld) throw new Error('Create or select a world first to import world knowledge.')
        const k = value.knowledge as unknown as WorldKnowledge
        const saved = knowledge.save(targetWorld, k, how.replace?.split('/')[2] ?? null)
        return knowledgePart(targetWorld, saved.id)
      }
      if (value.segment === EVENT_SEGMENT && isObj(value.event)) {
        const targetWorld = targetWorldOf()
        if (!targetWorld) throw new Error('Create or select a world first to import a world event.')
        const ev = value.event as unknown as WorldEvent
        const saved = worldEvents.save(remapWorldEvent(ev, targetWorld, how.entry), how.replace?.split('/')[2] ?? null)
        return eventLink(targetWorld, saved.id)
      }
      if (typeof value.typeKey === 'string' && typeof value.key === 'string' && isObj(value.entity)) {
        const targetWorld = targetWorldOf()
        if (!targetWorld) throw new Error('Create or select a world first to import a single world record.')
        worlds.put(targetWorld, value.typeKey, value.key, value.entity as WorldEntity, 'template')
        return `${targetWorld}/${value.typeKey}/${value.key}`
      }
      const raw = value as unknown as WorldPack
      const taken = new Set(worlds.list().map((w) => w.name.toLowerCase()))
      const name = how.replace ? raw.name : freeName(raw.name || 'Imported World', (n) => taken.has(n.toLowerCase()))
      const target = how.replace && worlds.exists(how.replace)
        ? worlds.saveSchema(how.replace, raw.schema)
        : worlds.create(name, raw.schema)
      if (how.replace && worlds.exists(target.id)) worlds.rename(target.id, name)
      const remapActorId = (actorRef: string): string => remapActor(target.id, actorRef)
      const localBoardIds = new Set(
        (Array.isArray(raw.storyboards) ? raw.storyboards : [])
          .map((sb) => (sb && typeof sb.id === 'string' ? sb.id : ''))
          .filter(Boolean)
      )
      const boardAwareEntry: Unpack['entry'] = (refId, kind) => {
        if (kind === 'storyboard' && localBoardIds.has(refId)) return refId
        return how.entry(refId, kind)
      }
      if (Array.isArray(raw.storyboards)) {
        for (const sb of raw.storyboards) {
          if (!sb || typeof sb !== 'object') continue
          const swapped = swapStoryboardRefs(sb, boardAwareEntry, sb.worldId ?? '')
          storyboards.save(target.id, { ...swapped, id: sb.id, worldId: target.id })
        }
      }
      if (raw.player) worlds.setPlayer(target.id, remapActorId(raw.player))
      if (raw.tags?.length) worlds.setTags(target.id, raw.tags)
      if (raw.flags && Object.keys(raw.flags).length) worlds.setFlags(target.id, raw.flags)
      if (raw.launch) {
        worlds.setLaunch(target.id, {
          ...raw.launch,
          startingMap: raw.launch.startingMap ? how.entry(raw.launch.startingMap, 'map') : null,
          openingStoryboardIds: (raw.launch.openingStoryboardIds ?? []).map((sId) => boardAwareEntry(sId, 'storyboard'))
        })
      }
      for (const [typeKey, records] of Object.entries(raw.entities ?? {})) {
        if (!raw.schema.types[typeKey] && typeKey !== PLACE_TYPE_KEY && typeKey !== REGION_TYPE_KEY) continue
        for (const [key, ent] of Object.entries(records ?? {})) {
          if (typeKey === PLACE_TYPE_KEY && typeof ent.Files === 'string' && ent.Files) {
            const remappedFiles = ent.Files.replace(/@(sheet|page|agent):([^\s]+)/g, (_, kind: string, refId: string) => `@${kind}:${how.entry(refId, kind)}`)
            worlds.put(target.id, typeKey, key, { ...ent, Files: remappedFiles }, 'template')
          } else {
            worlds.put(target.id, typeKey, key, ent, 'template')
          }
        }
      }
      for (const k of Array.isArray(raw.knowledge) ? raw.knowledge : []) knowledge.save(target.id, k)
      for (const npc of Array.isArray(raw.npcs) ? raw.npcs : []) {
        const avatarRef = npc.avatarRef ? (swapAvatarRef(npc.avatarRef, how.entry) as typeof npc.avatarRef) : undefined
        npcs.saveTemplate(target.id, {
          ...npc,
          image: npc.image ? how.entry(npc.image, 'asset') : null,
          ...(avatarRef !== undefined ? { avatarRef } : {}),
          ...(npc.lootTableId ? { lootTableId: how.entry(npc.lootTableId, 'loot_table') } : {})
        })
      }
      for (const f of Array.isArray(raw.factions) ? raw.factions : []) {
        factions.save(
          {
            ...f,
            ...(f.leaderSheet ? { leaderSheet: remapActorId(f.leaderSheet) } : {}),
            ...(f.members?.length ? { members: f.members.map(remapActorId) } : {})
          },
          target.id
        )
      }
      for (const ev of Array.isArray(raw.events) ? raw.events : []) {
        worldEvents.save(remapWorldEvent(ev, target.id, boardAwareEntry))
      }
      if (Array.isArray(raw.board)) {
        for (const post of raw.board) {
          worlds.post(target.id, post.author ?? 'Unknown', post.to ?? 'ALL', post.message ?? '')
        }
      }
      if (Array.isArray(raw.mapUses)) {
        const remappedUses = raw.mapUses.map((u) => ({
          ...u,
          map: how.entry(u.map, 'map'),
          ...(u.instance
            ? {
                instance: {
                  ...u.instance,
                  layers: swapMapLayers(u.instance.layers, boardAwareEntry),
                  ...(u.instance.triggers ? { triggers: swapTriggers(u.instance.triggers, boardAwareEntry) } : {}),
                  ...(u.instance.generator
                    ? { generator: swapSubgraphs(u.instance.generator, (sub) => how.entry(sub, 'mapgraph')) }
                    : {})
                }
              }
            : {}),
          stand: Object.fromEntries(Object.entries(u.stand ?? {}).map(([sId, st]) => [remapActorId(sId), st]))
        }))
        worlds.saveMapUses(target.id, remappedUses)
      }
      return target.id
    }
  }
}

export function agentPacking(): Packing {
  return {
    pack(id) {
      const a = agentAccess.get(id)
      if (!a) throw new Error(`Agent ${id} not found`)
      const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, private: _p, world: _w, folder: _f, workspace: _ws, ...portable } = a as AgentProfile & { world?: unknown }
      return portable
    },
    uses(id) {
      const a = agentAccess.get(id)
      if (!a) return []
      const out: EntryRef[] = []
      const seen = new Set<string>()
      pushRef(out, seen, 'theme', a.theme)
      pushRef(out, seen, 'style', a.reasoningStyle)
      if (a.sheet) pushRef(out, seen, pageKindOfType(a.sheet) ?? 'sheet', a.sheet)
      for (const s of a.sheets ?? []) pushRef(out, seen, pageKindOfType(s) ?? 'sheet', s)
      collectAvatarRef(a.look?.avatar, out, seen)
      return out
    },
    unpack(value, how) {
      if (!isObj(value)) throw new Error('The agent in this bundle is damaged')
      const next: Record<string, unknown> = { ...value }
      delete next.id
      delete next.createdAt
      delete next.updatedAt
      delete next.createdBy
      delete next.private
      delete next.world
      delete next.folder
      delete next.workspace
      if (typeof next.theme === 'string' && next.theme) next.theme = how.entry(next.theme, 'theme')
      if (typeof next.reasoningStyle === 'string' && next.reasoningStyle) next.reasoningStyle = how.entry(next.reasoningStyle, 'style')
      if (typeof next.sheet === 'string' && next.sheet) next.sheet = how.entry(next.sheet, pageKindOfType(next.sheet) ?? 'sheet')
      if (Array.isArray(next.sheets)) next.sheets = next.sheets.map((s) => (typeof s === 'string' ? how.entry(s, 'sheet') : s))
      if (isObj(next.look) && 'avatar' in next.look) {
        next.look = { ...next.look, avatar: swapAvatarRef(next.look.avatar, how.entry) }
      }
      const rawName = typeof next.name === 'string' && next.name.trim() ? next.name.trim() : 'Imported Agent'
      const taken = new Set(agentAccess.list().map((a) => a.name.toLowerCase()))
      const name = how.replace ? rawName : freeName(rawName, (n) => taken.has(n.toLowerCase()))
      return agentAccess.save({ ...(next as Record<string, unknown>), ...(how.replace ? { id: how.replace } : {}), name } as unknown as Parameters<typeof agentAccess.save>[0]).id
    }
  }
}

export { defId, tagStore }
