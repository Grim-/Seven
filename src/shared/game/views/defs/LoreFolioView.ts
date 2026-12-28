import { PieceView } from '../PieceView'

export interface LoreFolioSource {
  readonly name: string
  readonly description: string
  readonly image?: string
}

/**
 * Illustrated diegetic folio view provided directly by a thing/entity itself (such as an inscribed
 * Map Object with a description and zero pieces).
 */
export class LoreFolioView extends PieceView<LoreFolioSource> {
  readonly kind = 'lore_folio'
  readonly label = 'Examine {name}'
  readonly icon = 'BookOpen'
  readonly description = 'Read and inspect its inscription, illustration, and details closely.'
  override readonly rank = 85
  override readonly presentations = ['stage'] as const
}
