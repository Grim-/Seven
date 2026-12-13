import type { MapData, WorldMapRead, WorldMapUse } from '@shared/maps'
import { engine } from '../../lib/ipc'
import { noteFailure } from '../../store/problems'
import { useLive } from '../../lib/useLive'

export function useBlueprint(id: string) {
  const result = useLive(async () => {
    try {
      const map = await engine('maps.get', { id })
      return { id, map: map ?? (false as const), error: null }
    } catch (err) {
      noteFailure('maps', 'Could not open blueprint ' + id)(err)
      return { id, map: null, error: err instanceof Error ? err.message : String(err) }
    }
  }, 'maps.changed', [id])
  return result?.id === id ? result : null
}

export function useMap(id: string): MapData | false | null {
  return useBlueprint(id)?.map ?? null
}

export function useWorldMaps(world: string): WorldMapUse[] | null {
  return useLive(() => engine('worlds.maps', { id: world }), ['worlds.changed', 'saves.changed'], [world])
}

export function useAtlasMaps(world: string): WorldMapRead | null {
  const result = useLive(async () => {
    try {
      return { world, data: await engine('worlds.atlasMaps', { id: world }) }
    } catch (err) {
      return { world, data: { uses: [], errors: [err instanceof Error ? err.message : String(err)] } }
    }
  }, ['worlds.changed', 'saves.changed'], [world])
  return result?.world === world ? result.data : null
}
