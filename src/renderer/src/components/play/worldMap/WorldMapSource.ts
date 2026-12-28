import type { MapToken } from '../../maps/TokenLayer'

/** Where a world map's knowledge comes from: whose it is, in which game, and what of the reader this surface can draw. */
export interface WorldMapSource {
  readonly world: string
  /** Whose knowledge is shown. */
  readonly reader: string
  /** The game it is read from; null for the game in play. */
  readonly save: string | null
  /** The reader's own token, drawn where they stand; null when this surface has none. */
  readonly me: MapToken | null
  /** Optional placed map object (such as a wall map or cartographer's table) currently being consulted. */
  readonly placed?: { readonly map: string; readonly id: string } | null
}
