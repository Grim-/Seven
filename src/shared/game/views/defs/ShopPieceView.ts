import { PieceView } from '../PieceView'

export interface ShopViewSource {
  readonly shopTitle: string
  readonly tableId: string
  readonly buyRate: number
  readonly sellRate: number
}

/** Full-stage merchant counter view provided by an `OpenShop` piece. */
export class ShopPieceView extends PieceView<ShopViewSource> {
  readonly kind = 'shop'
  readonly label = 'Shop at {name}'
  readonly icon = 'Store'
  readonly description = 'Browse wares on the counter to buy and sell goods.'
  override readonly rank = 15
  override readonly presentations = ['stage'] as const

  override get subject(): string | undefined {
    return this.provider.shopTitle || undefined
  }
}
