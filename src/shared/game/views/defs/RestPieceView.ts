import type { RestTerms } from '../../interfaces/RestSpot'
import { PieceView } from '../PieceView'

export interface RestViewSource {
  readonly restLabel: string
  readonly allowShortRest: boolean
  restTerms(): RestTerms
}

/** Campfire / Hearth rest stage view shared by any rest provider (`CampSite`, `RestPoint`, etc.). */
export class RestPieceView extends PieceView<RestViewSource> {
  readonly kind = 'rest'
  readonly label = 'Rest at {name}'
  readonly icon = 'Flame'
  readonly description = 'Gather the party to take a short or long rest.'
  override readonly rank = 20
  override readonly presentations = ['overlay'] as const

  override get subject(): string | undefined {
    return this.provider.restLabel || undefined
  }
}
