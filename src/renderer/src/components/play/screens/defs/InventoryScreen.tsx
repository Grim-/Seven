import { memo, useCallback, useMemo, useRef, useState, type MouseEvent } from 'react'
import { create } from 'zustand'
import {
  Backpack,
  Coins,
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
import { Equipment, Inventory, Item, Body } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { BrowsePick, EmptyState, VirtualGrid, VirtualList, openMenu, type BrowseOption, type MenuItem } from '../../../ui'
import { GameArtTile, ItemSlot, type ItemDrag } from '../../../../game/ui'
import { ItemBody, itemName, itemTip } from '../itemTip'
import { itemMeta } from '../gameMeta'
import { registerGameScreen, type GameAct, type ScreenProps } from '../registry'
import { setActionSlot } from '../../hud/actionSlots'
import { heldVerbs } from '../../verbs'
import { toast } from '../../../../store/toasts'
import { cn } from '../../../../lib/cn'

const BAG = 'bag'
const slotOfDrag = (from: string) => (from.startsWith('slot:') ? from.slice(5) : null)

const useBagHover = create<{ uid: string | null; set: (uid: string | null) => void }>((set) => ({
  uid: null,
  set: (uid) => set((s) => (s.uid === uid ? s : { uid }))
}))

interface BagItemView {
  meta: ReturnType<typeof itemMeta>
  tip: ReturnType<typeof itemTip>
  weight: number
  value: number
}

const BagSlotCell = memo(function BagSlotCell({
  item,
  view,
  selected,
  onDropItem,
  onPick,
  onHover,
  onDoubleClick,
  onMenu
}: {
  item: Item | null
  view: BagItemView | null
  selected: boolean
  onDropItem: (drag: ItemDrag) => void
  onPick: (uid: string) => void
  onHover: (uid: string | null) => void
  onDoubleClick: (item: Item) => void
  onMenu: (item: Item, e: MouseEvent) => void
}) {
  return (
    <ItemSlot
      size="lg"
      from={BAG}
      item={item && view ? { uid: item.uid, label: view.meta.label, count: item.count, image: view.meta.image } : null}
      selected={selected}
      tip={view?.tip}
      onDropItem={onDropItem}
      onClick={() => item && onPick(item.uid)}
      onHover={() => onHover(item ? item.uid : null)}
      onDoubleClick={() => item && onDoubleClick(item)}
      onMenu={item ? (e) => onMenu(item, e) : undefined}
    />
  )
})

const BagListRow = memo(function BagListRow({
  item,
  view,
  selected,
  onPick,
  onHover,
  onDoubleClick,
  onMenu
}: {
  item: Item
  view: BagItemView
  selected: boolean
  onPick: (uid: string) => void
  onHover: (uid: string | null) => void
  onDoubleClick: (item: Item) => void
  onMenu: (item: Item, e: MouseEvent) => void
}) {
  return (
    <div
      onClick={() => onPick(item.uid)}
      onMouseEnter={() => onHover(item.uid)}
      onDoubleClick={() => onDoubleClick(item)}
      onContextMenu={(e) => onMenu(item, e)}
      className={cn(
        'flex items-center gap-2.5 border-b border-line/20 px-2 py-1.5 transition-colors cursor-pointer',
        selected ? 'bg-accent/[0.09]' : 'hover:bg-panel/40'
      )}
    >
      <GameArtTile image={view.meta.image} label={view.meta.label} category="item" size="sm" count={item.count} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-display text-[13.5px] font-semibold text-ink">{view.meta.label}</span>
        {view.meta.description && (
          <span className="truncate font-body text-[10.5px] italic text-dim/85">{view.meta.description}</span>
        )}
      </div>
      <span className="font-data text-[10.5px] text-faint">{view.weight} lb</span>
      <span className="w-12 text-right font-data text-[10.5px] font-semibold text-accent">{view.value} GP</span>
    </div>
  )
})

function BagInspectAside({
  entity,
  act,
  visitor,
  catalog,
  equipment,
  picked,
  defaultUid,
  onMenu
}: {
  entity: GameEntity
  act: GameAct
  visitor: ScreenProps['visitor']
  catalog: ScreenProps['catalog']
  equipment: Equipment | null
  picked: string | null
  defaultUid: string | null
  onMenu: (item: Item, e: MouseEvent) => void
}) {
  const hoveredUid = useBagHover((s) => s.uid)
  const inspectedUid = hoveredUid ?? picked ?? defaultUid
  const selected = inspectedUid ? findBagItem(entity, inspectedUid) : null
  const meta = selected ? itemMeta(selected, catalog) : null
  const worn = selected && equipment ? equipment.fitting(selected).flatMap((s) => equipment.inSlot(s) ?? []) : []
  const selectedFitting = selected && equipment ? equipment.fitting(selected) : []
  void visitor

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-y-auto md:border-l md:border-line/25 md:pl-4 pr-0.5">
      {selected && meta ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <GameArtTile
              image={meta.image}
              label={meta.label}
              category="item"
              size="lg"
              count={selected.count}
              className="shrink-0"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="font-display text-[17px] font-bold leading-tight text-ink">{meta.label}</h2>
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
                <span className="font-data text-accent">{Number(selected.params.value || 0)} GP</span>
                <span className="text-line/60">·</span>
                <span className="font-data text-faint">{Number(selected.params.weight || 0)} lb</span>
                {selected.count > 1 && <span className="text-faint">· ×{selected.count}</span>}
              </div>
            </div>
          </div>

          {meta.description && (
            <p className="border-l-2 border-accent/60 pl-2.5 font-body text-[12px] italic leading-relaxed text-dim">
              {meta.description}
            </p>
          )}

          <div className="border-t border-line/25 pt-2.5">
            <ItemBody item={selected} worn={worn} catalog={catalog} showDescription={false} />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/25 pt-3 text-[12px] font-medium">
            {selected.usable() && (
              <button
                type="button"
                onClick={() =>
                  act((e) => {
                    const found = findBagItem(e, selected.uid)
                    return found ? found.use({ user: e, target: e, at: null, distance: 0 }) : 'it is gone'
                  })
                }
                className="flex items-center gap-1 text-accent hover:opacity-80 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Use</span>
              </button>
            )}

            {selectedFitting.length > 0 && equipment && (
              <button
                type="button"
                onClick={() =>
                  act((e) => {
                    const found = findBagItem(e, selected.uid)
                    return found ? (e.comp(Equipment)?.equip(found, selectedFitting[0]) ?? 'no equipment') : 'it is gone'
                  })
                }
                className="flex items-center gap-1 text-accent hover:opacity-80 cursor-pointer"
              >
                <Shirt className="h-3.5 w-3.5" />
                <span>Equip</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => onMenu(selected, e)}
              className="flex items-center gap-1 text-dim hover:text-ink cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Pin / More…</span>
            </button>

            <button
              type="button"
              onClick={() =>
                act((e) => {
                  const found = findBagItem(e, selected.uid)
                  return found && e.comp(Inventory)?.take(found, 1) ? true : 'nothing dropped'
                })
              }
              className="flex items-center gap-1 text-faint hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Drop</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-faint">
          <Backpack className="h-7 w-7 opacity-35" />
          <span className="font-display text-[14px] text-dim">Empty Satchel</span>
        </div>
      )}
    </aside>
  )
}

const SORT_OPTIONS: BrowseOption[] = [
  { value: 'default', label: 'Bag order', group: 'Sort satchel' },
  { value: 'name', label: 'Name', group: 'Sort satchel' },
  { value: 'value', label: 'Value (high → low)', group: 'Sort satchel' },
  { value: 'weight', label: 'Weight (heavy → light)', group: 'Sort satchel' }
]

function findBagItem(entity: GameEntity, uid: string): Item | null {
  return entity.comp(Inventory)?.items.find((i) => i.uid === uid) ?? null
}

function bagItemActions(item: Item, entity: GameEntity, act: GameAct, sheet: string): MenuItem[] {
  const equipment = entity.comp(Equipment)
  const fitting = equipment?.fitting(item) ?? []
  const uid = item.uid
  const withItem = (run: (found: Item, e: GameEntity) => true | string) =>
    act((e) => {
      const found = findBagItem(e, uid)
      return found ? run(found, e) : 'it is gone'
    })
  const items: MenuItem[] = heldVerbs(item.comps, { name: itemName(item), body: item.uid, sheet }).map(({ label, icon: Icon, run }) => ({
    label,
    icon: <Icon className="h-3.5 w-3.5" />,
    onSelect: () => void run()
  }))

  if (item.usable()) {
    items.push({
      label: 'Use',
      icon: <Play className="h-3.5 w-3.5" />,
      onSelect: () => withItem((found, e) => found.use({ user: e, target: e, at: null, distance: 0 }))
    })
  }
  if (fitting.length === 1 && equipment) {
    items.push({
      label: `Equip (${equipment.label(fitting[0])})`,
      icon: <Shirt className="h-3.5 w-3.5" />,
      onSelect: () => withItem((found, e) => e.comp(Equipment)?.equip(found, fitting[0]) ?? 'no equipment')
    })
  } else if (fitting.length > 1 && equipment) {
    items.push({
      label: 'Equip in',
      icon: <Shirt className="h-3.5 w-3.5" />,
      children: fitting.map((slot) => ({
        label: equipment.label(slot),
        onSelect: () => withItem((found, e) => e.comp(Equipment)?.equip(found, slot) ?? 'no equipment')
      }))
    })
  }

  items.push({
    label: 'Pin to Action Bar',
    icon: <Sparkles className="h-3.5 w-3.5" />,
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

  items.push({
    label: 'Drop one',
    icon: <Minus className="h-3.5 w-3.5" />,
    onSelect: () => withItem((found, e) => (e.comp(Inventory)?.take(found, 1) ? true : 'nothing dropped'))
  })
  if (item.count > 1) {
    items.push({
      label: 'Drop all',
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      onSelect: () => withItem((found, e) => (e.comp(Inventory)?.take(found, found.count) ? true : 'nothing dropped'))
    })
  }
  return items
}

function quickBagAction(item: Item, entity: GameEntity, act: GameAct, sheet: string): void {
  const first = bagItemActions(item, entity, act, sheet).find((i) => i.onSelect)
  first?.onSelect?.()
}

type BagCategory = 'all' | 'gear' | 'consumable' | 'misc'
type BagSort = 'default' | 'name' | 'value' | 'weight'

/**
 * Pure Backpack / Satchel Panel (ZERO equipment mixing!):
 * - Shows strictly carried items in fixed-square 56×56px sockets
 * - Drag items directly into the open Equipment [E] panel or onto the Action Bar
 */
function InventoryScreen({ entity, act, visitor, catalog }: ScreenProps) {
  const bag = entity.comp(Inventory)
  const equipment = entity.comp(Equipment)
  const stats = entity.comp(Body)
  const scrollerRef = useRef<HTMLDivElement>(null)

  const [picked, setPicked] = useState<string | null>(null)
  const [category, setCategory] = useState<BagCategory>('all')
  const [sortBy, setSortBy] = useState<BagSort>('default')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [search, setSearch] = useState('')

  const defaultUid = useMemo(() => bag?.items[0]?.uid ?? null, [bag])

  const filteredItems = useMemo(() => {
    if (!bag) return []
    const q = search.trim().toLowerCase()
    const list = bag.items.filter((item) => {
      const m = itemMeta(item, catalog)
      if (q && !m.label.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) return false
      if (category === 'all') return true
      if (category === 'consumable') return item.usable()
      const isGear = (equipment?.fitting(item).length ?? 0) > 0
      if (category === 'gear') return isGear
      return !isGear && !item.usable()
    })
    if (sortBy === 'name') return [...list].sort((a, b) => itemName(a, catalog).localeCompare(itemName(b, catalog)))
    if (sortBy === 'value') return [...list].sort((a, b) => Number(b.params.value || 0) - Number(a.params.value || 0))
    if (sortBy === 'weight') return [...list].sort((a, b) => Number(b.params.weight || 0) - Number(a.params.weight || 0))
    return list
  }, [bag, catalog, category, equipment, search, sortBy])

  const itemViews = useMemo(() => {
    const map = new Map<string, BagItemView>()
    for (const item of filteredItems) {
      const worn = equipment ? equipment.fitting(item).flatMap((s) => equipment.inSlot(s) ?? []) : []
      map.set(item.uid, {
        meta: itemMeta(item, catalog),
        tip: itemTip(item, worn, catalog),
        weight: Number(item.params.weight || 0),
        value: Number(item.params.value || 0)
      })
    }
    return map
  }, [filteredItems, equipment, catalog])

  const setHoveredUid = useCallback((uid: string | null) => useBagHover.getState().set(uid), [])
  const handleMenu = useCallback(
    (item: Item, e: MouseEvent) => openMenu(e, itemName(item, catalog), bagItemActions(item, entity, act, visitor.sheet)),
    [catalog, entity, act, visitor.sheet]
  )
  const handleQuickAction = useCallback(
    (item: Item) => quickBagAction(item, entity, act, visitor.sheet),
    [entity, act, visitor.sheet]
  )
  const toBag = useCallback(
    (drag: ItemDrag) => {
      const slot = slotOfDrag(drag.from)
      if (slot) act((e) => e.comp(Equipment)?.unequip(slot) ?? 'no equipment')
    },
    [act]
  )

  if (!bag) return <EmptyState title="No inventory">This character has no backpack or satchel.</EmptyState>

  const weight = bag.items.reduce((sum, i) => sum + Number(i.params.weight) * i.count, 0)
  const maxCarry = stats?.value('carry') || stats?.value('carry weight') || 90
  const capacity = Math.max(16, Number(bag.params.slots) || 24)
  const gold = bag.gold
  const activeUid = picked ?? defaultUid
  const slotCount = Math.max(capacity, filteredItems.length)

  return (
    <div
      className="grid h-full min-h-0 grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_256px]"
      onMouseLeave={() => setHoveredUid(null)}
    >
      {/* 1. LEFT: PURE FIXED-SQUARE BACKPACK GRID */}
      <section className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 flex-col gap-2 pb-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-data text-[11px] text-faint">
              {bag.items.length} / {capacity} stacks
            </span>

            <div className="flex items-center gap-4 text-[11.5px]">
              <span className="flex items-center gap-1 text-dim">
                <Weight className="h-3.5 w-3.5 text-tint-cyan" />
                <span className={cn('font-data font-semibold', weight > maxCarry ? 'text-alert' : 'text-ink')}>
                  {Math.round(weight * 10) / 10} / {maxCarry} lb
                </span>
              </span>
              <span className="flex items-center gap-1 font-data font-bold text-accent">
                <Coins className="h-3.5 w-3.5" />
                <span>{gold} GP</span>
              </span>
            </div>
          </div>

          <div className="h-[2px] w-full overflow-hidden bg-line/25">
            <div
              className={cn(
                'h-full transition-all duration-300',
                weight > maxCarry ? 'bg-alert' : weight > maxCarry * 0.8 ? 'bg-accent' : 'bg-tint-cyan'
              )}
              style={{ width: `${Math.min(100, Math.round((weight / Math.max(1, maxCarry)) * 100))}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <nav className="flex items-center gap-3.5 text-[11.5px]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'gear', label: 'Gear' },
                  { id: 'consumable', label: 'Consumables' },
                  { id: 'misc', label: 'Misc' }
                ] as const
              ).map((c) => {
                const active = category === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={cn(
                      'relative pb-1 font-medium transition-colors cursor-pointer',
                      active ? 'text-ink' : 'text-dim/75 hover:text-ink'
                    )}
                  >
                    {c.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-accent to-transparent" />
                    )}
                  </button>
                )
              })}
            </nav>

            <div className="relative min-w-[110px] flex-1">
              <Search className="pointer-events-none absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="h-6 w-full border-b border-line/35 bg-transparent pl-4 pr-1 text-[11px] text-ink placeholder:text-faint/75 focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <BrowsePick
                value={sortBy}
                options={SORT_OPTIONS}
                placeholder="Sort"
                searchable={false}
                onChange={(v) => setSortBy((v as BagSort) || 'default')}
                className="h-6 w-28 border-line/35 bg-transparent text-[10.5px]"
                popoverClassName="w-44 p-1.5"
              />

              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
                title={viewMode === 'grid' ? 'Compact list view' : 'Fixed-square socket grid'}
                className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent transition-colors cursor-pointer"
              >
                {viewMode === 'grid' ? <List className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto pt-1 pr-1">
          {viewMode === 'grid' ? (
            <VirtualGrid
              count={slotCount}
              scroller={scrollerRef}
              cell={56}
              gap={8}
              estimateRow={56}
              measure={false}
              keyOf={(i) => filteredItems[i]?.uid ?? `empty.${i}`}
            >
              {(i) => {
                const item = filteredItems[i] ?? null
                const view = item ? (itemViews.get(item.uid) ?? null) : null
                return (
                  <BagSlotCell
                    item={item}
                    view={view}
                    selected={Boolean(item && item.uid === activeUid)}
                    onDropItem={toBag}
                    onPick={setPicked}
                    onHover={setHoveredUid}
                    onDoubleClick={handleQuickAction}
                    onMenu={handleMenu}
                  />
                )
              }}
            </VirtualGrid>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center font-body text-[12.5px] italic text-faint">
              Nothing matching that in your satchel.
            </div>
          ) : (
            <VirtualList
              count={filteredItems.length}
              scroller={scrollerRef}
              estimate={44}
              keyOf={(i) => filteredItems[i].uid}
            >
              {(i) => {
                const item = filteredItems[i]
                const view = itemViews.get(item.uid)!
                return (
                  <BagListRow
                    item={item}
                    view={view}
                    selected={item.uid === activeUid}
                    onPick={setPicked}
                    onHover={setHoveredUid}
                    onDoubleClick={handleQuickAction}
                    onMenu={handleMenu}
                  />
                )
              }}
            </VirtualList>
          )}
        </div>
      </section>

      {/* 2. RIGHT: COMPACT ITEM INSPECTION PEDESTAL */}
      <BagInspectAside
        entity={entity}
        act={act}
        visitor={visitor}
        catalog={catalog}
        equipment={equipment}
        picked={picked}
        defaultUid={defaultUid}
        onMenu={handleMenu}
      />
    </div>
  )
}

registerGameScreen({
  id: 'inventory',
  label: 'Inventory',
  icon: <Backpack />,
  key: 'i',
  order: 20,
  defaultSize: { w: 680, h: 500 },
  when: (entity) => Boolean(entity.comp(Inventory)),
  Screen: InventoryScreen
})
