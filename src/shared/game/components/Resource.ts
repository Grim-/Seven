import type { Resettable } from '../interfaces/Resettable'
import type { Pool } from '../interfaces/Pool'
import { Component, registerComponent, type GameEntity, type TooltipRow } from '../core'
import { bindRefills, NO_REFILL } from './refill'

export class Resource extends Component implements Pool, Resettable {
  static readonly type: string = 'resource'
  static readonly LABEL: string = 'Resource'
  static readonly ICON: string = 'Gauge'
  static readonly DESCRIPTION: string = 'A pool that is spent and refilled, such as Health, Ki or spell slots. Its maximum and what refills it come from its stat.'
  static readonly PARAMS = { stat: { kind: 'template' as const, templateKind: 'stat', default: '', description: 'The stat that gives this pool its maximum and what refills it.' } }
  protected current = Number.NaN

  static of(entity: GameEntity, stat: string): Resource | null {
    for (const c of entity.comps) if (c instanceof Resource && c.stat === stat) return c
    return null
  }

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'a resource belongs on an entity'
  }

  get stat(): string {
    return String(this.params.stat)
  }

  max(): number {
    return this.entity?.stat(this.stat) ?? 0
  }

  get(): number {
    return Math.max(0, Math.min(this.max(), Number.isNaN(this.current) ? this.max() : this.current))
  }

  set(value: number): number {
    const before = this.get()
    this.current = Math.max(0, Math.min(this.max(), value))
    return this.current - before
  }

  change(amount: number): number {
    return this.set(this.get() + amount)
  }

  spend(amount: number): boolean {
    if (this.get() < amount) return false
    this.set(this.get() - amount)
    return true
  }

  refillable(): boolean {
    return true
  }

  onApplied(): void {
    super.onApplied()
    const entity = this.entity
    if (entity) bindRefills(this, entity, entity.catalog.stat(this.stat)?.refill ?? NO_REFILL, this)
  }

  /** Back to full. */
  reset(): void {
    this.current = Number.NaN
  }

  protected saveState(): Record<string, unknown> {
    if (Number.isNaN(this.current)) return {}
    return { current: this.entity ? this.get() : this.current }
  }

  protected loadState(state: Record<string, unknown>): void {
    if (typeof state.current === 'number') this.current = state.current
  }

  tooltipRows(): TooltipRow[] {
    const label = this.entity?.catalog.stat(this.stat)?.label ?? this.stat
    return [{ label, value: `${Math.round(this.get())}/${Math.round(this.max())}` }]
  }
}

registerComponent(Resource)
