import { createHash } from 'node:crypto'
import type { MapData, WorldMapUse } from '@shared/maps'

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value ?? null)).digest('hex')

export function templateHashes(map: MapData): Record<string, string> {
  const hashes: Record<string, string> = {}
  for (const [field, value] of Object.entries(map)) {
    hashes[field] = hash(value)
    if (Array.isArray(value)) for (const item of value) {
      if (item?.id) hashes[field + '/' + item.id] = hash(item)
    }
  }
  return hashes
}

/** Update untouched template records. Local additions, edits and deletions win. */
export function refreshTemplate(use: WorldMapUse, template: MapData, reset: boolean): WorldMapUse {
  if (reset) return { ...use, instance: template, triggers: template.triggers, templateHashes: templateHashes(template) }
  const before = use.templateHashes
  if (!before) throw new Error('Cannot merge template changes without a recorded baseline for ' + use.map)
  const instance = use.instance
  const merge = <T extends { id: string }>(field: string, local: T[], incoming: T[]): T[] => {
    const fresh = new Map(incoming.map(item => [item.id, item]))
    const kept = local.flatMap(item => {
      const key = field + '/' + item.id
      const next = fresh.get(item.id)
      fresh.delete(item.id)
      if (before[key] !== hash(item)) return [item]
      return next ? [next] : []
    })
    return [...kept, ...incoming.filter(item => fresh.has(item.id) && !before[field + '/' + item.id])]
  }
  const next = { ...template }
  for (const [field, value] of Object.entries(instance)) {
    if (field !== 'updatedAt' && before[field] !== hash(value)) Object.assign(next, { [field]: value })
  }
  if (before.layers !== hash(instance.layers)) next.layers = merge('layers', instance.layers, template.layers)
  next.spawners = merge('spawners', instance.spawners ?? [], template.spawners ?? [])
  next.beingPlacements = merge('beingPlacements', instance.beingPlacements ?? [], template.beingPlacements ?? [])
  const triggers = merge('triggers', use.triggers ?? [], template.triggers ?? [])
  return { ...use, instance: next, triggers, templateHashes: templateHashes(template) }
}
