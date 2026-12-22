import { useEffect, useState } from 'react'
import { Maximize, Scan, SquareDashedBottom } from 'lucide-react'
import type { CollisionBox } from '@shared/maps'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import type { MenuItem } from '../ui'
import { baseFootprint, opaqueBounds } from './footprintFit'

/** Where a picture's drawn art is (0..1), measured once per picture; null while measuring or when it has none. */
export function useOpaqueBounds(image: string): CollisionBox | null {
  const [bounds, setBounds] = useState<{ image: string; box: CollisionBox | null } | null>(null)
  useEffect(() => {
    if (!image) return
    let alive = true
    opaqueBounds(image)
      .then((box) => {
        if (alive) setBounds({ image, box })
      })
      .catch(noteFailure('maps', 'Could not find the edges of the picture'))
    return () => {
      alive = false
    }
  }, [image])
  return bounds?.image === image ? bounds.box : null
}

/**
 * The footprint fits for a picture, one list for buttons and right-click menus:
 * fit the drawn art, fit its base so characters can reach a doorway, or the whole picture.
 */
export function footprintFits(image: string, current: CollisionBox | undefined, onChange: (box: CollisionBox | undefined) => void): MenuItem[] {
  const fit = (shape: (tight: CollisionBox) => CollisionBox) => () =>
    void opaqueBounds(image)
      .then((tight) => onChange(tight ? shape(tight) : undefined))
      .catch(failed('Could not fit the footprint to the picture'))
  return [
    { label: 'Fit to art', icon: <Scan className="h-3.5 w-3.5" />, disabled: !image, onSelect: fit((t) => t) },
    { label: 'Fit to base', icon: <SquareDashedBottom className="h-3.5 w-3.5" />, disabled: !image, onSelect: fit(baseFootprint) },
    { label: 'Whole picture', icon: <Maximize className="h-3.5 w-3.5" />, disabled: !current, onSelect: () => onChange(undefined) }
  ]
}
