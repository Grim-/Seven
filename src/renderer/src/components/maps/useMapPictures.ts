import { useEffect, useRef, useState } from 'react'
import { mapPictureIds, type MapData } from '@shared/maps'
import { useImageLoad } from '../../lib/useLoadedImages'
import { assetUrlOf } from '../../lib/assetSource'

export function useMapPictures(map: MapData | null | false, editorWorld?: string): { done: number; total: number } {
  const ids = map ? mapPictureIds(map) : []
  const key = ids.join(',')
  const [found, setFound] = useState<{ urls: string[]; missing: number } | null>(null)
  const resolved = useRef<{ world: string; mapId: string; urls: Map<string, string | null> } | null>(null)
  const mapId = editorWorld && map ? map.id : undefined
  useEffect(() => {
    let live = true
    const previous = resolved.current
    const cached = previous && previous.world === editorWorld && previous.mapId === mapId
      ? previous.urls : null
    if (!cached) setFound(null)
    void Promise.all(ids.map(id => {
      const url = cached?.get(id)
      return url === undefined ? assetUrlOf(id) : url
    })).then(
      (list) => {
        if (!live) return
        if (editorWorld && mapId) {
          resolved.current = { world: editorWorld, mapId, urls: new Map(ids.map((id, i) => [id, list[i]] as const)) }
        }
        setFound({
          urls: list.filter((u): u is string => u !== null),
          missing: list.filter((u) => u === null).length
        })
      }
    )
    return () => {
      live = false
    }
  }, [key, editorWorld, mapId])
  const { images, failed } = useImageLoad(found?.urls ?? [])
  const done = found ? found.missing + found.urls.filter((u) => images[u] || failed[u]).length : 0
  return { done, total: ids.length }
}
