import { placedKey } from '@shared/effects'
import type { Catalog, ComponentRecord, EntityRecord } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { mapObjects, type MapData } from '@shared/maps'
import { builtRecord, mapOfStateKey } from './placedRecords'
import { isNode, type Node } from './pieceLists'

const isItemRecord = (v: unknown): v is ComponentRecord => isNode(v) && typeof v.type === 'string' && typeof v.uid === 'string'

/** Writes one old object record into the pieces that now own it: a lock keeps locked, a container its gold, items and whether it was filled. */
function intoPieces(record: EntityRecord, old: Node): boolean {
  let moved = false
  for (const piece of record.comps) {
    if (piece.type === 'lockable' && typeof old.locked === 'boolean') {
      piece.state = { ...piece.state, locked: old.locked }
      moved = true
    }
    if (piece.type === 'container' && (old.initialized === true || Array.isArray(old.items) || typeof old.gold === 'number')) {
      const gold = typeof old.gold === 'number' && Number.isFinite(old.gold) ? Math.max(0, Math.round(old.gold)) : 0
      piece.state = { ...piece.state, gold, ...(old.initialized === true ? { filled: true } : {}) }
      piece.comps = [...piece.comps, ...(Array.isArray(old.items) ? old.items.filter(isItemRecord) : [])]
      moved = true
    }
  }
  return moved
}

/**
 * The save's old per-object records (`objects[mapStateKey][objectId]`: locked, looted, gold, items, initialized) move into the
 * placed object's own Lockable and Container state in `placed`, built from the map's object when it has no saved record yet.
 * `looted` is dropped: an empty container is simply empty. The `objects` record goes.
 */
export function moveObjectState(save: GameSave, raw: Record<string, unknown>, mapById: (id: string) => MapData | null, cat: Catalog): { save: GameSave; count: number } {
  const objects = isNode(raw.objects) ? raw.objects : {}
  const placed = { ...save.placed }
  let count = 0
  for (const [stateKey, perMap] of Object.entries(objects)) {
    if (!isNode(perMap)) continue
    for (const [objectId, old] of Object.entries(perMap)) {
      if (!isNode(old)) continue
      count++
      const mapId = mapOfStateKey(stateKey)
      const storageKey = placedKey({ map: stateKey, id: objectId })
      const object = mapById(mapId) ? mapObjects(mapById(mapId)!.layers).find((o) => o.id === objectId) : undefined
      const record = placed[storageKey] ? structuredClone(placed[storageKey]) : object ? builtRecord(placedKey({ map: mapId, id: objectId }), object.name, object.comps ?? [], cat) : null
      if (record && intoPieces(record, old)) placed[storageKey] = record
    }
  }
  return { save: { ...save, placed }, count }
}

/** True when the raw save file has no old object records left. */
export const objectStateClean = (raw: Record<string, unknown>): boolean => !isNode(raw.objects) || Object.keys(raw.objects).length === 0
