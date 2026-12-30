import { useMemo, useState } from 'react'
import type { GraphProperty } from '@shared/graphTypes'
import { normalizeTag } from '@shared/tags'
import { parseTokenFilter, type FilterOption } from '../ui'
import { tagCounts } from './tagCounts'

interface Filterable {
  name: string
  description?: string
  category?: string
  tags: readonly string[]
  /** The names of the exposed ones are searched too. */
  properties?: readonly GraphProperty[]
}

/** One search's text and picked `#tag`s, shareable by several filters on a page. */
export interface StudioQuery {
  text: string
  setText: (text: string) => void
  tags: string[]
  setTags: (tags: string[]) => void
}

export function useStudioQuery(): StudioQuery {
  const [text, setText] = useState('')
  const [tags, setTags] = useState<string[]>([])
  return { text, setText, tags, setTags }
}

const NO_TYPES: string[] = []
const NO_OTHERS: readonly Pick<Filterable, 'tags'>[] = []
const ignoreTypes = (): void => undefined

/** `query`'s text plus `#tag` filters over studio recipes or items; `inputProps` feed `TokenFilterInput`, suggesting tags from `items` and `alsoTagged` (what else the same search filters). */
export function useStudioFilter<T extends Filterable>(items: readonly T[], query: StudioQuery, alsoTagged: readonly Pick<Filterable, 'tags'>[] = NO_OTHERS) {
  const { text, setText, tags, setTags } = query
  const parsed = useMemo(() => parseTokenFilter(text), [text])
  const active = useMemo(() => [...new Set([...tags, ...parsed.tags].map(normalizeTag))], [tags, parsed.tags])

  const shown = useMemo(() => {
    const q = parsed.text
    return items.filter((item) => {
      const own = item.tags.map(normalizeTag)
      if (!active.every((t) => own.includes(t))) return false
      if (!q) return true
      const settings = (item.properties ?? []).filter((p) => p.exposed).map((p) => p.name)
      return [item.name, item.description ?? '', item.category ?? '', ...own, ...settings].some((s) => s.toLowerCase().includes(q))
    })
  }, [items, active, parsed.text])

  const tagOptions = useMemo<FilterOption[]>(() => tagCounts([...items, ...alsoTagged]), [items, alsoTagged])

  const addTag = (tag: string) => setTags([...new Set([...tags, normalizeTag(tag)])])

  return {
    shown,
    tagOptions,
    addTag,
    filtering: parsed.text !== '' || active.length > 0,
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
