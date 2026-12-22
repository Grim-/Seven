import '@shared/game/components'
import { createComponent, GameEntity, type Catalog, type ComponentDef, type EntityRecord } from '@shared/game/core'

/** The map a save's per-map state key belongs to (`yard`, `yard@instance` or a place key). */
export const mapOfStateKey = (key: string): string => {
  if (key.startsWith('place:')) {
    const parsed: unknown = JSON.parse(key.slice('place:'.length))
    return Array.isArray(parsed) && typeof parsed[1] === 'string' ? parsed[1] : key
  }
  return key.split('@')[0]
}

/** A placed object's record built fresh from its authored pieces, as play would build it. */
export function builtRecord(uid: string, name: string, defs: ComponentDef[], cat: Catalog): EntityRecord {
  const entity = new GameEntity(uid, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    if (made) entity.add(made)
  }
  return entity.toRecord()
}
