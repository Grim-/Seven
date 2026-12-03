export interface ToolCategoryGroup<T> {
  category: string | null
  tools: T[]
}

/**
 * Groups tools by their `category` in order of first appearance.
 * Tools without a category are placed in a trailing `category: null` group.
 */
export function groupToolsByCategory<T extends { category?: string }>(tools: readonly T[]): ToolCategoryGroup<T>[] {
  const byName = new Map<string, T[]>()
  const uncategorized: T[] = []
  for (const tool of tools) {
    const cat = tool.category?.trim()
    if (!cat) {
      uncategorized.push(tool)
      continue
    }
    const bucket = byName.get(cat)
    if (bucket) bucket.push(tool)
    else byName.set(cat, [tool])
  }
  const groups: ToolCategoryGroup<T>[] = [...byName.entries()].map(([category, list]) => ({ category, tools: list }))
  if (uncategorized.length) groups.push({ category: null, tools: uncategorized })
  return groups
}

export function hasToolCategories<T extends { category?: string }>(tools: readonly T[]): boolean {
  return tools.some((t) => Boolean(t.category?.trim()))
}
