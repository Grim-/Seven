import type { EntityRecord } from '../core/GameEntity'
import { cleanEntityRecord } from '../../worldNpcs'
import { presenceOf, type PresenceRecord } from './presence'
import { nowhere } from './presences'

/** The one record of a unique thing in a save, and where it is. Keyed by `entity.uid`. */
export interface BeingRecord {
  entity: EntityRecord
  presence: PresenceRecord
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Reads a stored Being. A presence that can no longer be read becomes `nowhere` so the Being is never lost. */
export function cleanBeing(raw: unknown): BeingRecord | null {
  const v = obj(raw)
  const entity = cleanEntityRecord(v.entity)
  if (!entity) return null
  return { entity, presence: presenceOf(v.presence)?.toRecord() ?? nowhere() }
}

export function cleanBeings(raw: unknown): Record<string, BeingRecord> | undefined {
  const out: Record<string, BeingRecord> = {}
  for (const value of Object.values(obj(raw))) {
    const being = cleanBeing(value)
    if (being) out[being.entity.uid] = being
  }
  return Object.keys(out).length ? out : undefined
}
