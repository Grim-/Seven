import { useEffect, useRef, useState } from 'react'
import type { HeldMap } from '@shared/mapLayers'
import { OVERVIEW_PIXELS } from '@shared/mapLayers/overview'
import { noteFailure } from '../../store/problems'

/** Decodes base64 RGBA overview pixels directly into a ready-to-blit offscreen canvas (no PNG encode / async `<img>` decode pop-in). */
function pictureCanvas(base64: string): HTMLCanvasElement {
  const bytes = Uint8ClampedArray.from(atob(base64), (c) => c.charCodeAt(0))
  const canvas = document.createElement('canvas')
  canvas.width = OVERVIEW_PIXELS
  canvas.height = OVERVIEW_PIXELS
  canvas.getContext('2d')?.putImageData(new ImageData(bytes, OVERVIEW_PIXELS, OVERVIEW_PIXELS), 0, 0)
  return canvas
}

function releaseCanvases(map: ReadonlyMap<string, HTMLCanvasElement | null>): void {
  for (const canvas of map.values()) {
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}

/**
 * The level-`level` pictures of the overview of one space of a stored map (`held.overview`) at `keys`, as ready-to-blit
 * offscreen canvases by key (null where there is none): each read once, all read again when the stored map changes.
 * Nothing of the map's chunks is read.
 */
export function useOverviewPictures(held: HeldMap | null, space: string, level: number, keys: readonly string[]): ReadonlyMap<string, HTMLCanvasElement | null> {
  const [pictures, setPictures] = useState<{ space: string; level: number; canvases: Map<string, HTMLCanvasElement | null> }>({
    space,
    level,
    canvases: new Map()
  })
  const canvasesRef = useRef(pictures.canvases)
  canvasesRef.current = pictures.canvases
  // The stored map changed: its pictures are read again, each shown as it was until its new one is here.
  const [refreshes, setRefreshes] = useState(0)
  useEffect(() => held?.listenRefresh(() => setRefreshes((n) => n + 1)), [held])
  /** What was asked for since the pictures were last to be read afresh (a new one each time they are). */
  const asked = useRef({ keys: new Set<string>() })
  useEffect(() => {
    asked.current = { keys: new Set() }
  }, [held, space, level, refreshes])
  // Another map or space clears and releases canvas bitmaps; changing level keeps old canvases until the new level's reads arrive so zooming never flashes blank.
  useEffect(() => {
    setPictures((was) => {
      if (was.space === space && was.canvases.size === 0) return was
      releaseCanvases(was.canvases)
      return { space, level, canvases: new Map() }
    })
  }, [held, space])
  useEffect(() => () => releaseCanvases(canvasesRef.current), [])
  useEffect(() => {
    const read = held?.overview
    if (!held || !read) return
    const ask = asked.current
    const missing = keys.filter((k) => !ask.keys.has(k))
    if (!missing.length) return
    for (const key of missing) ask.keys.add(key)
    read(space, level, missing)
      .then((got) => {
        if (asked.current !== ask) return
        // Decoded here into offscreen canvases: paints synchronously in `OverviewPictures` with zero `<img>` decode flash.
        const nextEntries = missing.map((key) => [key, got[key] ? pictureCanvas(got[key]!) : null] as const)
        setPictures((was) => {
          if (was.space !== space) {
            for (const [, canvas] of nextEntries) {
              if (canvas) {
                canvas.width = 0
                canvas.height = 0
              }
            }
            return was
          }
          const sameLevel = was.level === level
          if (!sameLevel) releaseCanvases(was.canvases)
          const next = sameLevel ? new Map(was.canvases) : new Map<string, HTMLCanvasElement | null>()
          for (const [key, canvas] of nextEntries) {
            const prev = next.get(key)
            if (prev && prev !== canvas) {
              prev.width = 0
              prev.height = 0
            }
            next.set(key, canvas)
          }
          return { space, level, canvases: next }
        })
      })
      .catch(noteFailure('maps', `Could not read the overview of ${held.outline.name}`))
  }, [held, keys, space, level, refreshes])
  return pictures.canvases
}
