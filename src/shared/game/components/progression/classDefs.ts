import type { GameEntity } from '../../core'
import { parseClassTemplateDef, type ClassTemplateDef } from '../../defs/classes'
import { CLASS_TEMPLATES } from '../../templateKinds'

/** Every class definition in the entity's catalog. */
export function classDefsOf(entity: GameEntity | null | undefined): ClassTemplateDef[] {
  const all = entity?.catalog.templates?.(CLASS_TEMPLATES) ?? {}
  return Object.entries(all).map(([id, raw]) => parseClassTemplateDef({ ...(raw as Record<string, unknown>), id }))
}

export function classDefOf(entity: GameEntity | null | undefined, classId: string): ClassTemplateDef | null {
  const raw = entity?.catalog.template(CLASS_TEMPLATES, classId)
  if (!raw) return null
  return parseClassTemplateDef({ ...(raw as Record<string, unknown>), id: classId })
}

/** Every signal some class's clutch trigger listens to. */
export function clutchSignalsOf(entity: GameEntity | null | undefined): string[] {
  return [...new Set(classDefsOf(entity).flatMap((def) => def.clutchTriggers.map((t) => t.signal)))]
}
