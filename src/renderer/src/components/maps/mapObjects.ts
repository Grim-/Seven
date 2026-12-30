import { createContext } from 'react'
import type { Size } from '@shared/shapes'
import type { MenuEvent } from '../ui/ContextMenu'
import type { LayerBase, ObjectLayerData, PictureLayer } from '@shared/maps'
import type { Component, GameEntity } from '@shared/game/core'

export type PicturePatch = Partial<Pick<LayerBase & PictureLayer, 'offset' | 'scale' | 'rotation'>>

export interface MapObjectHandlers {
  selected?: string | null
  /** Active studio tile grid size when grid snap is enabled (`Alt` inverts). */
  snapTile?: Size
  locked?: (id: string) => boolean
  onPick?: (object: ObjectLayerData, e: MenuEvent) => void
  onMenu?: (object: ObjectLayerData, e: MenuEvent) => void
  onChange?: (id: string, patch: PicturePatch) => void
  /** The object's entity (or pieces) as they are in play; unset in editors, which show the authored pieces. */
  piecesOf?: (object: ObjectLayerData) => GameEntity | Component[]
}

export const MapObjects = createContext<MapObjectHandlers>({})
