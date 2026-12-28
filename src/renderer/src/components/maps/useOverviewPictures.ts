import { useEffect, useRef, useState } from 'react'
import type { HeldMap } from '@shared/mapLayers'
import { OVERVIEW_PIXELS } from '@shared/mapLayers/overview'
import { noteFailure } from '../../store/problems'

/** A picture's pixels (base64 RGBA, `OVERVIEW_PIXELS` a side) as an image source. */
function pictureUrl(base64: string): string {
  const bytes = Uint8ClampedArray.from(atob(base64), (c) => c.charCodeAt(0))
  const canvas = document.createElement('canvas')
  canvas.width = OVERVIEW_PIXELS
  canvas.height = OVERVIEW_PIXELS
  canvas.getContext('2d')?.putImageData(new ImageData(bytes, OVERVIEW_PIXELS, OVERVIEW_PIXELS), 0, 0)
  return canvas.toDataURL()
}

/**
 * The level-`level` pictures of the overview of one space of a stored map (`held.overview`) at `keys`, as image sources by key (null where
 * there is none): each read once, all read again when the stored map changes. Nothing of the map's chunks is read.
 */
export function useOverviewPictures(held: HeldMap | null, space: string, level: number, keys: readonly string[]): ReadonlyMap<string, string | null> {
  const [pictures, setPictures] = useState<{ space: string; level: number; urls: Map<string, string | null> }>({ space, level, urls: new Map() })
  // The stored map changed: its pictures are read again, each shown as it was until its new one is here.
  const [refreshes, setRefreshes] = useState(0)
  useEffect(() => held?.listenRefresh(() => setRefreshes((n) => n + 1)), [held])
  /** What was asked for since the pictures were last to be read afresh (a new one each time they are). */
  const asked = useRef({ keys: new Set<string>() })
  useEffect(() => {
    asked.current = { keys: new Set() }
  }, [held, space, level, refreshes])
  // Another map, space or level: none of what was read is of it.
  useEffect(() => setPictures({ space, level, urls: new Map() }), [held, space, level])
  useEffect(() => {
    const read = held?.overview
    if (!held || !read || pictures.space !== space || pictures.level !== level) return
    const ask = asked.current
    const missing = keys.filter((k) => !ask.keys.has(k))
    if (!missing.length) return
    for (const key of missing) ask.keys.add(key)
    read(space, level, missing)
      .then((got) => {
        if (asked.current !== ask) return
        // Made here, not while drawing: a picture that can't be read goes to Problems and leaves the screen standing.
        const read = missing.map((key) => [key, got[key] ? pictureUrl(got[key]!) : null] as const)
        setPictures((was) => (was.space !== space || was.level !== level ? was : { space, level, urls: new Map([...was.urls, ...read]) }))
      })
      .catch(noteFailure('maps', `Could not read the overview of ${held.outline.name}`))
  }, [held, keys, space, level, refreshes, pictures.space, pictures.level])
  return pictures.urls
}
