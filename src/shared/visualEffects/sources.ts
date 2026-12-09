import type { VisualEffectGroup } from './types'

/**
 * Effects that live in a library store instead of the built-in registry are referenced as `<prefix>:<id>`
 * (e.g. `vfx:torch_flame`, `light:rim_gold`). Each store registers its prefix and group from its own file.
 */
export interface VisualEffectSource {
  prefix: string
  group: VisualEffectGroup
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

export function visualEffectSourcesInGroup(group: VisualEffectGroup): VisualEffectSource[] {
  return [...sources.values()].filter((s) => s.group === group)
}

export function sourcedEffectId(prefix: string, key: string): string {
  return `${prefix}:${key}`
}

registerVisualEffectSource({ prefix: 'vfx', group: 'atmosphere' })
registerVisualEffectSource({ prefix: 'light', group: 'lighting' })
