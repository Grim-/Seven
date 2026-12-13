import { useState } from 'react'
import type { Wire, WorldMapUse } from '@shared/maps'

export function useMapOrganise() {
  const [selection, setSelection] = useState<string[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [linking, setLinking] = useState<string | null>(null)

  const claim = (use: WorldMapUse, key: string): WorldMapUse => (active ? { ...use, layerOf: { ...(use.layerOf ?? {}), [key]: active } } : use)
  const linked = (use: WorldMapUse, wire: Wire): WorldMapUse => {
    const links = use.links ?? []
    return { ...use, links: links.some(l => l.id === wire.id) ? links.map(l => l.id === wire.id ? wire : l) : [...links, wire] }
  }
  const unlinked = (use: WorldMapUse, id: string): WorldMapUse => ({ ...use, links: (use.links ?? []).filter((l) => l.id !== id) })

  return { selection, setSelection, active, setActive, linking, setLinking, claim, linked, unlinked }
}
