import { placedKey } from '@shared/effects'
import '@shared/game/components'
import { createComponent, type Catalog, type ComponentDef, type ComponentRecord, type EntityRecord } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { mapObjects, type MapData } from '@shared/maps'
import { childrenOf, isNode, isPieceOf, isRecordNode, paramsOf, stateOf, walkPieceLists, type Converted, type Node } from './pieceLists'
import { builtRecord, mapOfStateKey } from './placedRecords'

export { isNode }

/** The pieces Body replaced. */
const OLD = new Set(['stats', 'health', 'mortality', 'destructible', 'flammable'])
/** Save object fields Body state replaced: `hp` and `destroyed` move onto the placed object's Body; `burning` already lives in its burn flag. */
export const OLD_OBJECT_FIELDS: readonly string[] = ['hp', 'destroyed', 'burning']

export type ResistOf = (damageType: string) => string

const isOld = isPieceOf(OLD)
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())) : [])

function bodyParams(found: Record<string, Node>, resistOf: ResistOf): Node {
  const health = found.health ? paramsOf(found.health) : {}
  const stats = found.stats ? paramsOf(found.stats) : {}
  const mortality = found.mortality ? paramsOf(found.mortality) : null
  const destructible = found.destructible ? paramsOf(found.destructible) : null
  const stat = typeof health.stat === 'string' && health.stat ? health.stat : 'health'
  const base: Record<string, number> = { ...(isNode(stats.base) ? (stats.base as Record<string, number>) : {}) }
  const out: Node = { ...health, stat, base }
  if (destructible) {
    const maxHp = Number(destructible.maxHp)
    if (base[stat] === undefined) base[stat] = Number.isFinite(maxHp) ? Math.max(1, Math.round(maxHp)) : 15
    for (const t of list(destructible.immuneTo)) base[resistOf(t)] = 1
    for (const t of list(destructible.vulnerableTo)) base[resistOf(t)] = -1
    out.downFlag = typeof destructible.brokenFlag === 'string' ? destructible.brokenFlag : 'broken'
    out.downMessage = typeof destructible.breakMessage === 'string' ? destructible.breakMessage : ''
  }
  if (mortality) {
    out.lootable = mortality.lootable !== false
    out.revivable = mortality.resurrectable !== false
  }
  return out
}

function flammableTrait(flammable: Node): ComponentDef {
  const p = paramsOf(flammable)
  const ignites = list(p.ignitesOn)
  const types = ignites.length ? ignites : ['fire']
  const is = (value: string) => ({ type: 'is', field: 'type', value })
  return {
    type: 'trait',
    id: 'flammable',
    label: 'Flammable',
    description: typeof p.burnMessage === 'string' ? p.burnMessage : '',
    tags: ['flammable'],
    comps: [
      {
        type: 'reaction',
        id: 'catch_fire',
        signal: 'OnHurt',
        when: [types.length === 1 ? is(types[0]) : { type: 'any', conditions: types.map(is) }],
        target: 'self',
        comps: [
          { type: 'world.setFlag', on: 'OnUse', flag: typeof p.burnFlag === 'string' && p.burnFlag ? p.burnFlag : 'burned', value: 'true', scope: 'own' },
          ...(p.destroysOnBurn !== false ? [{ type: 'action.kill', on: 'OnUse', who: 'target' }] : [])
        ]
      }
    ]
  }
}

const recordOf = (def: ComponentDef): ComponentRecord => {
  const made = createComponent(def)
  if (!made) throw new Error('Could not build the ' + def.type + ' piece.')
  return made.toJSON()
}

/** One list of pieces: the old ones become one Body at the first one's place, and Flammable a trait at its own. */
function convertList(items: unknown[], resistOf: ResistOf): unknown[] {
  const old = items.filter(isOld) as Node[]
  const found = Object.fromEntries(old.map((n) => [String(n.type), n])) as Record<string, Node>
  const asRecords = old.some(isRecordNode)
  const physical = Boolean(found.stats || found.health || found.destructible)
  const bodyDef: ComponentDef = { type: 'body', ...bodyParams(found, resistOf) }
  const body = (): unknown => {
    if (!asRecords) return bodyDef
    const record = recordOf(bodyDef)
    const firstUid = old.find((n) => (n.type === 'stats' || n.type === 'health' || n.type === 'destructible') && isRecordNode(n))?.uid
    const healthState = found.health ? stateOf(found.health) : {}
    const statsState = found.stats ? stateOf(found.stats) : {}
    return {
      ...record,
      uid: typeof firstUid === 'string' ? firstUid : record.uid,
      state: { ...record.state, ...healthState, ...(isNode(statsState.base) ? { base: statsState.base } : {}) },
      comps: old.flatMap(childrenOf)
    }
  }
  const trait = (n: Node): unknown => (asRecords ? recordOf(flammableTrait(n)) : flammableTrait(n))
  let placedBody = false
  return items.flatMap((item) => {
    if (!isOld(item)) return [item]
    const n = item as Node
    if (n.type === 'flammable') return [trait(n)]
    if (placedBody || !physical) return []
    placedBody = true
    return [body()]
  })
}

/** Walks any stored value and converts every piece list in it (characters, occupants, forms, templates, map objects). */
export function convertBodyPieces(value: unknown, resistOf: ResistOf): Converted {
  return walkPieceLists(value, isOld, (items) => convertList(items, resistOf))
}


/**
 * Saved object damage (`hp`, `destroyed` in the raw save file) becomes the placed object's own Body state,
 * so it keeps its damage and broken state; the old fields are dropped.
 */
export function moveObjectHealth(
  save: GameSave,
  raw: Record<string, unknown>,
  mapById: (id: string) => MapData | null,
  cat: Catalog,
  resistOf: ResistOf
): { save: GameSave; count: number } {
  const objects = isNode(raw.objects) ? (raw.objects as Record<string, unknown>) : {}
  let count = 0
  const placed = { ...save.placed }
  for (const [stateKey, perMap] of Object.entries(objects)) {
    if (!isNode(perMap)) continue
    for (const [objectId, rawState] of Object.entries(perMap)) {
      if (!isNode(rawState) || !OLD_OBJECT_FIELDS.some((f) => f in rawState)) continue
      count++
      const hp = typeof rawState.hp === 'number' ? rawState.hp : null
      const down = rawState.destroyed === true
      if (hp === null && !down) continue
      const mapId = mapOfStateKey(stateKey)
      const map = mapById(mapId)
      const object = map ? mapObjects(map.layers).find((o) => o.id === objectId) : undefined
      const storageKey = placedKey({ map: stateKey, id: objectId })
      const kept = placed[storageKey] ? (convertBodyPieces(placed[storageKey], resistOf).value as EntityRecord) : null
      const record = kept ?? (object ? builtRecord(placedKey({ map: mapId, id: objectId }), object.name, object.comps ?? [], cat) : null)
      const bodyRecord = record?.comps.find((c) => c.type === 'body')
      if (!record || !bodyRecord) continue
      bodyRecord.state = { ...bodyRecord.state, current: down ? 0 : (hp ?? bodyRecord.state.current), ...(down ? { dead: true, cause: null } : {}) }
      placed[storageKey] = record
    }
  }
  // The rest of the old object record (locks, container contents) is carried through untouched for `object-state-v1` to move into its pieces.
  const objectsLeft = Object.fromEntries(
    Object.entries(objects).map(([k, perMap]) => [
      k,
      Object.fromEntries(Object.entries(isNode(perMap) ? perMap : {}).map(([id, s]) => [id, Object.fromEntries(Object.entries(isNode(s) ? s : {}).filter(([f]) => !OLD_OBJECT_FIELDS.includes(f)))]))
    ])
  )
  const carried: GameSave & { objects: Record<string, unknown> } = { ...save, placed, objects: objectsLeft }
  return { save: carried, count }
}
