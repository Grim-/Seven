import { registerComponent, type Verb } from '../../core'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import { ShopPieceView } from '../../views/defs/ShopPieceView'
import type { PieceView } from '../../views/PieceView'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class OpenShop extends WorldPiece implements ProvidesViews {
  static readonly type: string = 'world.openShop'
  static readonly LABEL: string = 'Shop'
  static readonly DESCRIPTION: string = 'Opens a shop to buy from and sell to.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    title: { kind: 'text' as const, default: 'Shop', description: 'What the shop is called.' },
    table: { kind: 'entry' as const, entryKind: 'loot_table', default: '', description: 'A loot table its stock is rolled from.' },
    buyRate: { kind: 'number' as const, default: 1, min: 0, description: 'Times the item\'s value paid to buy one.' },
    sellRate: { kind: 'number' as const, default: 0.5, min: 0, description: 'Times the item\'s value paid for one sold here. 0 buys nothing.' }
  }
  static readonly SENTENCE: string = 'Open the shop {title}[ stocked from {table}] for the {who}'
  static readonly ICON: string = 'Store'

  get shopTitle(): string {
    return String(this.params.title ?? '').trim() || (this.entity?.named ?? '') || 'Shop'
  }

  get tableId(): string {
    return String(this.params.table ?? '').trim()
  }

  get buyRate(): number {
    const n = Number(this.params.buyRate)
    return Number.isFinite(n) && n >= 0 ? n : 1
  }

  get sellRate(): number {
    const n = Number(this.params.sellRate)
    return Number.isFinite(n) && n >= 0 ? n : 0.5
  }

  views(): PieceView[] {
    return [new ShopPieceView(this)]
  }

  affordances(): Verb[] {
    return [{ id: 'world.openShop', label: 'Shop at {name}', rank: 15 }]
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'open_shop', { title: p.title, table: p.table, buyRate: p.buyRate, sellRate: p.sellRate })
    this.report(event, {}, `Opens the shop ${String(p.title)}.`)
    this.next(event)
  }
}

registerComponent(OpenShop)
