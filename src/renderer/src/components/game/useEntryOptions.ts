import type { BrowseOption } from '../ui/BrowsePick'
import { useKindInfos } from '../../lib/kinds'
import { entriesOfKind } from '../../lib/library'
import { useLibraryData } from '../../lib/useLive'

export function useEntryOptions(kind: string): BrowseOption[] {
  const hits = useLibraryData(() => entriesOfKind(kind), `entries.${kind}`) ?? []
  const group = useKindInfos().find((k) => k.kind === kind)?.label ?? kind
  return hits.map((h) => ({ value: h.id, label: h.title, group, note: h.summary || undefined }))
}
