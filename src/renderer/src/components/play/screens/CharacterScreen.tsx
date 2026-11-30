import { useState, type MouseEvent } from 'react'
import {
  Coins,
  FlaskConical,
  Footprints,
  Hand,
  Heart,
  HeartPulse,
  Package,
  Play,
  Search,
  Shield,
  Shirt,
  Sparkles,
  Weight,
  Zap
} from 'lucide-react'
import { Buffs, Classes, Equipment, Inventory, Item, Progression, Stats, resourcesOf } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { checkBonus } from '@shared/game/rules'
import { openMenu, type MenuItem } from '../../ui'
import { hideTip, showTip } from '../../ui/TooltipHost'
import { KindIcon } from '../../../lib/library'
import { GameArtTile, ItemSlot, type ItemDrag } from '../../../game/ui'
import { SheetPortrait } from '../../data/SheetPortrait'
import { cn } from '../../../lib/cn'
import { gameTime } from '../../game/character/panels/time'
import { buffMeta, itemMeta } from './gameMeta'
import { buffTip, itemTip } from './itemTip'
import { registerGameScreen, type ScreenProps } from './registry'
import { toast } from '../../../store/toasts'

const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`
const round = (n: number) => Math.round(n * 100) / 100
const slotFrom = (slot: string) => `slot:${slot}`
const slotOfDrag = (from: string) => (from.startsWith('slot:') ? from.slice(5) : null)

function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1
}

function findItem(entity: GameEntity, uid: string): Item | null {
  const bag = entity.comp(Inventory)?.items ?? []
  const worn = entity.comp(Equipment)?.comps ?? []
  return [...bag, ...worn].find((c): c is Item => c instanceof Item && c.uid === uid) ?? null
}

function CharacterScreen({ entity, catalog, visitor, act }: ScreenProps) {
  const stats = entity.comp(Stats)
  const equipment = entity.comp(Equipment)
  const bag = entity.comp(Inventory)
  const buffs = entity.comp(Buffs)?.held ?? []
  const classes = entity.comp(Classes)?.held ?? []
  const progression = entity.comp(Progression)
  const checks = catalog.checks()
  const resources = resourcesOf(entity)

  const [filterSkill, setFilterSkill] = useState('')
  const [activeEquipSlot, setActiveEquipSlot] = useState<string | null>(null)

  const allStats = catalog.stats()
  const attributes = allStats.filter((d) => d.domain.toLowerCase() === 'attribute')
  const resistStats = allStats.filter((d) => d.domain.toLowerCase() === 'resist')

  const getStatVal = (idLike: string) => {
    if (!stats) return 0
    const found = allStats.find(
      (s) => s.id.toLowerCase() === idLike.toLowerCase() || s.label.toLowerCase() === idLike.toLowerCase()
    )
    return found ? stats.value(found.id) : 0
  }

  const armour = Math.round(getStatVal('armour') || getStatVal('armor') || 10)
  const speed = Math.round(getStatVal('speed') || 30)
  const carryWeight = Math.round(getStatVal('carry') || getStatVal('carry weight') || 90)
  const carried = bag ? Math.round(bag.items.reduce((s, i) => s + Number(i.params.weight || 0) * i.count, 0) * 10) / 10 : 0
  const gold = bag?.gold ?? 0
  const beltSlotsCount = Math.round(getStatVal('belt') || getStatVal('belt slots') || 0)
  const recoveryPct = Math.round(Math.max(0.05, Math.min(1, getStatVal('recovery_rate') || 0.5)) * 100)

  const dexVal = stats?.value('dex') ?? stats?.value('dexterity') ?? 10
  const dexMod = Math.floor((dexVal - 10) / 2)

  const skillsList = checks.filter((c) => (c.group || '').toLowerCase() === 'skill')
  const filteredSkills = skillsList.filter((s) =>
    s.label.toLowerCase().includes(filterSkill.toLowerCase())
  )
  const activeResists = resistStats.filter((r) => (stats?.value(r.id) ?? 0) !== 0)

  const allEquipSlots = equipment?.slotList() ?? []
  const gearSlots = allEquipSlots.filter((s) => s.kind !== 'belt')
  const beltSlots = allEquipSlots.filter((s) => s.kind === 'belt')
  const leftGear = gearSlots.slice(0, 3)
  const rightGear = gearSlots.slice(3, 6)
  const extraGear = gearSlots.slice(6)

  const handleRollCheck = (label: string, bonus: number) => {
    const d = rollD20()
    const total = d + bonus
    const crit = d === 20 ? ' · CRITICAL' : d === 1 ? ' · FUMBLE' : ''
    toast.info(`${label} Check`, `1d20 [${d}] ${signed(bonus)} = ${total}${crit}`)
  }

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
    const fitting = (bag?.items ?? []).filter((item) => equipment?.fitting(item).includes(slotId))
    const items: MenuItem[] = []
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
        label: worn ? 'Swap with…' : 'Equip from Backpack…',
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

  const renderEquipSlot = (slotDef: { id: string; label: string; icon: string }) => {
    const item = equipment?.inSlot(slotDef.id) ?? null
    const meta = item ? itemMeta(item, catalog) : null
    return (
      <div key={slotDef.id} className="flex flex-col items-center gap-0.5">
        <ItemSlot
          size="md"
          from={slotFrom(slotDef.id)}
          label={slotDef.label}
          icon={slotDef.icon ? <KindIcon name={slotDef.icon} /> : undefined}
          item={item && meta ? { uid: item.uid, label: meta.label, count: item.count, image: meta.image } : null}
          selected={activeEquipSlot === slotDef.id}
          tip={item ? itemTip(item, undefined, catalog) : { title: slotDef.label, body: <span className="text-[11px] text-dim">Click or right-click to equip gear</span> }}
          onDropItem={toSlot(slotDef.id)}
          onClick={() => setActiveEquipSlot((cur) => (cur === slotDef.id ? null : slotDef.id))}
          onDoubleClick={() => item && act((ent) => ent.comp(Equipment)?.unequip(slotDef.id) ?? 'no equipment')}
          onMenu={openSlotMenu(slotDef.id, slotDef.label, item)}
        />
        <span className="max-w-[54px] truncate font-label text-[8px] caps text-faint">
          {meta ? meta.label : slotDef.label}
        </span>
      </div>
    )
  }

  const xpNeeded = progression ? progression.xpNeeded() : 0
  const xpPct = progression && xpNeeded > 0 ? Math.min(100, Math.round((progression.xp / xpNeeded) * 100)) : 0
  const activeSlotItem = activeEquipSlot ? equipment?.inSlot(activeEquipSlot) ?? null : null
  const activeSlotCandidates = activeEquipSlot
    ? (bag?.items ?? []).filter((i) => equipment?.fitting(i).includes(activeEquipSlot))
    : []

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 text-ink lg:grid-cols-[276px_1fr_248px]">
      {/* 1. LEFT COLUMN: PORTRAIT PAPERDOLL + EQUIPMENT + UTILITY BELT (LIVE NEXT TO STATS!) */}
      <section className="flex h-full min-h-0 flex-col justify-between border border-line/50 tone-panel-70 p-2.5">
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">EQUIPMENT</span>
            <span className="flex items-center gap-1 font-data text-[11px] font-bold text-ink">
              <Shield className="h-3.5 w-3.5 text-tint-cyan" />
              <span>{armour} AC</span>
            </span>
          </div>

          {equipment && (
            <div className="flex items-center justify-between gap-1.5 py-0.5">
              <div className="flex flex-col gap-1.5">{leftGear.map(renderEquipSlot)}</div>

              <div className="relative flex h-[172px] w-[112px] shrink-0 flex-col overflow-hidden border border-line/60 tone-well-85">
                <SheetPortrait image={visitor.image ?? null} className="h-full w-full object-cover" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-panel/90 via-panel/45 to-transparent px-1.5 py-1 text-center">
                  <span className="block truncate text-[10px] font-semibold text-ink">{visitor.name}</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">{rightGear.map(renderEquipSlot)}</div>
            </div>
          )}

          {extraGear.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 border-t border-line/35 pt-2">
              {extraGear.map(renderEquipSlot)}
            </div>
          )}

          {/* Quick-Equip / Unequip Tray when clicking a slot */}
          {activeEquipSlot && equipment && (
            <div className="flex flex-col gap-1.5 border border-accent/45 tone-well-75 p-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-[9px] font-bold caps-5 text-accent">
                  {equipment.label(activeEquipSlot)}
                </span>
                {activeSlotItem && (
                  <button
                    type="button"
                    onClick={() => act((ent) => ent.comp(Equipment)?.unequip(activeEquipSlot) ?? 'no equipment')}
                    className="border border-line/50 tone-panel-70 px-1.5 py-0.5 text-[9.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
                  >
                    Unequip
                  </button>
                )}
              </div>
              {activeSlotCandidates.length > 0 ? (
                <div className="flex max-h-[112px] flex-col gap-1 overflow-y-auto">
                  {activeSlotCandidates.map((cand) => {
                    const m = itemMeta(cand, catalog)
                    return (
                      <button
                        key={cand.uid}
                        type="button"
                        onClick={() =>
                          act((ent) => {
                            const found = findItem(ent, cand.uid)
                            return found ? (ent.comp(Equipment)?.equip(found, activeEquipSlot) ?? 'no equipment') : 'it is gone'
                          })
                        }
                        className="flex items-center gap-1.5 border border-line/40 tone-panel-60 px-1.5 py-1 text-left text-[10.5px] hover:border-accent hover:text-accent cursor-pointer"
                      >
                        <GameArtTile image={m.image} label={m.label} category="item" size="xs" />
                        <span className="min-w-0 flex-1 truncate font-medium text-ink">{m.label}</span>
                        <span className="text-[9px] text-accent">Equip</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span className="text-[10.5px] text-faint">No other fitting gear in backpack.</span>
              )}
            </div>
          )}

          {/* Utility Belt */}
          <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent">
                <Package className="h-3 w-3" />
                <span>UTILITY BELT</span>
              </span>
              <span className="font-data text-[10px] text-dim">
                {beltSlots.filter((s) => equipment?.inSlot(s.id)).length}/{beltSlots.length}
              </span>
            </div>

            {beltSlots.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {beltSlots.map((slot, index) => {
                  const item = equipment?.inSlot(slot.id) ?? null
                  const meta = item ? itemMeta(item, catalog) : null
                  return (
                    <ItemSlot
                      key={slot.id}
                      size="md"
                      from={slotFrom(slot.id)}
                      label={`B${index + 1}`}
                      icon={<FlaskConical className="h-3.5 w-3.5 text-faint/45" />}
                      item={item && meta ? { uid: item.uid, label: meta.label, count: item.count, image: meta.image } : null}
                      selected={activeEquipSlot === slot.id}
                      tip={item ? itemTip(item, undefined, catalog) : undefined}
                      onDropItem={toSlot(slot.id)}
                      onClick={() => setActiveEquipSlot((cur) => (cur === slot.id ? null : slot.id))}
                      onDoubleClick={() => item && act((ent) => ent.comp(Equipment)?.unequip(slot.id) ?? 'no equipment')}
                      onMenu={openSlotMenu(slot.id, `Belt ${index + 1}`, item)}
                    />
                  )
                })}
              </div>
            ) : (
              <span className="text-[10.5px] text-faint">No belt slots available.</span>
            )}
          </div>
        </div>

        {/* Compact Footer: Carry & Gold */}
        <div className="mt-2 flex items-center justify-between border-t border-line/40 pt-2 font-data text-[10.5px]">
          <span className={cn('flex items-center gap-1', carried > carryWeight ? 'text-alert font-bold' : 'text-dim')}>
            <Weight className="h-3 w-3 text-tint-cyan" />
            <span>{carried}/{carryWeight} lb</span>
          </span>
          <span className="flex items-center gap-1 font-bold text-accent">
            <Coins className="h-3 w-3" />
            <span>{gold} GP</span>
          </span>
        </div>
      </section>

      {/* 2. CENTER COLUMN: COMPACT RESOURCES, TIGHT 6-COL VITALS & ATTRIBUTES, CLASSES, BUFFS */}
      <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
        {/* Resource Pools + XP */}
        <div className="flex flex-col gap-2 border border-line/50 tone-panel-70 p-2.5">
          <div className="flex items-center justify-between border-b border-line/35 pb-1">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">RESOURCES</span>
            {progression && (
              <span className="font-data text-[10.5px] text-dim">
                Lv {progression.level} · {progression.xp}/{xpNeeded} XP ({xpPct}%)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {resources.map((r) => {
              const pct = Math.max(0, Math.min(100, Math.round((r.current / Math.max(1, r.max)) * 100)))
              const isHp = r.stat.toLowerCase().includes('health') || r.stat.toLowerCase().includes('hp')
              const isMana = r.stat.toLowerCase().includes('mana')
              const barColor = isHp ? 'bg-alert' : isMana ? 'bg-tint-purple' : 'bg-ok'
              return (
                <div key={r.stat} className="flex flex-col gap-1 border border-line/35 tone-well-60 px-2 py-1.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-label text-[9.5px] font-bold caps-5 text-dim">{r.label}</span>
                    <span className="font-data font-bold text-ink">
                      {Math.round(r.current)}/{Math.round(r.max)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden border border-line/35 tone-well-85">
                    <div className={cn('h-full transition-all duration-300', barColor)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Tight 6-Cell Combat Vitals Strip (sized for 3–6 char values — zero bloat!) */}
          <div className="grid grid-cols-3 gap-1.5 border-t border-line/35 pt-2 sm:grid-cols-6">
            {[
              { label: 'AC', value: String(armour), icon: <Shield className="h-3 w-3 text-tint-cyan" /> },
              { label: 'INIT', value: signed(dexMod), icon: <Zap className="h-3 w-3 text-accent" /> },
              { label: 'SPD', value: `${speed}ft`, icon: <Footprints className="h-3 w-3 text-tint-cyan" /> },
              { label: 'CARRY', value: `${carryWeight}lb`, icon: <Weight className="h-3 w-3 text-dim" /> },
              { label: 'BELT', value: String(beltSlotsCount), icon: <Sparkles className="h-3 w-3 text-accent" /> },
              { label: 'RECOV', value: `${recoveryPct}%`, icon: <HeartPulse className="h-3 w-3 text-ok" /> }
            ].map((v) => (
              <div key={v.label} className="flex flex-col items-center justify-center gap-0.5 border border-line/40 tone-well-65 px-1.5 py-1.5">
                <span className="flex items-center gap-1 font-label text-[8.5px] font-bold caps-5 text-faint">
                  {v.icon}
                  <span>{v.label}</span>
                </span>
                <span className="font-data text-[13px] font-bold leading-none text-ink">{v.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Tight 6-Column Attributes Strip (compact numeric boxes — click to roll) */}
        <div className="border border-line/50 tone-panel-70 p-2.5">
          <div className="mb-2 flex items-center justify-between border-b border-line/35 pb-1">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">ATTRIBUTES</span>
            <span className="text-[10px] text-faint">Click to roll 1d20 + mod</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {attributes.map((def) => {
              const base = stats?.baseValue(def.id) ?? 10
              const now = stats?.value(def.id) ?? 10
              const mod = Math.floor((now - 10) / 2)
              const bonus = signed(mod)
              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => handleRollCheck(def.label, mod)}
                  onMouseEnter={(e) =>
                    showTip(
                      e.currentTarget,
                      `${def.label} (${round(now)})`,
                      <span className="flex min-w-48 max-w-xs flex-col gap-1.5">
                        {def.description && <span className="text-[11.5px] leading-relaxed text-dim">{def.description}</span>}
                        <span className="font-data text-[10.5px] text-faint">
                          Base {round(base)} · Mod {bonus} · Click to roll 1d20 {bonus}
                        </span>
                      </span>,
                      'top'
                    )
                  }
                  onMouseLeave={() => hideTip('component')}
                  className="group flex flex-col items-center gap-1 border border-line/45 tone-well-60 px-1.5 py-2 text-center transition-colors hover:border-accent cursor-pointer"
                >
                  <span className="font-label text-[9px] font-bold caps-8 text-faint group-hover:text-accent">
                    {def.label.slice(0, 3)}
                  </span>
                  <span
                    className={cn(
                      'font-data text-[17px] font-bold leading-none',
                      now > base ? 'text-ok' : now < base ? 'text-alert' : 'text-ink'
                    )}
                  >
                    {round(now)}
                  </span>
                  <span className="border border-accent/40 bg-accent/10 px-1.5 py-px font-data text-[10.5px] font-bold text-accent">
                    {bonus}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Classes & Specializations */}
        {classes.length > 0 && (
          <div className="border border-line/50 tone-panel-70 p-2.5">
            <span className="mb-2 block font-label text-[10px] font-bold caps-8 text-accent">CLASSES & SPECIALIZATIONS</span>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {classes.map((cls) => {
                const def = cls.def()
                const milestones = def?.rewards ?? []
                return (
                  <div
                    key={cls.uid}
                    onMouseEnter={(e) =>
                      showTip(
                        e.currentTarget,
                        cls.title,
                        <span className="flex min-w-56 max-w-xs flex-col gap-2">
                          <span className="font-data text-[11px] text-accent">
                            Level {cls.level} · {cls.xp}/{cls.xpNeeded()} XP
                            {def?.parentClass ? ` · Specialization of ${def.parentClass}` : ''}
                          </span>
                          {def?.description && (
                            <span className="border-l-2 border-accent/50 pl-2 text-[11.5px] leading-relaxed text-dim">
                              {def.description}
                            </span>
                          )}
                          {milestones.length > 0 && (
                            <span className="flex flex-col gap-1 border-t border-line/35 pt-1.5 text-[10.5px]">
                              {milestones.slice(0, 4).map((r) => (
                                <span key={r.level} className={cn(cls.level >= r.level ? 'text-ink' : 'text-faint')}>
                                  <strong className="font-data">Lv {r.level}:</strong> {r.summary || 'Class milestone'}
                                </span>
                              ))}
                            </span>
                          )}
                        </span>,
                        'top'
                      )
                    }
                    onMouseLeave={() => hideTip('component')}
                    className="flex items-start gap-2 border border-line/45 tone-well-60 px-2 py-1.5"
                  >
                    <GameArtTile image={def?.image || ''} label={cls.title} category="class" size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] font-semibold text-ink">{cls.title}</span>
                        <span className="shrink-0 font-data text-[10px] text-accent">
                          Lv {cls.level}
                        </span>
                      </div>
                      {def?.description && (
                        <p className="m-0 line-clamp-2 text-[10.5px] leading-snug text-dim">{def.description}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Active Buffs & Conditions */}
        <div className="border border-line/50 tone-panel-70 p-2.5">
          <span className="mb-1.5 block font-label text-[10px] font-bold caps-8 text-accent">
            ACTIVE BUFFS & CONDITIONS ({buffs.length})
          </span>
          {buffs.length === 0 ? (
            <span className="text-[11px] text-faint">No active buffs or status conditions.</span>
          ) : (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {buffs.map((b) => {
                const meta = buffMeta(b, catalog)
                const tip = buffTip(b, catalog)
                return (
                  <div
                    key={b.uid}
                    onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                    onMouseLeave={() => hideTip('component')}
                    className="flex items-start gap-2 border border-line/45 tone-well-60 px-2 py-1.5"
                  >
                    <GameArtTile image={meta.image} label={meta.label} category="buff" size="xs" count={b.stacks} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11.5px] font-semibold text-ink">{meta.label}</span>
                        <span className="shrink-0 font-data text-[9.5px] text-dim">
                          {b.remaining === Infinity ? 'Active' : gameTime(b.remaining)}
                        </span>
                      </div>
                      {meta.description && (
                        <p className="m-0 line-clamp-2 text-[10px] leading-snug text-dim">{meta.description}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Active Resistances */}
        {activeResists.length > 0 && (
          <div className="border border-line/50 tone-panel-70 p-2.5">
            <span className="mb-1.5 block font-label text-[10px] font-bold caps-8 text-accent">
              RESISTANCES & VULNERABILITIES
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeResists.map((r) => {
                const val = stats?.value(r.id) ?? 0
                const resist = val > 0
                return (
                  <span
                    key={r.id}
                    className={cn(
                      'border px-2 py-0.5 font-data text-[10.5px] font-bold',
                      resist ? 'border-ok/50 bg-ok/10 text-ok' : 'border-alert/50 bg-alert/10 text-alert'
                    )}
                  >
                    {r.label.replace(/resist$/i, '').trim()} {signed(Math.round(val * 100))}%
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3. RIGHT COLUMN: SKILLS & PROFICIENCIES */}
      <section className="flex h-full min-h-0 flex-col border border-line/50 tone-panel-70 p-2.5">
        <div className="flex shrink-0 items-center justify-between border-b border-line/40 pb-1.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">SKILLS</span>
          <span className="font-data text-[10px] text-faint">{filteredSkills.length}</span>
        </div>

        <div className="relative my-2 shrink-0">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
          <input
            type="text"
            placeholder="Filter skills…"
            value={filterSkill}
            onChange={(e) => setFilterSkill(e.target.value)}
            className="h-6 w-full border border-line/45 tone-well-80 pl-7 pr-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          {filteredSkills.map((c) => {
            const bonus = checkBonus(entity, c)
            const bonusText = signed(bonus)
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleRollCheck(c.label, bonus)}
                onMouseEnter={(e) =>
                  showTip(
                    e.currentTarget,
                    `${c.label} (${bonusText})`,
                    <span className="flex min-w-48 max-w-xs flex-col gap-1">
                      {c.description && <span className="text-[11.5px] leading-relaxed text-dim">{c.description}</span>}
                      <span className="font-data text-[10.5px] text-faint">Click to roll {c.dice} {bonusText}</span>
                    </span>,
                    'top'
                  )
                }
                onMouseLeave={() => hideTip('component')}
                className="flex w-full items-center justify-between border border-line/30 tone-well-50 px-2 py-1 text-left transition-colors hover:border-accent cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={cn('h-1.5 w-1.5 shrink-0', bonus > 0 ? 'bg-accent' : 'bg-line')} />
                  <span className="truncate text-[11.5px] text-ink/90">{c.label}</span>
                </div>
                <span className={cn('font-data text-[11px] font-bold', bonus > 0 ? 'text-accent' : 'text-dim')}>
                  {bonusText}
                </span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

registerGameScreen({
  id: 'character',
  label: 'Character',
  icon: <Heart />,
  key: 'c',
  order: 10,
  Screen: CharacterScreen
})
