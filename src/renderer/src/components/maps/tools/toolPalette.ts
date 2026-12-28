import type { ReactNode } from 'react'
import type { BuildPaletteCategory, BuildPaletteItem } from '../BuildPaletteDock'

/** A tool's part of an editor's build catalog. Tools naming the same category share it. */
export interface ToolPaletteSection {
  category: BuildPaletteCategory
  /** Where the category sits in the catalog (lower first). */
  order: number
  items: BuildPaletteItem[]
  /** Controls shown with the category (brush settings, what is being placed). */
  controls?: ReactNode
  trailing?: ReactNode
}

/** Joins the sections of tools sharing a category, in catalog order: items, counts and sub-filters add up. */
export function mergeToolPalettes(sections: readonly ToolPaletteSection[]): ToolPaletteSection[] {
  const merged = new Map<string, ToolPaletteSection>()
  for (const s of sections) {
    const cur = merged.get(s.category.id)
    if (!cur) {
      merged.set(s.category.id, { ...s, items: [...s.items] })
      continue
    }
    const count = cur.category.count === undefined && s.category.count === undefined ? undefined : (cur.category.count ?? 0) + (s.category.count ?? 0)
    const subFilters = cur.category.subFilters || s.category.subFilters ? [...new Set([...(cur.category.subFilters ?? []), ...(s.category.subFilters ?? [])])] : undefined
    merged.set(s.category.id, {
      ...cur,
      category: { ...cur.category, count, subFilters },
      items: [...cur.items, ...s.items],
      controls: cur.controls || s.controls ? [cur.controls, s.controls] : undefined,
      trailing: cur.trailing || s.trailing ? [cur.trailing, s.trailing] : undefined
    })
  }
  return [...merged.values()].sort((a, b) => a.order - b.order)
}
