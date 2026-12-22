import { useMemo, useState } from 'react'
import { normalizeTag } from '@shared/tags'
import { parseTokenFilter, type FilterOption } from '../ui'
import { tagCounts } from './tagCounts'

interface Filterable {
  name: string
  description?: string
  category?: string
  tags: readonly string[]
}

const NO_TYPES: string[] = []
const ignoreTypes = (): void => undefined

/** Search text plus `#tag` filters over studio recipes or items; `inputProps` feed `TokenFilterInput`. */
export function useStudioFilter<T extends Filterable>(items: readonly T[]) {
  const [text, setText] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const parsed = useMemo(() => parseTokenFilter(text), [text])
  const active = useMemo(() => [...new Set([...tags, ...parsed.tags].map(normalizeTag))], [tags, parsed.tags])

  const shown = useMemo(() => {
    const q = parsed.text
    return items.filter((item) => {
      const own = item.tags.map(normalizeTag)
      if (!active.every((t) => own.includes(t))) return false
      if (!q) return true
      return [item.name, item.description ?? '', item.category ?? '', ...own].some((s) => s.toLowerCase().includes(q))
    })
  }, [items, active, parsed.text])

  const tagOptions = useMemo<FilterOption[]>(() => tagCounts(items), [items])

  const addTag = (tag: string) => setTags((prev) => [...new Set([...prev, normalizeTag(tag)])])

  return {
    shown,
    tagOptions,
    addTag,
    inputProps: {
      value: text,
      onChange: setText,
      tags,
      onTagsChange: setTags,
      types: NO_TYPES,
      onTypesChange: ignoreTypes,
      tagOptions,
      count: shown.length,
      total: items.length
    }
  }
}
