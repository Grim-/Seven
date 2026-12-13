import { Component, registerComponent, type TooltipRow, type Verb } from '../../core'
import { PART_OBJECTS } from '../../partGroups'

/**
 * Pure data-defined ECS component turning any Map Object (chest, crate, desk, shelf)
 * or Place stash into a persistent per-save lootable container.
 */
export class Container extends Component {
  static readonly type: string = 'container'
  static readonly LABEL: string = 'Container'
  static readonly ICON: string = 'PackageOpen'
  static readonly GROUP = PART_OBJECTS
  static readonly DESCRIPTION: string =
    'Turns a Map Object or Place into a persistent lootable container holding static items, loot-table rolls, and gold.'
  static readonly PARAMS = {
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
      description: 'Optional Loot Table ID rolled once when this container is first opened.'
    },
    staticItems: {
      kind: 'list' as const,
      of: { kind: 'template' as const, templateKind: 'item', default: '', description: 'Item template ID.' },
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

  get title(): string {
    return String(this.params.title || '').trim()
  }

  get capacity(): number {
    const n = Number(this.params.capacity)
    return Number.isFinite(n) ? Math.max(1, Math.min(64, Math.round(n))) : 16
  }

  get lootTableId(): string {
    return String(this.params.lootTableId || '').trim()
  }

  get staticItems(): string[] {
    const raw = this.params.staticItems
    return Array.isArray(raw) ? raw.map((s) => String(s).trim()).filter(Boolean) : []
  }

  get gold(): number {
    const n = Number(this.params.gold)
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  }

  get openedFlag(): string {
    return String(this.params.openedFlag || '').trim()
  }

  affordances(): Verb[] {
    return [{ id: 'open', label: 'Open {name}', rank: 10, subject: this.title }]
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Storage', value: `${this.capacity} slots` }]
    if (this.gold > 0) rows.push({ label: 'Coins', value: `${this.gold} GP` })
    if (this.lootTableId) rows.push({ label: 'Loot Table', value: this.lootTableId })
    return rows
  }
}

registerComponent(Container)
