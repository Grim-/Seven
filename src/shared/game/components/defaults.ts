import { createComponent, type ComponentDef, type GameEntity } from '../core'
import { Resource } from './Resource'

export const DEFAULT_CHARACTER_COMPONENTS: readonly ComponentDef[] = [
  { type: 'stats', base: {} },
  { type: 'progression', level: 1, xp: 0, curve: 'standard' },
  { type: 'classes' },
  { type: 'traits' },
  { type: 'skills', ranks: {} },
  { type: 'tags', values: [] },
  { type: 'health', stat: 'health' },
  { type: 'resource', stat: 'stamina' },
  { type: 'buffs' },
  { type: 'abilities', comps: [] },
  { type: 'inventory', slots: 20 },
  { type: 'equipment' }
]

/**
 * Ensures every core structural component is present on a character entity,
 * without hardcoding innate abilities (abilities come from the base Ability kind,
 * character templates, classes, or equipped items).
 */
export function ensureCharacterDefaults(entity: GameEntity): boolean {
  let added = false
  for (const def of DEFAULT_CHARACTER_COMPONENTS) {
    const stat = typeof def.stat === 'string' ? def.stat : null
    const exists = stat
      ? entity.comps.some((c) => c instanceof Resource && c.stat === stat)
      : entity.comps.some((c) => c.type === def.type)
    if (!exists) {
      const made = createComponent(def)
      if (made && entity.add(made)) added = true
    }
  }
  return added
}
