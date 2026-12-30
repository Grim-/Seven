import { useMemo } from 'react'
import { propertyEntryKinds, type GraphProperty } from '@shared/graphTypes'
import { entriesOfKind } from '../../lib/library'
import { useLibraryData } from '../../lib/useLive'

/** Names the entries (an Item, a Faction) that the properties of `cards` start as, for `PropertyList`: one lookup for a whole gallery. */
export function usePropertyNames(cards: readonly { properties?: readonly GraphProperty[] }[]): (id: string) => string | undefined {
  const kinds = useMemo(() => propertyEntryKinds(cards.flatMap((c) => c.properties ?? [])), [cards])
  const found = useLibraryData(() => Promise.all(kinds.map(entriesOfKind)), `propertyNames.${kinds.join()}`)
  return useMemo(() => {
    const names = new Map((found ?? []).flat().map((hit) => [hit.id, hit.title]))
    return (id) => names.get(id)
  }, [found])
}
