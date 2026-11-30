import { useMemo, useState, type MouseEvent } from 'react'
import {
  Backpack,
  Coins,
  Hand,
  LayoutGrid,
  List,
  Minus,
  Play,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  Weight
} from 'lucide-react'
import { Equipment, Inventory, Item, Stats } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { ActionBar, EmptyState, openMenu, type MenuItem } from '../../ui'
import { GameArtTile, ItemSlot, type ItemDrag } from '../../../game/ui'
import { ItemBody, itemName, itemTip } from './itemTip'
import { itemMeta } from './gameMeta'
import { registerGameScreen, type GameAct, type ScreenProps } from './registry'
import { setActionSlot } from '../hud/actionSlots'
import { toast } from '../../../store/toasts'
import { cn } from '../../../lib/cn'

const BAG = 'bag'
const slotOfDrag = (from: string) => (from.startsWith('slot:') ? from.slice(5) : null)

function findItem(entity: GameEntity, uid: string): Item | null {
  const bag = entity.comp(Inventory)?.items ?? []
  const worn = entity.comp(Equipment)?.comps ?? []
  return [...bag, ...worn].find((c): c is Item => c instanceof Item && c.uid === uid) ?? null
}

function itemActions(item: Item, entity: GameEntity, act: GameAct, sheet: string): MenuItem[] {
  const equipment = entity.comp(Equipment)
  const worn = equipment?.slotOf(item) ?? null
  const fitting = equipment?.fitting(item) ?? []
  const uid = item.uid
  const withItem = (run: (found: Item, e: GameEntity) => true | string) =>
    act((e) => {
      const found = findItem(e, uid)
      return found ? run(found, e) : 'it is gone'
    })
  const items: MenuItem[] = []

  if (item.usable()) {
    items.push({
      label: 'Use',
      icon: <Play />,
      onSelect: () => withItem((found, e) => found.use({ user: e, target: e, at: null, distance: 0 }))
    })
  }
  if (worn) {
    items.push({
      label: 'Unequip',
      icon: <Hand />,
      onSelect: () => act((e) => e.comp(Equipment)?.unequip(worn) ?? 'no equipment')
    })
  } else if (fitting.length === 1 && equipment) {
    items.push({
      label: `Equip (${equipment.label(fitting[0])})`,
      icon: <Shirt />,
      onSelect: () => withItem((found, e) => e.comp(Equipment)?.equip(found, fitting[0]) ?? 'no equipment')
    })
  } else if (fitting.length > 1 && equipment) {
    items.push({
      label: 'Equip in',
      icon: <Shirt />,
      children: fitting.map((slot) => ({
        label: equipment.label(slot),
        onSelect: () => withItem((found, e) => e.comp(Equipment)?.equip(found, slot) ?? 'no equipment')
      }))
    })
  }

  items.push({
    label: 'Pin to Action Bar',
    icon: <Sparkles />,
    children: Array.from({ length: 8 }, (_, i) => ({
      label: `Items Slot ${i + 1}`,
      onSelect: () => {
        setActionSlot(sheet, 32 + i, {
          kind: 'item',
          uid: item.uid,
          id: item.id,
          label: itemName(item)
        })
        toast.info('Action Bar', `Assigned ${itemName(item)} to Items Slot ${i + 1}`)
      }
    }))
  })

  if (!worn) {
    items.push({
      label: 'Drop one',
      icon: <Minus />,
      onSelect: () => withItem((found, e) => (e.comp(Inventory)?.take(found, 1) ? true : 'nothing dropped'))
    })
    if (item.count > 1) {
      items.push({
        label: 'Drop all',
        icon: <Trash2 />,
        danger: true,
        onSelect: () => withItem((found, e) => (e.comp(Inventory)?.take(found, found.count) ? true : 'nothing dropped'))
      })
    }
  }
  return items
}

function quick(item: Item, entity: GameEntity, act: GameAct, sheet: string): void {
  const first = itemActions(item, entity, act, sheet).find((i) => i.onSelect)
  first?.onSelect?.()
}

type BagCategory = 'all' | 'equipped' | 'gear' | 'consumable' | 'misc'
type BagSort = 'default' | 'name' | 'value' | 'weight'

function InventoryScreen({ entity, act, visitor, catalog }: ScreenProps) {
  const bag = entity.comp(Inventory)
  const equipment = entity.comp(Equipment)
  const stats = entity.comp(Stats)
  const metaOf = (item: Item) => itemMeta(item, catalog)

  const [picked, setPicked] = useState<string | null>(null)
  const [hoveredUid, setHoveredUid] = useState<string | null>(null)
  const [category, setCategory] = useState<BagCategory>('all')
  const [sortBy, setSortBy] = useState<BagSort>('default')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [search, setSearch] = useState('')

  const wornItems = useMemo(
    () => (equipment?.comps.filter((c): c is Item => c instanceof Item) ?? []),
    [equipment]
  )

  const defaultUid = useMemo(
    () => bag?.items[0]?.uid ?? wornItems[0]?.uid ?? null,
    [bag, wornItems]
  )

  if (!bag) return <EmptyState title="No inventory">This character's template has no inventory.</EmptyState>

  const inspectedUid = hoveredUid ?? picked ?? defaultUid
  const selected = inspectedUid ? findItem(entity, inspectedUid) : null

  const wornIn = (item: Item) =>
    equipment && !equipment.slotOf(item) ? equipment.fitting(item).flatMap((s) => equipment.inSlot(s) ?? []) : []
  const menu = (item: Item) => (e: MouseEvent) =>
    openMenu(e, itemName(item, catalog), itemActions(item, entity, act, visitor.sheet))

  const weight = bag.items.reduce((sum, i) => sum + Number(i.params.weight) * i.count, 0)
  const maxCarry = stats?.value('carry') || stats?.value('carry weight') || 90
  const capacity = Math.max(24, Number(bag.params.slots) || 24)
  const gold = bag.gold

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    const source = category === 'equipped' ? wornItems : bag.items
    const list = source.filter((item) => {
      const m = itemMeta(item, catalog)
      if (q && !m.label.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) return false
      if (category === 'all' || category === 'equipped') return true
      if (category === 'consumable') return item.usable()
      const isGear = (equipment?.fitting(item).length ?? 0) > 0
      if (category === 'gear') return isGear
      return !isGear && !item.usable()
    })
    if (sortBy === 'name') return [...list].sort((a, b) => itemName(a, catalog).localeCompare(itemName(b, catalog)))
    if (sortBy === 'value') return [...list].sort((a, b) => Number(b.params.value || 0) - Number(a.params.value || 0))
    if (sortBy === 'weight') return [...list].sort((a, b) => Number(b.params.weight || 0) - Number(a.params.weight || 0))
    return list
  }, [bag.items, wornItems, catalog, category, equipment, search, sortBy])

  const toBag = (drag: ItemDrag) => {
    const slot = slotOfDrag(drag.from)
    if (slot) act((e) => e.comp(Equipment)?.unequip(slot) ?? 'no equipment')
  }

  return (
    <div
      className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-[1fr_324px]"
      onMouseLeave={() => setHoveredUid(null)}
    >
      {/* 1. LEFT/MAIN: CLEAN FIXED 56x56 BACKPACK GRID / LIST */}
      <section className="flex h-full min-h-0 flex-col border border-line/50 tone-panel-70 p-3">
        <div className="flex shrink-0 flex-col gap-2 border-b border-line/45 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">BACKPACK</span>
              <span className="font-data text-[10.5px] text-dim">
                {bag.items.length} / {capacity} stacks
              </span>
              {wornItems.length > 0 && (
                <span className="font-data text-[10px] text-faint">· {wornItems.length} equipped (see Character [C])</span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-[10.5px] text-dim">
                <Weight className="h-3.5 w-3.5 text-tint-cyan" />
                <span className={cn('font-data font-semibold', weight > maxCarry ? 'text-alert' : 'text-ink')}>
                  {Math.round(weight * 10) / 10} / {maxCarry} lbs
                </span>
              </div>
              <span className="flex items-center gap-1 font-data text-[11.5px] font-bold text-accent">
                <Coins className="h-3.5 w-3.5" />
                <span>{gold} GP</span>
              </span>
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden tone-well-80">
            <div
              className={cn(
                'h-full transition-all duration-300',
                weight > maxCarry ? 'bg-alert' : weight > maxCarry * 0.8 ? 'bg-accent' : 'bg-tint-cyan'
              )}
              style={{ width: `${Math.min(100, Math.round((weight / Math.max(1, maxCarry)) * 100))}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'equipped', label: `Equipped (${wornItems.length})` },
                  { id: 'gear', label: 'Gear' },
                  { id: 'consumable', label: 'Consumables' },
                  { id: 'misc', label: 'Misc' }
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    'border px-2 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                    category === c.id
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/40 tone-well-50 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[140px] flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items or descriptions…"
                className="h-6 w-full border border-line/45 tone-well-80 pl-6 pr-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as BagSort)}
              className="h-6 border border-line/45 tone-well-80 px-1.5 text-[10.5px] text-dim focus:border-accent focus:outline-none"
            >
              <option value="default">Sort: Bag</option>
              <option value="name">Sort: Name</option>
              <option value="value">Sort: Value</option>
              <option value="weight">Sort: Weight</option>
            </select>

            <div className="flex items-center border border-line/45 tone-well-70">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                className={cn(
                  'flex h-6 w-6 items-center justify-center cursor-pointer',
                  viewMode === 'grid' ? 'bg-accent/20 text-accent' : 'text-dim hover:text-ink'
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                className={cn(
                  'flex h-6 w-6 items-center justify-center border-l border-line/40 cursor-pointer',
                  viewMode === 'list' ? 'bg-accent/20 text-accent' : 'text-dim hover:text-ink'
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pt-3 pr-1">
          {viewMode === 'grid' ? (
            <div
              className="grid justify-start gap-1.5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, 56px)' }}
            >
              {Array.from(
                { length: category === 'equipped' ? filteredItems.length : Math.max(capacity, filteredItems.length) },
                (_, i) => {
                  const item = filteredItems[i] ?? null
                  const meta = item ? metaOf(item) : null
                  return (
                    <ItemSlot
                      key={item?.uid ?? `empty.${i}`}
                      size="lg"
                      from={BAG}
                      item={item && meta ? { uid: item.uid, label: meta.label, count: item.count, image: meta.image } : null}
                      selected={!!item && item.uid === (picked ?? defaultUid)}
                      tip={item ? itemTip(item, wornIn(item), catalog) : undefined}
                      onDropItem={toBag}
                      onClick={() => item && setPicked(item.uid)}
                      onHover={() => setHoveredUid(item ? item.uid : null)}
                      onDoubleClick={() => item && quick(item, entity, act, visitor.sheet)}
                      onMenu={item ? menu(item) : undefined}
                    />
                  )
                }
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {filteredItems.map((item) => {
                const meta = metaOf(item)
                const isSelected = item.uid === (picked ?? defaultUid)
                const wornSlot = equipment?.slotOf(item) ?? null
                const itemWeight = Number(item.params.weight || 0)
                const itemVal = Number(item.params.value || 0)
                return (
                  <div
                    key={item.uid}
                    onClick={() => setPicked(item.uid)}
                    onMouseEnter={() => setHoveredUid(item.uid)}
                    onDoubleClick={() => quick(item, entity, act, visitor.sheet)}
                    onContextMenu={menu(item)}
                    className={cn(
                      'flex items-center gap-2.5 border px-2 py-1.5 transition-colors cursor-pointer',
                      isSelected
                        ? 'border-accent bg-accent/10'
                        : 'border-line/35 tone-well-50 hover:border-line-strong'
                    )}
                  >
                    <GameArtTile image={meta.image} label={meta.label} category="item" size="sm" count={item.count} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-ink">{meta.label}</span>
                        {wornSlot && (
                          <span className="border border-tint-cyan/45 bg-tint-cyan/15 px-1 font-label text-[8px] font-bold caps text-tint-cyan">
                            {equipment?.label(wornSlot)}
                          </span>
                        )}
                      </div>
                      {meta.description && <span className="truncate text-[10.5px] text-faint">{meta.description}</span>}
                    </div>
                    <span className="font-data text-[10.5px] text-dim">{itemWeight} lb</span>
                    <span className="w-14 text-right font-data text-[10.5px] font-semibold text-accent">{itemVal} GP</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        quick(item, entity, act, visitor.sheet)
                      }}
                      className="border border-line/50 tone-panel-80 px-2 py-0.5 text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
                    >
                      {wornSlot ? 'Unequip' : item.usable() ? 'Use' : 'Equip'}
                    </button>
                  </div>
                )
              })}
              {filteredItems.length === 0 && (
                <div className="py-10 text-center text-[12px] text-faint">No items match this filter.</div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. RIGHT COLUMN: LIVE ITEM INSPECTOR & COMPARISON */}
      <section className="flex h-full min-h-0 flex-col justify-between border border-line/50 tone-panel-70 p-3">
        {selected ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
              <div className="flex items-start gap-3 border-b border-line/45 pb-3">
                <GameArtTile
                  image={metaOf(selected).image}
                  label={metaOf(selected).label}
                  category="item"
                  size="xl"
                  count={selected.count}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-[15px] font-bold leading-snug text-ink">{metaOf(selected).label}</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {equipment?.slotOf(selected) ? (
                      <span className="border border-tint-cyan/45 bg-tint-cyan/15 px-1.5 py-0.5 font-label text-[9px] font-bold caps text-tint-cyan">
                        Equipped · {equipment.label(equipment.slotOf(selected)!)}
                      </span>
                    ) : (
                      <span className="border border-line/50 tone-well-70 px-1.5 py-0.5 font-label text-[9px] caps text-dim">
                        In Backpack
                      </span>
                    )}
                    {selected.usable() && (
                      <span className="border border-ok/45 bg-ok/15 px-1.5 py-0.5 font-label text-[9px] font-bold caps text-ok">
                        Usable
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 font-data text-[10.5px] text-dim">
                    <span>{Number(selected.params.value || 0)} GP</span>
                    <span>{Number(selected.params.weight || 0)} lbs</span>
                    {selected.count > 1 && <span className="text-accent">Qty ×{selected.count}</span>}
                  </div>
                </div>
              </div>

              {metaOf(selected).description && (
                <p className="border-l-2 border-accent/50 pl-2.5 text-[12px] leading-relaxed text-dim">
                  {metaOf(selected).description}
                </p>
              )}

              <div className="border border-line/35 tone-well-50 p-2.5">
                <ItemBody item={selected} worn={wornIn(selected)} catalog={catalog} showDescription={false} />
              </div>
            </div>

            <div className="mt-3 shrink-0 border-t border-line/45 pt-2.5">
              <ActionBar items={itemActions(selected, entity, act, visitor.sheet)} />
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-faint">
            <Backpack className="h-8 w-8 opacity-40" />
            <span className="text-[12px]">Backpack is empty</span>
            <span className="text-[11px] text-faint/80">Items looted, bought, or gifted appear here.</span>
          </div>
        )}
      </section>
    </div>
  )
}

registerGameScreen({
  id: 'inventory',
  label: 'Inventory',
  icon: <Backpack />,
  key: 'i',
  order: 20,
  Screen: InventoryScreen
})
