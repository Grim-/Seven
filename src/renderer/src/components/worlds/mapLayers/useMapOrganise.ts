import { useState } from 'react'
import type { WorldMapUse } from '@shared/maps'

export function useMapOrganise() {
  const [selection, setSelection] = useState<string[]>([])
  const [active, setActive] = useState<string | null>(null)

  const claim = (use: WorldMapUse, key: string): WorldMapUse =>
    active ? { ...use, layerOf: { ...(use.layerOf ?? {}), [key]: active } } : use

  return { selection, setSelection, active, setActive, claim }
}
