import { normalizeTag } from '@shared/tags'
import type { FilterOption } from '../ui'

/** Every tag across `items`, most used first: filter options, and (as ids) tag suggestions. */
export function tagCounts(items: readonly { tags?: readonly string[] }[]): FilterOption[] {
  const counts = new Map<string, number>()
  for (const item of items) for (const t of new Set((item.tags ?? []).map(normalizeTag))) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
}

export function tagSuggestions(items: readonly { tags?: readonly string[] }[]): string[] {
  return tagCounts(items).map((t) => t.id)
}
