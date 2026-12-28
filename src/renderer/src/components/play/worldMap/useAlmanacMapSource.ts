import { useMemo } from 'react'
import type { Almanac } from '@shared/almanac'
import { partyMembers } from '@shared/game/save'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import type { WorldMapSource } from './WorldMapSource'

/** An Almanac's world map: what its party knows in its own game, read-only. */
export interface AlmanacMapSource {
  /** Null when the Almanac's game is gone or it has no one in it. */
  source: WorldMapSource | null
}

/** The world map of `almanac`'s game, read by the first of its party, on the live world's maps; null while loading. */
export function useAlmanacMapSource(almanac: Almanac, world: string): AlmanacMapSource | null {
  const saveId = almanac.saveId
  const reader = useLive(
    async (): Promise<{ reader: string | null }> => {
      if (!saveId) return { reader: null }
      const kept = await engine('saves.list', { world })
      if (!kept.saves.some((s) => s.id === saveId)) return { reader: null }
      const save = await engine('saves.get', { id: saveId })
      return { reader: partyMembers(save)[0] ?? null }
    },
    'saves.changed',
    [saveId, world]
  )
  return useMemo(() => {
    if (!reader) return null
    return { source: reader.reader && saveId ? { world, reader: reader.reader, save: saveId, me: null } : null }
  }, [reader, saveId, world])
}
