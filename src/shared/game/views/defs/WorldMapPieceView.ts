import { PieceView } from '../PieceView'

export interface WorldMapViewSource {
  readonly title: string
  readonly revealsAll: boolean
  readonly requiresEquipped: boolean
  usable(): boolean
}

/** Diegetic world chart / atlas view provided by any `WorldMap` piece (on a map object, item, or character). */
export class WorldMapPieceView extends PieceView<WorldMapViewSource> {
  readonly kind = 'world_map'
  readonly label = 'Read {name}'
  readonly icon = 'Map'
  readonly description = 'Inspect known regions and maps of the world, including any charts this map reveals.'
  override readonly rank = 40
  override readonly presentations = ['window'] as const

  override get subject(): string | undefined {
    return this.provider.title || undefined
  }

  override check(): true | string {
    return this.provider.usable() ? true : 'Must be equipped to read.'
  }
}
