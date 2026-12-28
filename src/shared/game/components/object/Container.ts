import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import type { Resettable } from '../../interfaces/Resettable'
import { registerComponent, type Component, type GameEntity, type ParamSchema, type PerformContext, type TooltipRow, type Verb } from '../../core'
import { ITEM_TEMPLATES } from '../../templateKinds'
import { isLock } from '../../interfaces/Lock'
import { ContainerPieceView } from '../../views/defs/ContainerPieceView'
import type { PieceView } from '../../views/PieceView'
import { Inventory } from '../Inventory'

/**
 * Turns a Map Object (chest, crate, desk, shelf) or Place stash into a bag anyone can open: it holds real items and gold,
 * filled once from its own list, loot table and coins the first time it is opened, and asks any lock on it first.
 */
export class Container extends Inventory implements Resettable, ProvidesViews {
  static readonly type: string = 'container'
  static readonly LABEL: string = 'Container'
  static readonly ICON: string = 'PackageOpen'
  static readonly DESCRIPTION: string =
    'Turns a Map Object or Place into a persistent lootable container holding static items, loot-table rolls, and gold.'
  static readonly PARAMS: ParamSchema = {
    title: {
      kind: 'text' as const,
      default: '',
      description: 'Optional display title for this container (defaults to the host object name).'
    },
    capacity: {
      kind: 'number' as const,
      min: 1,
      max: 64,
      default: 16,
      description: 'Maximum item slots inside this container.'
    },
    lootTableId: {
      kind: 'text' as const,
      default: '',
      description: 'Loot table rolled once, the first time it is opened.'
    },
    staticItems: {
      kind: 'list' as const,
      of: { kind: 'template' as const, templateKind: ITEM_TEMPLATES, default: '', description: 'Which item.' },
      default: [] as string[],
      description: 'Guaranteed catalog Item template IDs seeded inside this container.'
    },
    gold: {
      kind: 'number' as const,
      min: 0,
      max: 1000000,
      default: 0,
      description: 'Starting gold coins stored in this container.'
    },
    openedFlag: {
      kind: 'storyFlag' as const,
      default: '',
      description: 'Optional object/story flag set to true when this container is opened.'
    }
  }


  /** Whether it has been filled from its own list, loot table and coins. */
  filled = false

  canApply(_host: Component | GameEntity): true | string {
    return true
  }

  get title(): string {
    return String(this.params.title || '').trim()
  }

  get capacity(): number {
    const n = Number(this.params.capacity)
    return Number.isFinite(n) ? Math.max(1, Math.min(64, Math.round(n))) : 16
  }

  protected get room(): number {
    return this.capacity
  }

  get lootTableId(): string {
    return String(this.params.lootTableId || '').trim()
  }

  get staticItems(): string[] {
    const raw = this.params.staticItems
    return Array.isArray(raw) ? raw.map((s) => String(s).trim()).filter(Boolean) : []
  }

  get startingGold(): number {
    const n = Number(this.params.gold)
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  }

  get openedFlag(): string {
    return String(this.params.openedFlag || '').trim()
  }

  /** Anyone may open it unless a lock on it is shut. */
  openTo(actor: GameEntity): true | string {
    const lock = this.entity?.comps.find(isLock)
    return lock?.isLocked() ? lock.lockInfo(actor).lockedMessage : true
  }

  protected opening(ctx: PerformContext): void {
    if (this.filled) return
    this.filled = true
    const catalog = ctx.actor.catalog
    const give = (itemId: string, count: number) => {
      const template = catalog.template(ITEM_TEMPLATES, itemId)
      if (template) this.give({ ...template, id: itemId }, count)
    }
    for (const itemId of this.staticItems) give(itemId, 1)
    const drop = this.lootTableId ? ctx.rollLoot(this.lootTableId) : null
    for (const rolled of drop?.items ?? []) give(rolled.itemId, rolled.quantity)
    const gold = this.startingGold + (drop?.gold ?? 0)
    if (gold > 0) this.changeGold(gold)
    if (this.openedFlag) ctx.setFlag(this.openedFlag, true)
  }

  /** Emptied and unfilled, so it fills from its own list, loot table and coins the next time it is opened. */
  reset(): void {
    for (const item of this.items) this.remove(item)
    this.changeGold(-this.gold)
    this.filled = false
  }

  get viewTitle(): string {
    return this.title
  }

  get viewRank(): number {
    return 10
  }

  views(): PieceView[] {
    return [new ContainerPieceView(this)]
  }

  affordances(): Verb[] {
    return [{ id: 'open', label: 'Open {name}', rank: 10, subject: this.title }]
  }

  protected saveState(): Record<string, unknown> {
    return { ...super.saveState(), ...(this.filled ? { filled: true } : {}) }
  }

  protected loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    this.filled = state.filled === true
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Storage', value: `${this.capacity} slots` }]
    if (this.startingGold > 0) rows.push({ label: 'Coins', value: `${this.startingGold} GP` })
    if (this.lootTableId) rows.push({ label: 'Loot Table', value: this.lootTableId })
    return rows
  }
}

registerComponent(Container)
