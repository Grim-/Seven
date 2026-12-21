import { create } from 'zustand'
import type { Point } from '@shared/shapes'

export interface MapPointPickRequest {
  /** Short label shown in the canvas prompt (e.g. "interaction point" or "spawner position"). */
  label: string
  /** Optional host entity center in map pixels, used to draw a live dashed leader line. */
  origin?: Point
  /** Called with exact rounded map-pixel coordinates when the user clicks the map. */
  onPick: (at: Point) => void
}

interface MapPointPickState {
  request: MapPointPickRequest | null
  arm: (request: MapPointPickRequest) => void
  cancel: () => void
}

export const useMapPointPick = create<MapPointPickState>((set) => ({
  request: null,
  arm: (request) => set({ request }),
  cancel: () => set({ request: null })
}))
