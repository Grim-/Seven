import { ITEM_TEMPLATES } from '../templateKinds'
import type { Carried } from '../interfaces/Carried'
import type { Holds } from '../interfaces/Holds'
import type { Device } from '../interfaces/Device'
import { Component, createComponent, registerComponent, restoreComponent, type Catalog, type ComponentDef, type ComponentRecord, type GameEntity, type ParamSchema, type PerformContext, type PerformResult, type SlotDef, type TooltipRow } from '../core'
import { OnEquipped } from '../signals/items/OnEquipped'
import { OnGoldChanged } from '../signals/items/OnGoldChanged'
import { OnItemGained } from '../signals/items/OnItemGained'
import { OnItemLost } from '../signals/items/OnItemLost'
import { OnItemUsed } from '../signals/items/OnItemUsed'
import { OnUnequipped } from '../signals/items/OnUnequipped'
import { EquipPayload } from '../signals/payloads/EquipPayload'
import { GoldPayload } from '../signals/payloads/GoldPayload'
import { ItemPayload } from '../signals/payloads/ItemPayload'
import { OnUse } from '../signals/actions/OnUse'
import { UsePayload } from '../signals/payloads/UsePayload'
import { defId } from '../defs/defs'
import { Action, contextOf, type UseContext } from './Action'
import { Body } from './Body'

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

/** A copy of a record with new uids throughout, so split stacks never share component uids. */
function reissued(record: ComponentRecord, type: string = record.type): ComponentRecord {
  return { ...record, type, uid: crypto.randomUUID(), comps: record.comps.map((c) => reissued(c)) }
}

export class Item extends Action implements Carried<Item, UniqueItem> {
  static readonly type: string = 'item'
  static readonly LABEL: string = 'Item'
  static readonly ICON: string = 'Package'
  static readonly DESCRIPTION: string = 'An item. Its pieces decide what it does: used, worn or wielded.'
  static readonly PARAMS = {
    id: { kind: 'template' as const, templateKind: ITEM_TEMPLATES, default: '', description: 'Which item this is; same ids stack.' },
    label: { kind: 'text' as const, default: '', description: 'Its name.' },
    image: { kind: 'image' as const, default: '', description: 'Picture or icon artwork for this item.', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'Short lore or item description.' },
    value: { kind: 'number' as const, default: 0, min: 0, description: 'Price in gold.', section: 'Trade and carrying' },
    weight: { kind: 'number' as const, default: 0, min: 0, description: 'Weight.', section: 'Trade and carrying' },
    maxStack: { kind: 'number' as const, default: 1, min: 1, description: 'How many fit in one stack.', section: 'Trade and carrying' },
    usedUp: { kind: 'flag' as const, default: false, description: 'One is used up each time it is used.', section: 'Use' },
    action: { kind: 'choice' as const, default: 'action', choices: ['action', 'bonus', 'free'], description: 'What using this item takes in a battle turn.', section: 'Use' },
    grantsWhen: { kind: 'choice' as const, default: 'worn', choices: ['worn', 'carried'], description: 'When the abilities inside it can be used: while it is worn or wielded, or while it is carried.', section: 'Use' },
    tags: { kind: 'list' as const, default: [], of: { kind: 'text' as const, default: '', description: 'A tag, such as cursed or silver.' }, description: 'Tags that boards and effects can check it by, such as cursed or quest.', section: 'Tags' }
  }
  count = 1

  canApply(host: Component | GameEntity): true | string {
    return host instanceof ItemHolder ? true : 'an item belongs in an inventory or equipment'
  }

  stackKey(): string | null {
    return this.id
  }

  stacksWith(other: Carried<Item, UniqueItem>): boolean {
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
    ctx.user.emit(OnItemUsed, ItemPayload.of({ item: this.id }), contextOf(ctx))
    ctx.user.emit(OnUse, UsePayload.of({ action: this.id, target: ctx.target?.uid ?? null }), contextOf(ctx))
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

/** Everything `entity` carries and wears: carried first, or worn first with `wornFirst`. */
export function heldItems(entity: GameEntity, { wornFirst = false }: { wornFirst?: boolean } = {}): Item[] {
  const worn = entity.comp(Equipment)?.comps.filter((c): c is Item => c instanceof Item) ?? []
  const carried = entity.comp(Inventory)?.items ?? []
  return wornFirst ? [...worn, ...carried] : [...carried, ...worn]
}

/**
 * A device `entity` can use right now: its own first (an innate gift), then on what it wears, then on what it carries;
 * with the item it sits on, if any.
 */
export function usableDevice<T extends Component & Device>(entity: GameEntity, Class: abstract new (...args: never[]) => T): { device: T; item: Item | null } | null {
  const own = entity.comp(Class)
  if (own?.usable()) return { device: own, item: null }
  for (const item of heldItems(entity, { wornFirst: true })) {
    const device = item.comp(Class)
    if (device?.usable()) return { device, item }
  }
  return null
}

export function isCarried(comp: Component): boolean {
  for (let at = comp.parent; at; at = at.parent) if (at instanceof ItemHolder) return true
  return false
}

/** Whether `comp` is on something worn: the nearest holder above it is Equipment. */
export function isWorn(comp: Component): boolean {
  for (let at = comp.parent; at; at = at.parent) if (at instanceof ItemHolder) return at instanceof Equipment
  return false
}

/** Where items are kept: an inventory or equipment. Each decides how an item leaves, is spent or is swapped in place. */
export abstract class ItemHolder extends Component implements Holds {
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
  static readonly DESCRIPTION: string = 'Items and gold carried.'
  static readonly PARAMS: ParamSchema = { slots: { kind: 'number', default: 20, min: 0, description: 'Stacks it can hold.' } }
  gold = 0

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'an inventory belongs on an entity'
  }

  get items(): Item[] {
    return this.comps.filter((c): c is Item => c instanceof Item)
  }

  /** Stacks it can hold. */
  protected get room(): number {
    return Number(this.params.slots)
  }

  private hasRoom(): boolean {
    return this.items.length < this.room
  }

  /** Tops up stacks that `incoming` stacks with; returns how many were put. */
  private topUp(incoming: Carried<Item, UniqueItem>, count: number): number {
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
    if (count - left > 0) this.entity?.emit(OnItemGained, ItemPayload.of({ item: String(def.id), count: count - left }))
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
    if (total > 0) this.entity?.emit(OnItemGained, ItemPayload.of({ item: item.id, count: total }))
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
    if (taken > 0) this.entity?.emit(OnItemLost, ItemPayload.of({ item: item.id, count: taken }))
    return taken
  }

  /** How many of an item it holds, all stacks together. */
  countOf(id: string): number {
    return this.items.reduce((sum, item) => (item.id === id ? sum + item.count : sum), 0)
  }

  /** Takes up to `count` of an item, from as many stacks as it needs; returns how many went. */
  takeOf(id: string, count: number): number {
    let left = count
    for (const stack of this.items) if (left > 0 && stack.id === id) left -= this.take(stack, left)
    return count - left
  }

  changeGold(amount: number): boolean {
    if (this.gold + amount < 0) return false
    this.gold += amount
    this.entity?.emit(OnGoldChanged, GoldPayload.of({ gold: this.gold, change: amount }))
    return true
  }

  /** Whether `actor` may look in and take from it: nobody may while its owner stands, anyone once the owner has fallen and its remains allow looting. */
  openTo(actor: GameEntity): true | string {
    const owner = this.entity
    if (!owner || owner === actor) return 'There is nothing to loot.'
    const body = owner.comp(Body)
    if (!body?.isDead) return `${owner.name} is still alive.`
    return body.remainsRules().lootable ? true : `${owner.name} cannot be looted.`
  }

  /** Runs as someone opens it, before anything is looked at or moved. */
  protected opening(_ctx: PerformContext): void {}

  /** Looking in, taking and putting, for whoever it is open to. */
  perform(verb: string, ctx: PerformContext): PerformResult | null {
    const move = LOOT_MOVES[verb]
    if (!move) return null
    const open = this.openTo(ctx.actor)
    if (open !== true) return { ok: false, message: open }
    this.opening(ctx)
    const bag = ctx.actor.comp(Inventory)
    if (!bag) return { ok: false, message: `${ctx.actor.name} has nothing to carry things in.` }
    return move(this, bag, ctx)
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
            this.entity?.emit(OnUnequipped, EquipPayload.of({ item: item.id, slot }))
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
      const beltCount = Math.max(0, Math.floor(this.entity?.comp(Body)?.value(beltDef.countStat) ?? 0))
      if (beltCount > 0) configured.push('belt')
    }
    const base = configured.flatMap((kind) => {
      const def = slotDef(catalog, kind)
      const label = def?.label ?? slotLabel(kind)
      const icon = def?.icon ?? ''
      if (!def?.countStat) return [{ id: kind, kind, label, icon }]
      const count = Math.max(0, Math.floor(this.entity?.comp(Body)?.value(def.countStat) ?? 0))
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
    this.entity?.emit(OnEquipped, EquipPayload.of({ item: item.id, slot }))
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
    this.entity?.emit(OnUnequipped, EquipPayload.of({ item: item.id, slot }))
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

/** Moves an item between bags, keeping its uid, count, state and pieces. Whatever does not fit goes back where it came from. */
function moveItem(item: Item, from: Inventory, to: Inventory): boolean {
  to.put(item)
  const left = item.count > 0 && item.parent !== to
  if (left) from.put(item)
  return !left
}

const named = (item: Item): string => String(item.params.label || item.id)

/** What each looting verb does between a bag being looted and the looter's own bag. */
const LOOT_MOVES: Record<string, (source: Inventory, bag: Inventory, ctx: PerformContext) => PerformResult> = {
  open: (source) => ({ ok: true, message: `Opened ${source.entity?.name ?? 'it'}.` }),
  take: (source, bag, ctx) => {
    const item = source.items.find((i) => i.uid === ctx.args.itemUid)
    if (!item) return { ok: false, message: 'That is not in there.' }
    const label = named(item)
    return moveItem(item, source, bag) ? { ok: true, message: `Took ${label}.` } : { ok: false, message: `No room for all of ${label}.` }
  },
  take_gold: (source, bag) => {
    const gold = source.gold
    if (gold <= 0) return { ok: false, message: 'There is no gold.' }
    source.changeGold(-gold)
    bag.changeGold(gold)
    return { ok: true, message: `Took ${gold} gold.` }
  },
  take_all: (source, bag, ctx) => {
    if (source.gold > 0) LOOT_MOVES.take_gold(source, bag, ctx)
    const left = [...source.items].filter((item) => !moveItem(item, source, bag))
    return left.length ? { ok: false, message: `No room for ${left.map(named).join(', ')}.` } : { ok: true, message: 'Took everything.' }
  },
  put: (source, bag, ctx) => {
    const item = bag.items.find((i) => i.uid === ctx.args.itemUid)
    if (!item) return { ok: false, message: 'You are not carrying that.' }
    const label = named(item)
    const where = source.entity?.name ?? 'it'
    return moveItem(item, bag, source) ? { ok: true, message: `Put ${label} in ${where}.` } : { ok: false, message: `${where} is full.` }
  }
}
