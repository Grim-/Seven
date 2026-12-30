import { useRef } from 'react'
import type { MapData, MapSpace } from '@shared/maps'
import { withMapSpace } from '@shared/mapLayers/completeMap'
import { grownToHold } from '@shared/mapLayers/grownToHold'
import type { Point } from '@shared/shapes'
import { moveThings } from './registry'

/**
 * Moves a group of picked things together during one drag: every step starts from the map as it was when the drag began,
 * and `onStart` runs once per drag (for an undo point). Passing `done === 'cancel'` aborts and restores the pre-drag map.
 */
export function useGroupMove(
  map: MapSpace | null,
  apply: (edit: (map: MapData) => MapData) => void,
  onStart?: () => void,
  onAbort?: () => void
) {
  const base = useRef<MapSpace | null>(null)
  return (keys: string[], by: Point, done: boolean | 'cancel') => {
    if (!map) return
    if (done === 'cancel') {
      base.current = null
      onAbort?.()
      return
    }
    if (!base.current) {
      base.current = map
      onStart?.()
    }
    const from = base.current
    const moved = moveThings(from, keys, by)
    apply((current) => {
      const next = withMapSpace(current, moved)
      return done ? grownToHold(withMapSpace(current, from), next) : next
    })
    if (done) base.current = null
  }
}
