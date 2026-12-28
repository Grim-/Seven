import { memo, useCallback, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Clock,
  Crosshair,
  LayoutGrid,
  List,
  Play,
  Search,
  Sparkle,
  Sparkles
} from 'lucide-react'
import { Progression, Traits, usableAbilities, type Ability, type Trait } from '@shared/game/components'
import { EmptyState, VirtualGrid, VirtualList, openMenu } from '../../../ui'
import { hideTip, showTip } from '../../../ui/TooltipHost'
import { GameArtTile } from '../../../../game/ui'
import { cn } from '../../../../lib/cn'
import { gameTime } from '../../../game/character/panels/time'
import { abilityTip, itemName } from '../itemTip'
import { abilityMeta, traitMeta } from '../gameMeta'
import { registerGameScreen, type ScreenProps } from '../registry'
import {
  ACTION_DRAG_MIME,
  setActionSlot,
  setCompactDragGhost,
  type ActionDragPayload
} from '../../hud/actionSlots'
import { toast } from '../../../../store/toasts'
import { abilityBlockReason, runAbilityUse } from '../../state/combatGate'
import { useGameState } from '../../state/gameStateStore'

interface AbilityView {
  meta: ReturnType<typeof abilityMeta>
  damageValue?: string
  tip: ReturnType<typeof abilityTip>
  firstCost?: number
  reach: number
  costEntries: [string, number][]
}

const AbilityTile = memo(function AbilityTile({
  ability,
  view,
  selected,
  blocked,
  onDragStart,
  onSelect,
  onCast,
  onMenu
}: {
  ability: Ability
  view: AbilityView
  selected: boolean
  blocked: boolean
  onDragStart: (e: React.DragEvent, a: Ability) => void
  onSelect: (uid: string) => void
  onCast: (a: Ability) => void
  onMenu: (e: React.MouseEvent, a: Ability) => void
}) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, ability)}
      onClick={() => onSelect(ability.uid)}
      onDoubleClick={() => !blocked && onCast(ability)}
      onContextMenu={(e) => onMenu(e, ability)}
      onMouseEnter={(e) => showTip(e.currentTarget, view.tip.title, view.tip.body, 'top')}
      onMouseLeave={() => hideTip('component')}
      className={cn(
        'relative h-[54px] w-[54px] shrink-0 cursor-pointer transition-transform hover:scale-105',
        blocked && 'opacity-45 grayscale-[35%]'
      )}
    >
      <GameArtTile
        image={view.meta.image}
        label={view.meta.label}
        category="ability"
        damageType={view.damageValue}
        badge={view.firstCost ? `${view.firstCost}` : null}
        size="lg"
        selected={selected}
        className="h-full w-full"
      />
    </div>
  )
})

const AbilityListRow = memo(function AbilityListRow({
  ability,
  view,
  selected,
  blocked,
  onDragStart,
  onSelect,
  onCast,
  onMenu
}: {
  ability: Ability
  view: AbilityView
  selected: boolean
  blocked: boolean
  onDragStart: (e: React.DragEvent, a: Ability) => void
  onSelect: (uid: string) => void
  onCast: (a: Ability) => void
  onMenu: (e: React.MouseEvent, a: Ability) => void
}) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, ability)}
      onClick={() => onSelect(ability.uid)}
      onDoubleClick={() => !blocked && onCast(ability)}
      onContextMenu={(e) => onMenu(e, ability)}
      className={cn(
        'flex items-center gap-2.5 border-b border-line/15 px-1.5 py-1 text-[11.5px] transition-colors cursor-pointer',
        selected ? 'bg-accent/12 text-accent' : 'hover:bg-panel/40 text-ink',
        blocked && 'opacity-50'
      )}
    >
      <GameArtTile
        image={view.meta.image}
        label={view.meta.label}
        category="ability"
        damageType={view.damageValue}
        size="xs"
        selected={selected}
      />
      <span className="min-w-0 flex-1 truncate font-medium">{view.meta.label}</span>
      {view.damageValue && (
        <span className="shrink-0 font-data text-[10px] text-tint-amber-ink">{view.damageValue}</span>
      )}
      <span className="w-10 shrink-0 text-right font-data text-[10px] text-faint">
        {view.reach === 0 ? 'Self' : `${view.reach}ft`}
      </span>
      <span className="w-14 shrink-0 text-right font-data text-[10px] text-tint-purple">
        {view.costEntries.length ? `${view.costEntries[0][1]} ${view.costEntries[0][0].slice(0, 3)}` : 'Free'}
      </span>
    </div>
  )
})

const TraitTile = memo(function TraitTile({
  trait,
  meta,
  active,
  selected,
  onSelect
}: {
  trait: Trait
  meta: ReturnType<typeof traitMeta>
  active: boolean
  selected: boolean
  onSelect: (uid: string) => void
}) {
  return (
    <div
      onClick={() => onSelect(trait.uid)}
      onMouseEnter={(e) =>
        showTip(
          e.currentTarget,
          meta.label,
          <span className="text-[11px] text-dim">{meta.description || 'Passive trait'}</span>,
          'top'
        )
      }
      onMouseLeave={() => hideTip('component')}
      className={cn(
        'h-[54px] w-[54px] shrink-0 cursor-pointer transition-transform hover:scale-105',
        !active && 'opacity-45 grayscale'
      )}
    >
      <GameArtTile
        image={meta.image}
        label={meta.label}
        category="trait"
        size="lg"
        selected={selected}
        className="h-full w-full"
      />
    </div>
  )
})

function targetBadge(a: Ability): string {
  const spec = a.targeting()
  if (spec.mode === 'self') return 'Self'
  if (spec.mode === 'cleave') return `Cleave ×${spec.count}`
  if (spec.mode === 'multi') return spec.allowRepeat ? `Multi ×${spec.count}` : `${spec.count} Targets`
  if (spec.mode === 'group') return spec.side === 'ally' ? 'Allies' : 'Group'
  return 'Single'
}

function elementOfAbility(a: Ability): string {
  const rows = a.comps.flatMap((c) => c.tooltipRows())
  const dmg = rows.find((r) => r.label.toLowerCase() === 'damage')?.value
  if (dmg) {
    const word = dmg.trim().split(/\s+/).pop()
    if (word && /^[A-Za-z]+$/.test(word)) return word[0].toUpperCase() + word.slice(1).toLowerCase()
  }
  if (rows.some((r) => r.label.toLowerCase().includes('heal'))) return 'Healing'
  if (rows.some((r) => r.label.toLowerCase().includes('applies'))) return 'Status'
  return 'Utility'
}

type FacetFilter =
  | { kind: 'all' }
  | { kind: 'known' }
  | { kind: 'gear' }
  | { kind: 'traits' }
  | { kind: 'class'; id: string }
  | { kind: 'element'; name: string }
  | { kind: 'action'; cost: string }

/**
 * Scalable Grimoire & Ability Codex built for 100+ spells, arts, and traits:
 * - Dynamic left facet rail (by Calling, Element/Type, Action Cost, Gear, Traits)
 * - Ultra-dense fixed-square icon grid (default — shows 50+ spells at a glance) or compact 1-line index
 * - Drag any spell tile directly onto the Action Bar, double-click to cast
 */
function SpellBookScreen(props: ScreenProps) {
  const { entity, act, visitor, catalog } = props
  const all = usableAbilities(entity)
  const traits = entity.comp(Traits)?.held ?? []
  const heldClasses = entity.comp(Progression)?.held ?? []

  const classTitleOf = (classId: string) =>
    heldClasses.find((c) => c.id === classId)?.title || String(catalog.template('game_class', classId)?.label || classId)

  const [selectedUid, setSelectedUid] = useState<string | null>(all[0]?.uid ?? traits[0]?.uid ?? null)
  const [search, setSearch] = useState('')
  const [facet, setFacet] = useState<FacetFilter>({ kind: 'all' })
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  const world = useGameState((s) => s.world)
  const battle = useGameState((s) => s.battle)

  // Dynamically compute facet buckets from whatever spells & classes this character actually has
  const { classFacets, elementFacets, actionFacets } = useMemo(() => {
    const clsMap = new Map<string, number>()
    const elMap = new Map<string, number>()
    const actMap = new Map<string, number>()
    for (const a of all) {
      const sc = String(a.params.sourceClass || '').trim()
      if (sc) clsMap.set(sc, (clsMap.get(sc) ?? 0) + 1)
      const el = elementOfAbility(a)
      elMap.set(el, (elMap.get(el) ?? 0) + 1)
      const c = String(a.params.action || 'action').toLowerCase()
      actMap.set(c, (actMap.get(c) ?? 0) + 1)
    }
    return {
      classFacets: [...clsMap.entries()].sort((a, b) => b[1] - a[1]),
      elementFacets: [...elMap.entries()].sort((a, b) => b[1] - a[1]),
      actionFacets: [...actMap.entries()]
    }
  }, [all])

  const filteredAbilities = useMemo(() => {
    if (facet.kind === 'traits') return []
    const q = search.trim().toLowerCase()
    return all.filter((a) => {
      const m = abilityMeta(a, catalog)
      const el = elementOfAbility(a)
      const sc = String(a.params.sourceClass || '').trim()
      const actCost = String(a.params.action || 'action').toLowerCase()
      if (q) {
        const hay = `${m.label} ${m.description} ${el} ${sc}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (facet.kind === 'known') return !a.item
      if (facet.kind === 'gear') return Boolean(a.item)
      if (facet.kind === 'class') return sc === facet.id
      if (facet.kind === 'element') return el === facet.name
      if (facet.kind === 'action') return actCost === facet.cost
      return true
    })
  }, [all, catalog, search, facet])

  const filteredTraits = useMemo(() => {
    if (facet.kind !== 'all' && facet.kind !== 'traits' && facet.kind !== 'class') return []
    const q = search.trim().toLowerCase()
    return traits.filter((t) => {
      if (facet.kind === 'class' && t.sourceClass !== facet.id) return false
      if (!q) return true
      const m = traitMeta(t, catalog)
      const hay = `${m.label} ${m.description} ${t.sourceClass} ${t.reactsTo()}`.toLowerCase()
      return hay.includes(q)
    })
  }, [traits, catalog, search, facet])

  // Group filtered abilities cleanly by Calling / Gear / General so 100+ abilities stay organized!
  const groupedAbilities = useMemo(() => {
    const groups = new Map<string, Ability[]>()
    for (const a of filteredAbilities) {
      const groupName = a.item
        ? `From ${itemName(a.item, catalog)}`
        : a.params.sourceClass
          ? classTitleOf(String(a.params.sourceClass))
          : 'General'
      const list = groups.get(groupName) ?? []
      list.push(a)
      groups.set(groupName, list)
    }
    return [...groups.entries()]
  }, [filteredAbilities, catalog])

  const selectedTrait: Trait | null = traits.find((t) => t.uid === selectedUid) ?? null
  const selectedAbility = selectedTrait ? null : (all.find((a) => a.uid === selectedUid) ?? filteredAbilities[0] ?? all[0] ?? null)

  if (!all.length && !traits.length) {
    return (
      <EmptyState title="Empty Grimoire">
        This character knows no abilities, spells, or traits yet.
      </EmptyState>
    )
  }

  const selReach = selectedAbility?.reach() ?? 0
  const selSelf = selReach === 0
  const selBlocked = selectedAbility
    ? abilityBlockReason({ battle, sheet: visitor.sheet, entity, ability: selectedAbility, catalog })
    : null
  const selAbilityMeta = selectedAbility ? abilityMeta(selectedAbility, catalog) : null
  const selLabel = selAbilityMeta?.label ?? ''
  const selImage = selAbilityMeta?.image ?? ''
  const selDesc = selAbilityMeta?.description ?? ''
  const selAction = selectedAbility ? String(selectedAbility.params.action || 'action') : 'action'
  const selRows = selectedAbility ? selectedAbility.comps.flatMap((c) => c.tooltipRows()) : []
  const selDamage = selRows.find((r) => r.label.toLowerCase() === 'damage')?.value
  const selCosts = selectedAbility ? Object.entries(selectedAbility.cost) : []
  const selTraitMeta = selectedTrait ? traitMeta(selectedTrait, catalog) : null

  const handleCast = (a: Ability) => {
    runAbilityUse({
      sheet: visitor.sheet,
      entity,
      ability: a,
      world,
      battle,
      onAim: props.onAim,
      onAimStart: () => {
        props.onClose?.()
        toast.info(String(a.params.label || a.id), 'Aiming: click a target or location on the map')
      },
      act: (fn) =>
        act((e) => {
          const res = fn(e)
          if (res === true) {
            const label = String(a.params.label || a.id)
            toast.info(label, `Used ${label}`)
          }
          return res
        })
    })
  }

  const handleDragStart = (e: React.DragEvent, a: Ability) => {
    hideTip('component')
    const label = String(a.params.label || a.id)
    e.dataTransfer.setData(
      ACTION_DRAG_MIME,
      JSON.stringify({
        kind: 'ability',
        uid: a.uid,
        id: a.id,
        label
      } satisfies ActionDragPayload)
    )
    e.dataTransfer.effectAllowed = 'copyMove'
    setCompactDragGhost(e, label, 'var(--color-accent)')
  }

  const handleOpenSlotMenu = (e: React.MouseEvent, ability: Ability) => {
    e.preventDefault()
    const label = String(ability.params.label || ability.id)
    openMenu(
      e,
      `Pin ${label} to:`,
      Array.from({ length: 9 }, (_, i) => ({
        label: `Action Bar Slot ${i + 1}`,
        onSelect: () => {
          setActionSlot(visitor.sheet, i, {
            kind: 'ability',
            uid: ability.uid,
            id: ability.id,
            label
          })
          toast.info('Action Bar', `Pinned ${label} to Slot ${i + 1}`)
        }
      }))
    )
  }

  const scrollerRef = useRef<HTMLDivElement>(null)

  const abilityViews = useMemo(() => {
    const map = new Map<string, AbilityView>()
    for (const a of all) {
      const meta = abilityMeta(a, catalog)
      const rows = a.comps.flatMap((c) => c.tooltipRows())
      const damageRow = rows.find((r) => r.label.toLowerCase() === 'damage')
      map.set(a.uid, {
        meta,
        damageValue: damageRow?.value,
        tip: abilityTip(a, catalog),
        firstCost: Object.values(a.cost)[0],
        reach: a.reach(),
        costEntries: Object.entries(a.cost)
      })
    }
    return map
  }, [all, catalog])

  const blockMap = useMemo(() => {
    const map = new Map<string, string | null>()
    for (const a of all) {
      map.set(a.uid, abilityBlockReason({ battle, sheet: visitor.sheet, entity, ability: a, catalog }))
    }
    return map
  }, [all, battle, visitor.sheet, entity, catalog])

  const traitViews = useMemo(() => {
    const map = new Map<string, ReturnType<typeof traitMeta>>()
    for (const t of traits) map.set(t.uid, traitMeta(t, catalog))
    return map
  }, [traits, catalog])

  const stableDragStart = useCallback(handleDragStart, [catalog])
  const stableCast = useCallback(handleCast, [battle, visitor.sheet, entity, catalog, act])
  const stableOpenSlotMenu = useCallback(handleOpenSlotMenu, [visitor.sheet])

  const isFacet = (f: FacetFilter) => JSON.stringify(facet) === JSON.stringify(f)

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-5 text-ink lg:grid-cols-[152px_minmax(0,1fr)_286px]">
      {/* 1. LEFT: DYNAMIC FACET RAIL (SCALES TO 100+ SPELLS ACROSS ANY NUMBER OF SCHOOLS/CALLINGS) */}
      <aside className="hidden min-h-0 flex-col gap-4 overflow-y-auto pr-2 lg:flex lg:border-r lg:border-line/25">
        <div className="flex flex-col gap-0.5 text-[11.5px]">
          {(
            [
              { f: { kind: 'all' } as FacetFilter, label: 'All Powers', count: all.length + traits.length },
              { f: { kind: 'known' } as FacetFilter, label: 'Known', count: all.filter((a) => !a.item).length },
              { f: { kind: 'gear' } as FacetFilter, label: 'From Gear', count: all.filter((a) => Boolean(a.item)).length },
              { f: { kind: 'traits' } as FacetFilter, label: 'Passive Traits', count: traits.length }
            ] as const
          )
            .filter((x) => x.count > 0 || x.f.kind === 'all')
            .map((x) => {
              const active = isFacet(x.f)
              return (
                <button
                  key={x.label}
                  type="button"
                  onClick={() => setFacet(x.f)}
                  className={cn(
                    'flex items-center justify-between px-2 py-1 text-left transition-colors cursor-pointer',
                    active ? 'border-l-2 border-accent font-semibold text-accent' : 'text-dim hover:text-ink'
                  )}
                >
                  <span className="truncate">{x.label}</span>
                  <span className="font-data text-[10px] text-faint">{x.count}</span>
                </button>
              )
            })}
        </div>

        {classFacets.length > 0 && (
          <div className="flex flex-col gap-0.5 text-[11px]">
            <span className="px-2 pb-1 text-[9.5px] font-semibold text-faint">By Calling</span>
            {classFacets.map(([clsId, count]) => {
              const f: FacetFilter = { kind: 'class', id: clsId }
              const active = isFacet(f)
              return (
                <button
                  key={clsId}
                  type="button"
                  onClick={() => setFacet(f)}
                  className={cn(
                    'flex items-center justify-between px-2 py-1 text-left transition-colors cursor-pointer',
                    active ? 'border-l-2 border-tint-cyan font-semibold text-tint-cyan' : 'text-dim hover:text-ink'
                  )}
                >
                  <span className="truncate">{classTitleOf(clsId)}</span>
                  <span className="font-data text-[10px] text-faint">{count}</span>
                </button>
              )
            })}
          </div>
        )}

        {elementFacets.length > 1 && (
          <div className="flex flex-col gap-0.5 text-[11px]">
            <span className="px-2 pb-1 text-[9.5px] font-semibold text-faint">By Element / Type</span>
            {elementFacets.map(([el, count]) => {
              const f: FacetFilter = { kind: 'element', name: el }
              const active = isFacet(f)
              return (
                <button
                  key={el}
                  type="button"
                  onClick={() => setFacet(f)}
                  className={cn(
                    'flex items-center justify-between px-2 py-1 text-left transition-colors cursor-pointer',
                    active ? 'border-l-2 border-accent font-semibold text-accent' : 'text-dim hover:text-ink'
                  )}
                >
                  <span className="truncate">{el}</span>
                  <span className="font-data text-[10px] text-faint">{count}</span>
                </button>
              )
            })}
          </div>
        )}

        {actionFacets.length > 1 && (
          <div className="flex flex-col gap-0.5 text-[11px]">
            <span className="px-2 pb-1 text-[9.5px] font-semibold text-faint">By Timing</span>
            {actionFacets.map(([cost, count]) => {
              const f: FacetFilter = { kind: 'action', cost }
              const active = isFacet(f)
              return (
                <button
                  key={cost}
                  type="button"
                  onClick={() => setFacet(f)}
                  className={cn(
                    'flex items-center justify-between px-2 py-1 text-left capitalize transition-colors cursor-pointer',
                    active ? 'border-l-2 border-accent font-semibold text-accent' : 'text-dim hover:text-ink'
                  )}
                >
                  <span className="truncate">{cost}</span>
                  <span className="font-data text-[10px] text-faint">{count}</span>
                </button>
              )
            })}
          </div>
        )}
      </aside>

      {/* 2. CENTER: DENSE FIXED-SQUARE ICON GRID OR COMPACT 1-LINE INDEX */}
      <section className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              type="text"
              placeholder="Search spells, elements, effects, traits…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 w-full border-b border-line/35 bg-transparent pl-5 pr-2 text-[11.5px] text-ink placeholder:text-faint/75 focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="font-data text-[10px] text-faint">
              {filteredAbilities.length + filteredTraits.length}
            </span>
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
              title={viewMode === 'grid' ? 'Compact 1-line index' : 'Dense icon grid'}
              className="flex h-7 w-7 items-center justify-center text-dim hover:text-accent transition-colors cursor-pointer"
            >
              {viewMode === 'grid' ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-4">
          {groupedAbilities.map(([groupName, groupList]) => (
            <div key={groupName} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-[13.5px] font-semibold text-dim">{groupName}</span>
                <span className="font-data text-[9.5px] text-faint">{groupList.length}</span>
              </div>

              {viewMode === 'grid' ? (
                <VirtualGrid
                  count={groupList.length}
                  scroller={scrollerRef}
                  cell={54}
                  gap={8}
                  estimateRow={54}
                  measure={false}
                  keyOf={(i) => groupList[i].uid}
                >
                  {(i) => {
                    const a = groupList[i]
                    const view = abilityViews.get(a.uid)!
                    return (
                      <AbilityTile
                        ability={a}
                        view={view}
                        selected={selectedAbility?.uid === a.uid}
                        blocked={Boolean(blockMap.get(a.uid))}
                        onDragStart={stableDragStart}
                        onSelect={setSelectedUid}
                        onCast={stableCast}
                        onMenu={stableOpenSlotMenu}
                      />
                    )
                  }}
                </VirtualGrid>
              ) : (
                <VirtualList
                  count={groupList.length}
                  scroller={scrollerRef}
                  estimate={34}
                  keyOf={(i) => groupList[i].uid}
                >
                  {(i) => {
                    const a = groupList[i]
                    const view = abilityViews.get(a.uid)!
                    return (
                      <AbilityListRow
                        ability={a}
                        view={view}
                        selected={selectedAbility?.uid === a.uid}
                        blocked={Boolean(blockMap.get(a.uid))}
                        onDragStart={stableDragStart}
                        onSelect={setSelectedUid}
                        onCast={stableCast}
                        onMenu={stableOpenSlotMenu}
                      />
                    )
                  }}
                </VirtualList>
              )}
            </div>
          ))}

          {filteredTraits.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line/25 pt-3">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-[13.5px] font-semibold text-tint-purple">Passive Traits</span>
                <span className="font-data text-[9.5px] text-faint">{filteredTraits.length}</span>
              </div>
              <VirtualGrid
                count={filteredTraits.length}
                scroller={scrollerRef}
                cell={54}
                gap={8}
                estimateRow={54}
                measure={false}
                keyOf={(i) => filteredTraits[i].uid}
              >
                {(i) => {
                  const t = filteredTraits[i]
                  const tMeta = traitViews.get(t.uid)!
                  return (
                    <TraitTile
                      trait={t}
                      meta={tMeta}
                      active={t.isActive()}
                      selected={selectedTrait?.uid === t.uid}
                      onSelect={setSelectedUid}
                    />
                  )
                }}
              </VirtualGrid>
            </div>
          )}

          {filteredAbilities.length === 0 && filteredTraits.length === 0 && (
            <div className="py-12 text-center font-body text-[12.5px] italic text-faint">
              No abilities or traits match this filter.
            </div>
          )}
        </div>
      </section>

      {/* 3. RIGHT: ILLUMINATED SPELL CODEX PAGE */}
      <aside className="flex h-full min-h-0 flex-col overflow-y-auto lg:border-l lg:border-line/25 lg:pl-5 pr-0.5">
        {selectedAbility ? (
          <div className="flex flex-col gap-4">
            <div className="relative flex items-start gap-3 pt-0.5">
              <div className="relative shrink-0">
                <div className="pointer-events-none absolute -inset-3 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-accent)_22%,transparent)_0%,transparent_70%)]" />
                <GameArtTile
                  image={selImage}
                  label={selLabel}
                  category="ability"
                  damageType={selDamage}
                  size="lg"
                  className="relative"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h2 className="font-display text-[19px] font-bold leading-tight text-ink">{selLabel}</h2>
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
                  <span className="capitalize font-semibold text-accent">{selAction}</span>
                  <span className="text-line/60">·</span>
                  <span className="inline-flex items-center gap-0.5 text-tint-cyan">
                    <Crosshair className="h-3 w-3" />
                    {selSelf ? 'Self' : `${selReach} ft`}
                  </span>
                  <span className="text-line/60">·</span>
                  <span>{targetBadge(selectedAbility)}</span>
                </div>
                <div className="text-[10.5px]">
                  <span className="font-data font-semibold text-tint-purple">
                    {selCosts.length
                      ? selCosts.map(([s, n]) => `${n} ${catalog.stat(s)?.label ?? s}`).join(', ')
                      : 'Free'}
                  </span>
                  {Boolean(selectedAbility.params.sourceClass) && (
                    <span className="ml-1.5 text-faint">· {classTitleOf(String(selectedAbility.params.sourceClass))}</span>
                  )}
                </div>
              </div>
            </div>

            {selDesc && (
              <p className="border-l-2 border-accent/60 pl-2.5 font-body text-[12.5px] italic leading-relaxed text-dim">
                {selDesc}
              </p>
            )}

            {selRows.length > 0 && (
              <div className="flex flex-col gap-1 border-t border-line/25 pt-2.5 text-[11.5px]">
                {selRows.map((r, i) => (
                  <div key={`${r.label}:${i}`} className="flex items-baseline justify-between gap-2 py-0.5">
                    <span className="text-dim">{r.label}</span>
                    <span className="font-data font-semibold text-ink">{r.value}</span>
                  </div>
                ))}
              </div>
            )}

            {selBlocked && (
              <div className="border-l-2 border-alert pl-2.5 text-[11px] font-medium text-alert">
                {selBlocked}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 border-t border-line/25 pt-3 text-[12.5px] font-semibold">
              <button
                type="button"
                disabled={Boolean(selBlocked)}
                onClick={() => handleCast(selectedAbility)}
                className={cn(
                  'flex items-center gap-1.5 transition-opacity',
                  !selBlocked ? 'text-accent hover:opacity-80 cursor-pointer' : 'text-faint/55 cursor-not-allowed'
                )}
              >
                <Play className="h-3.5 w-3.5" />
                <span>{selReach > 0 ? `Cast (${selReach} ft)` : 'Cast Now'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => handleOpenSlotMenu(e, selectedAbility)}
                className="flex items-center gap-1 text-dim hover:text-ink transition-colors cursor-pointer"
              >
                <Sparkle className="h-3.5 w-3.5" />
                <span>Pin to Bar</span>
              </button>
            </div>
          </div>
        ) : selectedTrait && selTraitMeta ? (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-start gap-3">
              <GameArtTile image={selTraitMeta.image} label={selTraitMeta.label} category="trait" size="lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h2 className="font-display text-[19px] font-bold leading-tight text-ink">{selTraitMeta.label}</h2>
                <span className="text-[10.5px] font-semibold text-tint-purple">
                  {selectedTrait.isActive() ? 'Active' : 'Inactive'} · {selectedTrait.reactsTo() || 'Passive'}
                </span>
              </div>
            </div>
            {selTraitMeta.description && (
              <p className="border-l-2 border-tint-purple/60 pl-2.5 font-body text-[12.5px] italic leading-relaxed text-dim">
                {selTraitMeta.description}
              </p>
            )}
            {selectedTrait.cooldownLeft > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-dim">
                <Clock className="h-3.5 w-3.5 text-faint" />
                <span>Cooldown: {gameTime(selectedTrait.cooldownLeft)}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-faint">
            <Sparkles className="h-6 w-6 opacity-35" />
            <span className="font-body text-[12px] italic">Select a spell or trait</span>
          </div>
        )}
      </aside>
    </div>
  )
}

registerGameScreen({
  id: 'spellbook',
  label: 'Spell book',
  icon: <BookOpen />,
  key: 'k',
  order: 30,
  defaultSize: { w: 880, h: 540 },
  when: (entity) => usableAbilities(entity).length > 0 || Boolean(entity.comp(Traits)?.held.length),
  Screen: SpellBookScreen
})
