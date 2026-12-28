import type { PieceView } from '../views/PieceView'
import { hasMethods } from './hasMethods'

/** Provides one or more diegetic views in Play (implemented by pieces or by a thing/entity itself). */
export interface ProvidesViews {
  views(): PieceView[]
}

export const isProvidesViews = <T>(value: T): value is T & ProvidesViews => hasMethods(value, 'views')
