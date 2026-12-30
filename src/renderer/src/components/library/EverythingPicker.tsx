import { useEffect, useMemo, useState } from 'react'
import { Target } from 'lucide-react'
import type { LibrarySection } from '@shared/types'
import { engine } from '../../lib/ipc'
import { ENTRY_LAYOUTS, kindItem } from '../../lib/kindItem'
import { noteFailure } from '../../store/problems'
import { DEFAULT_SORTS, KindShell, parseTokenFilter, usePicker, type ShellItem, type ShellSort } from '../ui'

const RECENT = 48
const SORTS: ShellSort[] = [{ id: 'best', title: 'Best match first', icon: <Target className="h-3.5 w-3.5" />, compare: () => 0 }, ...DEFAULT_SORTS]

/** The picker's search as the library takes it, with any `type:` kept apart: those name kinds. */
function useAsked(): { query: string; types: string[] } {
  const picker = usePicker()
  const typed = parseTokenFilter(picker?.query ?? '')
  const tags = [...new Set([...(picker?.tags ?? []), ...typed.tags])]
  return { query: [typed.text, ...tags.map((t) => `#${t}`)].filter(Boolean).join(' '), types: [...(picker?.types ?? []), ...typed.types] }
}

/** Every kind at once: what changed last, or what matches the picker's search. */
export function EverythingPicker({ onPick }: { onPick: (kind: string, id: string) => void }) {
  const { query, types } = useAsked()
  const kinds = types.join(' ')
  const [found, setFound] = useState<{ query: string; sections: LibrarySection[] } | null>(null)

  useEffect(() => {
    let live = true
    const timer = setTimeout(
      () => {
        void engine('library.overview', { query, perKind: query ? 24 : 8 })
          .then((sections) => live && setFound({ query, sections }))
          .catch(noteFailure('library', 'Could not search', () => live && setFound({ query, sections: [] })))
      },
      query ? 150 : 0
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [query])

  const items = useMemo<ShellItem[]>(() => {
    const wanted = kinds ? kinds.split(' ') : null
    const all = (found?.sections ?? []).filter((s) => !wanted || wanted.includes(s.kind.toLowerCase())).flatMap((section) =>
      section.entries
        .filter((h) => !h.id.startsWith('all:'))
        .map((hit) => ({ ...kindItem(section, hit), key: `${section.kind}/${hit.id}`, tag: section.label, subtitle: section.label }))
    )
    return found?.query ? all : all.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, RECENT)
  }, [found, kinds])

  if (!found) return <div className="p-3 font-ui text-[11px] text-dim">Loading…</div>
  return (
    <KindShell
      id="choose.everything"
      layouts={ENTRY_LAYOUTS}
      sorts={SORTS}
      filter={false}
      settled={found.query === query}
      items={items}
      onOpen={(item) => {
        const slash = item.key.indexOf('/')
        if (slash > 0) onPick(item.key.slice(0, slash), item.key.slice(slash + 1))
      }}
      empty={query ? `Nothing matches "${query}".` : 'Nothing here yet.'}
    />
  )
}
