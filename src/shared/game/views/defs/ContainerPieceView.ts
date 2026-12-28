import { PieceView } from '../PieceView'

export interface ContainerViewSource {
  readonly viewTitle?: string
  readonly viewRank?: number
}

/** Diegetic container & lock inspection overlay provided by `Container` or locked `Lockable` pieces. */
export class ContainerPieceView extends PieceView<ContainerViewSource> {
  readonly kind = 'container'
  readonly label = 'Open {name}'
  readonly icon = 'PackageOpen'
  readonly description = 'Open to inspect contents, transfer items, or attempt to unlock.'
  override readonly rank: number
  override readonly presentations = ['overlay'] as const

  constructor(provider: ContainerViewSource) {
    super(provider)
    this.rank = provider.viewRank ?? 10
  }

  override get subject(): string | undefined {
    return this.provider.viewTitle || undefined
  }
}
