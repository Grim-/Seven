import { useState, type MouseEvent } from 'react'
import { FlaskConical, Hand, Play, Shield, Shirt } from 'lucide-react'
import { Equipment, Inventory, Item, Stats } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { EmptyState, openMenu, type MenuItem } from '../../ui'
import { KindIcon } from '../../../lib/library'
import { GameArtTile, ItemSlot, type ItemDrag } from '../../../game/ui'
import { itemMeta } from './gameMeta'
import { itemTip } from './itemTip'
import { registerGameScreen, type ScreenProps } from './registry'
import { heldVerbs } from '../verbs'

const slotFrom = (slot: string) => `slot:${slot}`
const slotOfDrag = (from: string) => (from.startsWith('slot:') ? from.slice(5) : null)

function findItem(entity: GameEntity, uid: string): Item | null {
  const bag = entity.comp(Inventory)?.items ?? []
  const worn = entity.comp(Equipment)?.comps ?? []
  return [...bag, ...worn].find((c): c is Item => c instanceof Item && c.uid === uid) ?? null
}

/**
 * Dynamic Arbitrary-Slot Equipment & Utility Belt Panel:
 * - Renders EVERY slot defined on the character (standard or custom Isekai slots like Wings, Tail, Core, Extra Arms)
 * - Strictly fixed-square sockets; drag items directly from an open Inventory panel or click any slot to equip/swap
 * - Can be opened side-by-side with Character (watch stats update live) or Inventory (drag-and-drop gear!)
 */
function EquipmentScreen({ entity, catalog, visitor, act }: ScreenProps) {
  const equipment = entity.comp(Equipment)
  const bag = entity.comp(Inventory)
  const stats = entity.comp(Stats)
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)

  if (!equipment) {
    return <EmptyState title="No equipment slots">This entity has no Equipment component.</EmptyState>
  }

  const allSlots = equipment.slotList()
  const bodySlots = allSlots.filter((s) => s.kind !== 'belt')
  const beltSlots = allSlots.filter((s) => s.kind === 'belt')
  const armour = Math.round(stats?.value('armour') ?? stats?.value('armor') ?? 10)
  const wornCount = bodySlots.filter((s) => equipment.inSlot(s.id)).length

  const toSlot = (slot: string) => (drag: ItemDrag) =>
    act((e) => {
      const eq = e.comp(Equipment)
      if (!eq) return 'no equipment'
      const from = slotOfDrag(drag.from)
      if (from) {
        const off = eq.unequip(from)
        if (off !== true) return off
      }
      const found = findItem(e, drag.uid)
      return found ? eq.equip(found, slot) : 'it is gone'
    })

  const openSlotMenu = (slotId: string, slotLabel: string, worn: Item | null) => (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const fitting = (bag?.items ?? []).filter((item) => equipment.fitting(item).includes(slotId))
    const items: MenuItem[] = worn
      ? heldVerbs(worn.comps, { name: itemMeta(worn, catalog).label, body: worn.uid, sheet: visitor.sheet }).map(({ label, icon: Icon, run }) => ({
          label,
          icon: <Icon className="h-3.5 w-3.5" />,
          onSelect: () => void run()
        }))
      : []
    if (worn && worn.usable()) {
      items.push({
        label: `Use ${itemMeta(worn, catalog).label}`,
        icon: <Play className="h-3.5 w-3.5" />,
        onSelect: () =>
          act((ent) => {
            const found = findItem(ent, worn.uid)
            return found ? found.use({ user: ent, target: ent, at: null, distance: 0 }) : 'it is gone'
          })
      })
    }
    if (worn) {
      items.push({
        label: 'Unequip',
        icon: <Hand className="h-3.5 w-3.5" />,
        onSelect: () => act((ent) => ent.comp(Equipment)?.unequip(slotId) ?? 'no equipment')
      })
    }
    if (fitting.length > 0) {
      items.push({
        label: worn ? 'Swap with…' : 'Equip from Satchel…',
        icon: <Shirt className="h-3.5 w-3.5" />,
        children: fitting.map((f) => ({
          label: itemMeta(f, catalog).label,
          onSelect: () =>
            act((ent) => {
              const found = findItem(ent, f.uid)
              return found ? (ent.comp(Equipment)?.equip(found, slotId) ?? 'no equipment') : 'it is gone'
            })
        }))
      })
    }
    if (!items.length) return
    openMenu(e, worn ? itemMeta(worn, catalog).label : slotLabel, items)
  }

  const activeItem = selectedSlot ? equipment.inSlot(selectedSlot) : null
  const activeCandidates = selectedSlot
    ? (bag?.items ?? []).filter((i) => equipment.fitting(i).includes(selectedSlot))
    : []

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 text-ink">
      {/* QUIET SUMMARY HEADER */}
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-[16px] font-semibold text-ink">Worn &amp; Attuned</span>
          <span className="font-data text-[10.5px] text-faint">
            {wornCount} / {bodySlots.length} slots
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-data text-[12px] font-bold text-tint-cyan">
          <Shield className="h-3.5 w-3.5" />
          <span>{armour} AC</span>
        </span>
      </div>

      {/* ADAPTIVE FIXED-SQUARE EQUIPMENT SOCKET GRID (SUPPORTS ANY NUMBER OF CUSTOM SLOTS!) */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-5">
        <div
          className="grid justify-start gap-x-3 gap-y-3.5"
          style={{ gridTemplateColumns: 'repeat(auto-fill, 72px)' }}
        >
          {bodySlots.map((slot) => {
            const item = equipment.inSlot(slot.id)
            const meta = item ? itemMeta(item, catalog) : null
            return (
              <div key={slot.id} className="flex w-[72px] flex-col items-center gap-1">
                <ItemSlot
                  size="lg"
                  from={slotFrom(slot.id)}
                  label={slot.label}
                  icon={slot.icon ? <KindIcon name={slot.icon} /> : undefined}
                  item={item && meta ? { uid: item.uid, label: meta.label, count: item.count, image: meta.image } : null}
                  selected={selectedSlot === slot.id}
                  tip={
                    item
                      ? itemTip(item, undefined, catalog)
                      : { title: slot.label, body: <span className="text-[11px] text-dim">Drop gear here or click to equip</span> }
                  }
                  onDropItem={toSlot(slot.id)}
                  onClick={() => setSelectedSlot((cur) => (cur === slot.id ? null : slot.id))}
                  onDoubleClick={() => item && act((ent) => ent.comp(Equipment)?.unequip(slot.id) ?? 'no equipment')}
                  onMenu={openSlotMenu(slot.id, slot.label, item)}
                />
                <span className="max-w-[70px] truncate text-center text-[10px] text-dim">
                  {meta ? meta.label : slot.label}
                </span>
              </div>
            )
          })}
        </div>

        {/* UTILITY BELT (ONLY SHOWN WHEN CHARACTER HAS BELT SLOTS) */}
        {beltSlots.length > 0 && (
          <div className="flex flex-col gap-2.5 border-t border-line/25 pt-3.5">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[14px] font-semibold text-dim">Utility Belt</span>
              <span className="font-data text-[10px] text-faint">
                {beltSlots.filter((s) => equipment.inSlot(s.id)).length} / {beltSlots.length}
              </span>
            </div>
            <div
              className="grid justify-start gap-x-3 gap-y-2.5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, 56px)' }}
            >
              {beltSlots.map((slot, index) => {
                const item = equipment.inSlot(slot.id)
                const meta = item ? itemMeta(item, catalog) : null
                return (
                  <ItemSlot
                    key={slot.id}
                    size="lg"
                    from={slotFrom(slot.id)}
                    label={`B${index + 1}`}
                    icon={<FlaskConical className="h-4 w-4 text-faint/45" />}
                    item={item && meta ? { uid: item.uid, label: meta.label, count: item.count, image: meta.image } : null}
                    selected={selectedSlot === slot.id}
                    tip={item ? itemTip(item, undefined, catalog) : undefined}
                    onDropItem={toSlot(slot.id)}
                    onClick={() => setSelectedSlot((cur) => (cur === slot.id ? null : slot.id))}
                    onDoubleClick={() => item && act((ent) => ent.comp(Equipment)?.unequip(slot.id) ?? 'no equipment')}
                    onMenu={openSlotMenu(slot.id, `Belt ${index + 1}`, item)}
                  />
                )
              })}
            </div>
          </div>
        )}

        {/* INLINE SLOT QUICK-EQUIP DRAWER WHEN A SOCKET IS CLICKED */}
        {selectedSlot && (
          <div className="flex flex-col gap-2 border-t border-line/25 pt-3">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[14px] font-semibold text-accent">
                {equipment.label(selectedSlot)}
              </span>
              {activeItem && (
                <button
                  type="button"
                  onClick={() => act((ent) => ent.comp(Equipment)?.unequip(selectedSlot) ?? 'no equipment')}
                  className="text-[11px] font-medium text-dim hover:text-alert transition-colors cursor-pointer"
                >
                  Unequip {itemMeta(activeItem, catalog).label}
                </button>
              )}
            </div>

            {activeCandidates.length > 0 ? (
              <div className="flex flex-col gap-1">
                {activeCandidates.map((cand) => {
                  const m = itemMeta(cand, catalog)
                  return (
                    <button
                      key={cand.uid}
                      type="button"
                      onClick={() =>
                        act((ent) => {
                          const found = findItem(ent, cand.uid)
                          return found ? (ent.comp(Equipment)?.equip(found, selectedSlot) ?? 'no equipment') : 'it is gone'
                        })
                      }
                      className="flex items-center gap-2.5 py-1 px-1.5 text-left text-[12px] text-ink/90 hover:bg-accent/[0.08] hover:text-accent transition-colors cursor-pointer"
                    >
                      <GameArtTile image={m.image} label={m.label} category="item" size="xs" />
                      <span className="min-w-0 flex-1 truncate">{m.label}</span>
                      <span className="text-[10.5px] font-semibold text-accent">Equip</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <span className="font-body text-[11.5px] italic text-faint">
                Nothing in your satchel fits this slot. Drag items directly from Inventory [I].
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

registerGameScreen({
  id: 'equipment',
  label: 'Equipment',
  icon: <Shirt />,
  key: 'e',
  order: 15,
  defaultSize: { w: 420, h: 520 },
  when: (entity) => Boolean(entity.comp(Equipment)),
  Screen: EquipmentScreen
})
