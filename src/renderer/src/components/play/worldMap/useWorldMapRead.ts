import type { WorldMapRead } from '@shared/worldMap/WorldMapRead'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { noteFailure } from '../../../store/problems'

/** A read of the world map: `read` is null when it couldn't be read (the failure is in Problems). */
export interface WorldMapReadResult {
  read: WorldMapRead | null
}

/** What `reader` knows of `world`'s maps in the game `save` (the game in play when null), read again whenever the world or a save changes; null while loading. */
export function useWorldMapRead(
  world: string,
  reader: string,
  save: string | null,
  placed: { readonly map: string; readonly id: string } | null = null
): WorldMapReadResult | null {
  const placedKey = placed ? `${placed.map}:${placed.id}` : ''
  return useLive(
    () =>
      engine('worldMap.read', { world, reader, save, ...(placed ? { placed: { map: placed.map, id: placed.id } } : {}) })
        .then((read): WorldMapReadResult => ({ read }))
        .catch(noteFailure('play', 'Could not read the world map', (): WorldMapReadResult => ({ read: null }))),
    ['worlds.changed', 'saves.changed'],
    [world, reader, save, placedKey]
  )
}
