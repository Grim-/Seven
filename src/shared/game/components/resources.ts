import { GameEntity, type Catalog, type EntityRecord } from '../core'
import { Body } from './Body'
import { Resource } from './Resource'

export interface ResourceView {
  stat: string
  label: string
  current: number
  max: number
  colour: string | null
}

export function resourcesOf(entity: GameEntity): ResourceView[] {
  return entity.comps
    .filter((c): c is Resource => c instanceof Resource)
    .map((r) => {
      const def = entity.catalog.stat(r.stat)
      const current = r instanceof Body && r.isDead ? 0 : r.get()
      return { stat: r.stat, label: def?.label ?? r.stat, current, max: r.max(), colour: def?.colour ?? null }
    })
}

/** What holds an entity's health, when it has any: its Body, else a plain Health resource. */
export const healthOf = (entity: GameEntity): Resource | null => entity.comp(Body) ?? Resource.of(entity, 'health')

/** Reads live Health (`cur`, `max`, `dead`) from a Game-tab `EntityRecord` when present. */
export function recordHealth(
  record: EntityRecord | null | undefined,
  catalog: Catalog | null | undefined
): { cur: number; max: number; dead: boolean } | null {
  if (!record || !catalog) return null
  const hp = healthOf(GameEntity.fromRecord(record, catalog))
  if (!hp) return null
  const dead = hp instanceof Body ? hp.isDead : hp.get() <= 0
  return {
    cur: dead ? 0 : Math.max(0, Math.round(hp.get())),
    max: Math.max(0, Math.round(hp.max())),
    dead
  }
}

/** Reads a computed Stat value from a Game-tab `EntityRecord` when present. */
export function recordStat(
  record: EntityRecord | null | undefined,
  catalog: Catalog | null | undefined,
  statId: string
): number | null {
  if (!record || !catalog || !statId) return null
  const stats = GameEntity.fromRecord(record, catalog).comp(Body)
  return stats ? stats.value(statId) : null
}
