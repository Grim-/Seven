import { createContext, useContext } from 'react'
import type { Bounds } from '@shared/shapes'

export const ViewZoom = createContext(1)

export const useViewZoom = (): number => useContext(ViewZoom)

/** The part of the space on screen, in the space's own pixels (those of the layer drawing it); null outside a view (draw everything). */
export const ViewArea = createContext<Bounds | null>(null)

export const useViewArea = (): Bounds | null => useContext(ViewArea)
