import { Component, createComponent, registerComponent, restoreComponent, type Catalog, type ComponentDef, type ComponentRecord, type GameEntity, type SlotDef, type TooltipRow } from '../core'
import { PART_GEAR } from '../partGroups'
import { defId } from '../defs/defs'
import { Action, type UseContext } from './Action'
import { Stats } from './Stats'

export function slotLabel(slot: string): string {
  return slot.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase()
}

export function sameSlot(a: string, b: string): boolean {
  return defId(a) === defId(b)
}

export function slotDef(catalog: Catalog | null | undefined, kind: string): SlotDef | null {
  return catalog?.slot(defId(kind)) ?? null
}

export function slotName(catalog: Catalog | null | undefined, kind: string): string {
  return slotDef(catalog, kind)?.label ?? slotLabel(kind)
}

export interface EquipSlot {
  id: string
  kind: string
  label: string
  icon: string
}

/**
 * What an inventory or an equipment slot holds. Copies of one template stack together;
 * an individual (`UniqueItem`) never stacks. Callers ask; they never check which one they hold.
 */
export interface Carried {
  readonly id: string
  readonly count: number
  /** What it stacks under, or null when it never stacks. */
  stackKey(): string | null
  stacksWith(other: Carried): boolean
  /** Takes `count` off as a separate item (state and pieces kept). All of it detaches it from where it is. */
  split(count: number): Item | null
  /** One individual of this: itself if it already is one, otherwise one split off and made unique in the same place. Null when there is no room. */
  identify(): UniqueItem | null
}

/** A copy of a record with new uids throughout, so split stacks never share component uids. */
function reissued(record: ComponentRecord, type: string = record.type): ComponentRecord {
  return { ...record, type, uid: crypto.randomUUID(), comps: record.comps.map((c) => reissued(c)) }
}

export class Item extends Action implements Carried {
  static readonly type: string = 'item'
  static readonly LABEL: string = 'Item'
  static readonly ICON: string = 'Package'
  static readonly GROUP = PART_GEAR
  static readonly DESCRIPTION: string = 'An item. Its pieces decide what it does: used, worn or wielded.'
  static readonly PARAMS = {
    id: { kind: 'text' as const, default: '', description: 'Which item this is; same ids stack.' },
    label: { kind: 'text' as const, default: '', description: 'Its name.' },
    image: { kind: 'image' as const, default: '', description: 'Picture or icon artwork for this item.', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'Short lore or item description.' },
    value: { kind: 'number' as const, default: 0, min: 0, description: 'Price in gold.', section: 'Trade and carrying' },
    weight: { kind: 'number' as const, default: 0, min: 0, description: 'Weight.', section: 'Trade and carrying' },
    maxStack: { kind: 'number' as const, default: 1, min: 1, description: 'How many fit in one stack.', section: 'Trade and carrying' },
    usedUp: { kind: 'flag' as const, default: false, description: 'One is used up each time it is used.', section: 'Use' },
    action: { kind: 'choice' as const, default: 'action', choices: ['action', 'bonus', 'free'], description: 'What using this item takes in a battle turn.', section: 'Use' },
    grantsWhen: { kind: 'choice' as const, default: 'worn', choices: ['worn', 'carried'], description: 'When the abilities inside it can be used: while it is worn or wielded, or while it is carried.', section: 'Use' }
  }
  count = 1

  canApply(host: Component | GameEntity): true | string {
    return host instanceof ItemHolder ? true : 'an item belongs in an inventory or equipment'
  }

  stackKey(): string | null {
    return this.id
  }

  stacksWith(other: Carried): boolean {
    const key = this.stackKey()
    return key !== null && key === other.stackKey()
  }

  split(count: number): Item | null {
    const n = Math.floor(count)
    if (!(n > 0)) return null
    if (n >= this.count) {
      this.parent?.remove(this)
      return this
    }
    const copy = restoreComponent(reissued(this.toJSON()))
    if (!(copy instanceof Item)) return null
    this.count -= n
    copy.count = n
    return copy
  }

  identify(): UniqueItem | null {
    const holder = this.parent instanceof ItemHolder ? this.parent : null
    if (holder && this.count > 1 && !holder.hasRoomBeside()) return null
    const unique = restoreComponent(reissued(this.toJSON(), UniqueItem.type))
    if (!(unique instanceof UniqueItem)) return null
    if (!holder) return unique
    if (this.count > 1) {
      this.count -= 1
      holder.placeBeside(this, unique)
    } else {
      holder.replace(this, unique)
    }
    return unique
  }

  grantsAbilities(): boolean {
    if (this.parent instanceof Equipment) return true
    return this.params.grantsWhen === 'carried' && this.parent instanceof Inventory
  }

  usable(): boolean {
    return this.pieces().some((p) => String(p.params.on) === 'OnUse')
  }

  use(ctx: UseContext): true | string {
    if (!this.usable()) return 'it can\'t be used'
    for (const p of this.pieces()) {
      const check = p.canUse(ctx)
      if (check !== true) return check
    }
    this.fire('OnUse', ctx)
    ctx.user.emit('OnItemUsed', { item: this.id })
    if (this.params.usedUp && this.parent instanceof ItemHolder) this.parent.spend(this, 1)
    return true
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = []
    if (Number(this.params.value)) rows.push({ label: 'Value', value: `${Number(this.params.value)} gold` })
    if (Number(this.params.weight)) rows.push({ label: 'Weight', value: String(Number(this.params.weight)) })
    if (this.params.usedUp) rows.push({ label: 'Used up', value: 'on use' })
    return rows
  }

  protected saveState(): Record<string, unknown> {
    return { ...super.saveState(), count: this.count }
  }

  protected loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    this.count = Number(state.count) || 1
  }
}

/** One particular item with its own identity: named, sentient, bonded or shape-shifting. It never stacks. */
export class UniqueItem extends Item {
  static readonly type: string = 'item.unique'
  static readonly LABEL: string = 'Unique item'
  static readonly ICON: string = 'Gem'
  static readonly GROUP = PART_GEAR
  static readonly DESCRIPTION: string = 'One particular item with its own identity. It never stacks with others, even of the same kind.'

  stackKey(): string | null {
    return null
  }

  identify(): UniqueItem | null {
    return this
  }

  protected loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    this.count = 1
  }
}

export function heldItems(entity: GameEntity): Item[] {
  const worn = entity.comp(Equipment)?.comps.filter((c): c is Item => c instanceof Item) ?? []
  return [...(entity.comp(Inventory)?.items ?? []), ...worn]
}

export function isCarried(comp: Component): boolean {
  for (let at = comp.parent; at; at = at.parent) if (at instanceof ItemHolder) return true
  return false
}

/** Where items are kept: an inventory or equipment. Each decides how an item leaves, is spent or is swapped in place. */
export abstract class ItemHolder extends Component {
  /** Uses up `count` of `item` here. */
  abstract spend(item: Item, count: number): void
  /** Whether one more separate item can go next to the ones here. */
  abstract hasRoomBeside(): boolean
  /** Puts `item` next to `beside` (used when one is split off and kept). */
  abstract placeBeside(beside: Item, item: Item): void
  /** Puts `next` exactly where `current` is. */
  abstract replace(current: Item, next: Item): void
}

export class Inventory extends ItemHolder {
  static readonly type: string = 'inventory'
  static readonly LABEL: string = 'Inventory'
  static readonly ICON: string = 'Backpack'
  static readonly GROUP = PART_GEAR
  static readonly DESCRIPTION: string = 'Items and gold carried.'
  static readonly PARAMS = { slots: { kind: 'number' as const, default: 20, min: 0, description: 'Stacks it can hold.' } }
  gold = 0

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'an inventory belongs on an entity'
  }

  get items(): Item[] {
    return this.comps.filter((c): c is Item => c instanceof Item)
  }

  private hasRoom(): boolean {
    return this.items.length < Number(this.params.slots)
  }

  /** Tops up stacks that `incoming` stacks with; returns how many were put. */
  private topUp(incoming: Carried, count: number): number {
    let left = count
    for (const stack of this.items) {
      if (left <= 0) break
      if (!stack.stacksWith(incoming)) continue
      const put = Math.max(0, Math.min(Number(stack.params.maxStack) - stack.count, left))
      stack.count += put
      left -= put
    }
    return count - left
  }

  give(def: ComponentDef, count = 1): number {
    const make = (): Item | null => {
      const made = createComponent({ ...def, type: 'item' })
      return made instanceof Item ? made : null
    }
    const probe = make()
    if (!probe) return 0
    let left = count - this.topUp(probe, count)
    while (left > 0 && this.hasRoom()) {
      const made = make()
      if (!made) break
      made.count = Math.min(Number(made.params.maxStack), left)
      if (!this.add(made)) break
      left -= made.count
    }
    if (count - left > 0) this.entity?.emit('OnItemGained', { item: def.id, count: count - left })
    return count - left
  }

  /**
   * Moves an existing item in, keeping its uid, state and pieces: it tops up stacks it stacks with,
   * and the rest goes in as its own stack when there is room. Returns how many went in; what did not stays on `item`.
   */
  put(item: Item): number {
    item.parent?.remove(item)
    const merged = this.topUp(item, item.count)
    item.count -= merged
    let placed = 0
    if (item.count > 0 && this.hasRoom() && this.add(item)) placed = item.count
    const total = merged + placed
    if (total > 0) this.entity?.emit('OnItemGained', { item: item.id, count: total })
    return total
  }

  spend(item: Item, count: number): void {
    this.take(item, count)
  }

  hasRoomBeside(): boolean {
    return this.hasRoom()
  }

  placeBeside(_beside: Item, item: Item): void {
    this.add(item)
  }

  replace(current: Item, next: Item): void {
    const at = this.comps.indexOf(current)
    if (at < 0) return void this.add(next)
    this.remove(current)
    this.add(next)
    this.comps.splice(this.comps.indexOf(next), 1)
    this.comps.splice(at, 0, next)
  }

  take(item: Item, count: number): number {
    const taken = Math.min(count, item.count)
    item.count -= taken
    if (item.count <= 0) this.remove(item)
    if (taken > 0) this.entity?.emit('OnItemLost', { item: item.id, count: taken })
    return taken
  }

  changeGold(amount: number): boolean {
    if (this.gold + amount < 0) return false
    this.gold += amount
    this.entity?.emit('OnGoldChanged', { gold: this.gold, change: amount })
    return true
  }

  protected saveState(): Record<string, unknown> {
    return { gold: this.gold }
  }

  protected loadState(state: Record<string, unknown>): void {
    this.gold = Number(state.gold) || 0
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: 'Gold', value: String(this.gold) }, ...this.items.map((i) => ({ label: String(i.params.label || i.id), value: `×${i.count}` }))]
  }
}

export class Equipment extends ItemHolder {
  static readonly type: string = 'equipment'
  static readonly LABEL: string = 'Equipment'
  static readonly ICON: string = 'Shield'
  static readonly GROUP = PART_GEAR
  static readonly DESCRIPTION: string = 'What is worn and wielded, by slot. Worn items change stats.'
  static readonly PARAMS = {
    slots: { kind: 'list' as const, default: ['head', 'chest', 'legs', 'mainHand', 'offHand', 'bag', 'belt'], of: { kind: 'template' as const, templateKind: 'slot', default: '', description: 'A slot.' }, description: 'Slots it has, in order. A slot whose definition takes its number from a stat gives that many.' }
  }
  worn: Record<string, string> = {}

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'equipment belongs on an entity'
  }

  /** Taking an item out of equipment also frees its slot. */
  remove(comp: Component): boolean {
    const slot = Object.entries(this.worn).find(([, uid]) => uid === comp.uid)?.[0]
    if (slot) delete this.worn[slot]
    return super.remove(comp)
  }

  spend(item: Item, count: number): void {
    item.count -= count
    if (item.count <= 0) this.remove(item)
  }

  /** Something split off a worn stack goes to the owner's inventory. */
  hasRoomBeside(): boolean {
    const inventory = this.entity?.comp(Inventory)
    return Boolean(inventory?.hasRoomBeside())
  }

  placeBeside(_beside: Item, item: Item): void {
    this.entity?.comp(Inventory)?.put(item)
  }

  replace(current: Item, next: Item): void {
    const slot = this.slotOf(current)
    this.remove(current)
    this.add(next)
    if (slot) this.worn[slot] = next.uid
  }

  pruneOrphanedSlots(): void {
    const valid = new Set(this.slots())
    const inventory = this.entity?.comp(Inventory)
    for (const [slot, uid] of Object.entries({ ...this.worn })) {
      if (!valid.has(slot)) {
        const item = this.comps.find((c) => c.uid === uid)
        if (item instanceof Item) {
          this.remove(item)
          delete this.worn[slot]
          if (inventory) {
            inventory.add(item)
            this.entity?.emit('OnUnequipped', { item: item.id, slot })
          }
        } else {
          delete this.worn[slot]
        }
      }
    }
  }

  slotList(): EquipSlot[] {
    const catalog = this.entity?.catalog
    const configured = Array.isArray(this.params.slots) ? [...(this.params.slots as string[])] : []
    // Ensure catalog belt slot (driven by countStat) is included on older characters whose saved slot list predates 'belt'
    const beltDef = slotDef(catalog, 'belt')
    if (beltDef?.countStat && !configured.some((k) => sameSlot(k, 'belt'))) {
      const beltCount = Math.max(0, Math.floor(this.entity?.comp(Stats)?.value(beltDef.countStat) ?? 0))
      if (beltCount > 0) configured.push('belt')
    }
    const base = configured.flatMap((kind) => {
      const def = slotDef(catalog, kind)
      const label = def?.label ?? slotLabel(kind)
      const icon = def?.icon ?? ''
      if (!def?.countStat) return [{ id: kind, kind, label, icon }]
      const count = Math.max(0, Math.floor(this.entity?.comp(Stats)?.value(def.countStat) ?? 0))
      return Array.from({ length: count }, (_, i) => ({ id: `${kind}${i + 1}`, kind, label: `${label} ${i + 1}`, icon }))
    })

    // If an item is still held in an overflow slot (e.g. inventory was full during stat reduction), keep it visible so it isn't lost
    const knownIds = new Set(base.map((s) => s.id))
    for (const [slot, uid] of Object.entries(this.worn)) {
      if (!knownIds.has(slot) && this.comps.some((c) => c.uid === uid)) {
        base.push({ id: slot, kind: 'belt', label: `${slotLabel(slot)} (Overflow)`, icon: 'package' })
      }
    }

    return base
  }

  slots(): string[] {
    return this.slotList().map((s) => s.id)
  }

  label(slot: string): string {
    return this.slotList().find((s) => s.id === slot)?.label ?? slotLabel(slot)
  }

  fitting(item: Item): string[] {
    return this.slotList()
      .filter((slot) => {
        if (slot.kind === 'belt' && item.usable()) return true
        return item.comps.some((c) => c instanceof Wearable && c.fits(slot.kind))
      })
      .map((slot) => slot.id)
  }

  inSlot(slot: string): Item | null {
    const uid = this.worn[slot]
    return (this.comps.find((c) => c.uid === uid) as Item | undefined) ?? null
  }

  slotOf(item: Item): string | null {
    return Object.entries(this.worn).find(([, uid]) => uid === item.uid)?.[0] ?? null
  }

  equip(item: Item, slot: string): true | string {
    const inventory = this.entity?.comp(Inventory)
    if (!inventory || item.parent !== inventory) return 'it is not in the inventory'
    if (!this.slots().includes(slot)) return `there is no ${slot} slot`
    if (!this.fitting(item).includes(slot)) return `it doesn't go in ${slot}`
    const current = this.inSlot(slot)
    if (current) {
      const back = this.unequip(slot)
      if (back !== true) return back
    }
    inventory.remove(item)
    this.add(item)
    this.worn[slot] = item.uid
    this.entity?.emit('OnEquipped', { item: item.id, slot })
    return true
  }

  unequip(slot: string): true | string {
    const item = this.inSlot(slot)
    const inventory = this.entity?.comp(Inventory)
    if (!item) return 'nothing is there'
    if (!inventory || inventory.items.length >= Number(inventory.params.slots)) return 'no room in the inventory'
    this.remove(item)
    delete this.worn[slot]
    inventory.add(item)
    this.entity?.emit('OnUnequipped', { item: item.id, slot })
    return true
  }

  protected saveState(): Record<string, unknown> {
    return { worn: { ...this.worn } }
  }

  protected loadState(state: Record<string, unknown>): void {
    this.worn = state.worn && typeof state.worn === 'object' ? { ...(state.worn as Record<string, string>) } : {}
  }
}

export abstract class Wearable extends Component {
  canApply(host: Component | GameEntity): true | string {
    return host instanceof Item ? true : 'this piece belongs inside an item'
  }

  get item(): Item | null {
    return this.parent instanceof Item ? this.parent : null
  }

  get worn(): boolean {
    return this.item?.parent instanceof Equipment
  }

  abstract fits(slot: string): boolean

  reach(): number | null {
    return null
  }
}

registerComponent(Item)
registerComponent(UniqueItem)
registerComponent(Inventory)
registerComponent(Equipment)
