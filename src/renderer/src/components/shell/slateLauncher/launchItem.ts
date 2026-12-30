import type { MouseEvent, ReactNode } from 'react'
import { failed } from '../../../lib/notify'

/** One thing that can be opened as a slate. */
export interface LaunchItem {
  key: string
  title: string
  detail?: string
  /** Fills its card. */
  picture: ReactNode
  /** Opens it and gives the new slate's id. */
  open: () => string | Promise<string>
  onMenu?: (e: MouseEvent) => void
}

/** A type of thing the launcher offers, as one tile. */
export interface LaunchFamily {
  key: string
  title: string
  icon: ReactNode
  items: LaunchItem[]
  /** Makes a new one. */
  create?: { title: string; open: LaunchItem['open'] }
  /** Picks one somewhere else instead of opening a drawer. */
  browse?: () => void
}

/** Opens something as a slate. */
export function launch(open: LaunchItem['open']): void {
  void Promise.resolve().then(open).catch(failed('Could not open the slate'))
}
