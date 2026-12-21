import { useEffect, useState } from 'react'
import { acquireAtlasImage } from './atlasTexturePool'

/**
 * Loads a set of image URLs through the ref-counted LRU `atlasTexturePool`,
 * releasing leases cleanly when URLs change or the component unmounts.
 */
export function useImageLoad(urls: string[]): {
  images: Record<string, HTMLImageElement>
  failed: Record<string, true>
} {
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})
  const [failed, setFailed] = useState<Record<string, true>>({})
  const key = urls.join('\n')

  useEffect(() => {
    let live = true
    const unique = [...new Set(urls.filter(Boolean))]
    const keep = new Set(unique)
    setImages((prev) => {
      const next: Record<string, HTMLImageElement> = {}
      let pruned = false
      for (const [u, img] of Object.entries(prev)) {
        if (keep.has(u)) next[u] = img
        else pruned = true
      }
      return pruned ? next : prev
    })
    setFailed((prev) => {
      const next: Record<string, true> = {}
      let pruned = false
      for (const [u, flag] of Object.entries(prev)) {
        if (keep.has(u)) next[u] = flag
        else pruned = true
      }
      return pruned ? next : prev
    })

    const releases: Array<() => void> = []
    for (const url of unique) {
      const release = acquireAtlasImage(
        url,
        (img) => {
          if (!live) return
          setImages((s) => (s[url] === img ? s : { ...s, [url]: img }))
        },
        () => {
          if (!live) return
          setFailed((s) => (s[url] ? s : { ...s, [url]: true }))
        }
      )
      releases.push(release)
    }

    return () => {
      live = false
      for (const release of releases) release()
    }
  }, [key])

  return { images, failed }
}

export function useLoadedImages(urls: string[]): Record<string, HTMLImageElement> {
  return useImageLoad(urls).images
}
