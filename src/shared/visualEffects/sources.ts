import { isBuiltinLightId } from './lightRigs'
import type { VisualEffectGroup } from './types'

/**
 * Effects that live in a library store instead of the built-in registry are referenced as `<prefix>:<id>`
 * (e.g. `vfx:torch_flame`, `light:rim_gold`). Each store registers its prefix and group from its own file.
 */
export interface VisualEffectSource {
  prefix: string
  group: VisualEffectGroup
  /** The Data Kind its entries export and import as. */
  kind: string
  /** Built-in effect ids (placed without a prefix) that this store can hold a customised copy of. */
  customises?: (id: string) => boolean
}

const sources = new Map<string, VisualEffectSource>()

export function registerVisualEffectSource(source: VisualEffectSource): void {
  sources.set(source.prefix, source)
}

/** The source an effect id belongs to and its key inside that store, or null for a built-in effect. */
export function visualEffectSourceOf(id: string): { source: VisualEffectSource; key: string } | null {
  const at = id.indexOf(':')
  if (at <= 0) return null
  const source = sources.get(id.slice(0, at))
  const key = id.slice(at + 1)
  return source && key ? { source, key } : null
}

/** The store that holds this effect: its own sourced id, or a built-in id a store can customise. */
export function visualEffectOwnerOf(id: string): { source: VisualEffectSource; key: string } | null {
  const sourced = visualEffectSourceOf(id)
  if (sourced) return sourced
  const owner = [...sources.values()].find((s) => s.customises?.(id))
  return owner ? { source: owner, key: id } : null
}

export function visualEffectSourcesInGroup(group: VisualEffectGroup): VisualEffectSource[] {
  return [...sources.values()].filter((s) => s.group === group)
}

export function sourcedEffectId(prefix: string, key: string): string {
  return `${prefix}:${key}`
}

registerVisualEffectSource({ prefix: 'vfx', group: 'atmosphere', kind: 'vfx' })
registerVisualEffectSource({ prefix: 'light', group: 'lighting', kind: 'light_rig', customises: isBuiltinLightId })
