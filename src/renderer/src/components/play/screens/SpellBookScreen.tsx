import { useMemo, useState } from 'react'
import {
  BookOpen,
  Clock,
  Crosshair,
  GripVertical,
  Play,
  Search,
  Sparkle,
  Sparkles
} from 'lucide-react'
import { Classes, Traits, usableAbilities, type Ability, type Trait } from '@shared/game/components'
import { EmptyState, openMenu } from '../../ui'
import { GameArtTile } from '../../../game/ui'
import { cn } from '../../../lib/cn'
import { gameTime } from '../../game/character/panels/time'
import { itemName } from './itemTip'
import { abilityMeta, traitMeta } from './gameMeta'
import { registerGameScreen, type ScreenProps } from './registry'
import {
  ACTION_DRAG_MIME,
  setActionSlot,
  setCompactDragGhost,
  type ActionDragPayload
} from '../hud/actionSlots'
import { toast } from '../../../store/toasts'
import { runAbilityUse } from '../state/combatGate'
import { useGameState } from '../state/gameStateStore'

function targetBadge(a: Ability): string {
  const spec = a.targeting()
  if (spec.mode === 'self') return 'Self'
  if (spec.mode === 'cleave') return `Cleave ×${spec.count}`
  if (spec.mode === 'multi') return spec.allowRepeat ? `Multi ×${spec.count}` : `${spec.count} Targets`
  if (spec.mode === 'group') return spec.side === 'ally' ? 'Allies' : 'Group'
  return 'Single'
}

function SpellBookScreen(props: ScreenProps) {
  const { entity, act, visitor, catalog } = props
  const all = usableAbilities(entity)
  const traits = entity.comp(Traits)?.held ?? []
  const heldClasses = entity.comp(Classes)?.held ?? []
  const classTitleOf = (classId: string) =>
    heldClasses.find((c) => c.id === classId)?.title || String(catalog.template('game_class', classId)?.label || classId)

  const [selectedUid, setSelectedUid] = useState<string | null>(all[0]?.uid ?? traits[0]?.uid ?? null)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState<'all' | 'spells' | 'items' | 'traits'>('all')

  const filteredAbilities = useMemo(() => {
    if (filterType === 'traits') return []
    const q = search.trim().toLowerCase()
    return all.filter((a) => {
      const m = abilityMeta(a, catalog)
      const name = m.label.toLowerCase()
      const desc = m.description.toLowerCase()
      const src = String(a.params.sourceClass || '').toLowerCase()
      if (q && !name.includes(q) && !desc.includes(q) && !src.includes(q)) return false
      if (filterType === 'spells' && a.item) return false
      if (filterType === 'items' && !a.item) return false
      return true
    })
  }, [all, catalog, search, filterType])

  const filteredTraits = useMemo(() => {
    if (filterType === 'spells' || filterType === 'items') return []
    const q = search.trim().toLowerCase()
    if (!q) return traits
    return traits.filter((t) => {
      const m = traitMeta(t, catalog)
      const haystack = `${m.label} ${m.description} ${t.sourceClass} ${String(t.params.signal || '')}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [traits, catalog, search, filterType])

  const selectedTrait: Trait | null = traits.find((t) => t.uid === selectedUid) ?? null
  const selectedAbility = selectedTrait ? null : (all.find((a) => a.uid === selectedUid) ?? all[0] ?? null)

  const world = useGameState((s) => s.world)
  const battle = useGameState((s) => s.battle)

  if (!all.length && !traits.length) {
    return (
      <EmptyState title="Nothing to use">
        This character knows no abilities, spells, or traits, and nothing they wear or carry grants any.
      </EmptyState>
    )
  }

  const selReach = selectedAbility?.reach() ?? 0
  const selSelf = selReach === 0
  const selReady = selectedAbility?.canUse({ user: entity, target: entity, at: null, distance: 0 })
  const selAbilityMeta = selectedAbility ? abilityMeta(selectedAbility, catalog) : null
  const selLabel = selAbilityMeta?.label ?? ''
  const selImage = selAbilityMeta?.image ?? ''
  const selDesc = selAbilityMeta?.description ?? ''
  const selAction = selectedAbility ? String(selectedAbility.params.action || 'action') : 'action'
  const selRows = selectedAbility ? selectedAbility.comps.flatMap((c) => c.tooltipRows()) : []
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
      `Bind ${label} to:`,
      Array.from({ length: 9 }, (_, i) => ({
        label: `Action Bar Slot ${i + 1}`,
        onSelect: () => {
          setActionSlot(visitor.sheet, i, {
            kind: 'ability',
            uid: ability.uid,
            id: ability.id,
            label
          })
          toast.info('Action Bar', `Bound ${label} to Slot ${i + 1}`)
        }
      }))
    )
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-3 text-ink lg:grid-cols-[1fr_340px]">
      {/* 1. LEFT: ABILITIES, SPELLS & TRAITS CATALOG */}
      <section className="flex h-full min-h-0 flex-col border border-line/50 tone-panel-70 p-3">
        <div className="flex flex-col gap-2 border-b border-line/45 pb-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">ABILITIES & TRAITS</span>
              <span className="font-data text-[10.5px] text-dim">({all.length + traits.length})</span>
            </div>
            <div className="flex items-center gap-1">
              {(['all', 'spells', 'items', 'traits'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={cn(
                    'border px-2 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                    filterType === t
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/40 tone-well-50 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  {t === 'all' ? 'All' : t === 'spells' ? 'Known' : t === 'items' ? 'From Gear' : 'Traits'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              type="text"
              placeholder="Filter abilities, spells, or traits…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 w-full border border-line/45 tone-well-80 pl-8 pr-3 text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-3 pr-1">
          {filteredAbilities.map((a) => {
            const meta = abilityMeta(a, catalog)
            const label = meta.label
            const reach = a.reach()
            const rows = a.comps.flatMap((c) => c.tooltipRows())
            const damageRow = rows.find((r) => r.label.toLowerCase() === 'damage')
            const healRow = rows.find((r) => r.label.toLowerCase() === 'heal')
            const isSelected = selectedAbility?.uid === a.uid
            const costEntries = Object.entries(a.cost)
            const ready = a.canUse({ user: entity, target: entity, at: null, distance: 0 })

            return (
              <div
                key={a.uid}
                onClick={() => setSelectedUid(a.uid)}
                onContextMenu={(e) => handleOpenSlotMenu(e, a)}
                className={cn(
                  'group flex items-start gap-3 border p-2.5 transition-colors cursor-pointer',
                  isSelected
                    ? 'border-accent bg-accent/[0.08]'
                    : 'border-line/40 tone-well-50 hover:border-line-strong'
                )}
              >
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, a)}
                  title="Drag onto Action Bar"
                  className="relative shrink-0 cursor-grab active:cursor-grabbing"
                >
                  <GameArtTile
                    image={meta.image}
                    label={label}
                    category="ability"
                    damageType={damageRow?.value}
                    size="md"
                    selected={isSelected}
                  />
                  <GripVertical className="pointer-events-none absolute -right-1 -top-1 h-3 w-3 text-faint opacity-0 group-hover:opacity-100" />
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-ink">{label}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="border border-line/45 tone-panel-70 px-1.5 py-0.5 font-label text-[9px] caps text-dim">
                        {targetBadge(a)}
                      </span>
                      <button
                        type="button"
                        disabled={ready !== true}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleCast(a)
                        }}
                        className={cn(
                          'flex items-center gap-1 border px-2 py-0.5 font-label text-[9.5px] font-bold caps transition-colors',
                          ready === true
                            ? 'border-accent/70 bg-accent/15 text-accent hover:bg-accent/25 cursor-pointer'
                            : 'border-line/35 tone-panel-40 text-faint opacity-50 cursor-not-allowed'
                        )}
                      >
                        <Play className="h-2.5 w-2.5" />
                        <span>Use</span>
                      </button>
                    </div>
                  </div>

                  {meta.description && (
                    <p className="m-0 line-clamp-2 text-[11px] leading-snug text-dim">{meta.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="border border-line/45 tone-panel-70 px-1.5 py-px caps text-ink/85">
                      {String(a.params.action || 'action')}
                    </span>
                    <span className="flex items-center gap-1 border border-line/45 tone-panel-70 px-1.5 py-px text-dim">
                      <Crosshair className="h-2.5 w-2.5 text-tint-cyan" />
                      <span>{reach === 0 ? 'Self' : `${reach} ft`}</span>
                    </span>
                    {damageRow && (
                      <span className="border border-tint-amber/40 bg-tint-amber/10 px-1.5 py-px font-data font-bold text-tint-amber-ink">
                        {damageRow.value}
                      </span>
                    )}
                    {healRow && (
                      <span className="border border-ok/40 bg-ok/10 px-1.5 py-px font-data font-bold text-ok">
                        {healRow.value}
                      </span>
                    )}
                    {costEntries.length > 0 ? (
                      costEntries.map(([s, n]) => (
                        <span key={s} className="border border-tint-purple/40 bg-tint-purple/10 px-1.5 py-px font-data font-bold text-tint-purple">
                          {n} {catalog.stat(s)?.label ?? s}
                        </span>
                      ))
                    ) : (
                      <span className="text-faint">Free</span>
                    )}
                    {a.item && <span className="ml-auto text-[9.5px] text-dim">from {itemName(a.item, catalog)}</span>}
                    {Boolean(a.params.sourceClass) && (
                      <span className={cn('font-label text-[9px] caps text-tint-cyan', !a.item && 'ml-auto')}>
                        {classTitleOf(String(a.params.sourceClass))}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}

          {filteredTraits.length > 0 && (
            <div className="space-y-1.5 border-t border-line/40 pt-2.5">
              <span className="font-label text-[9.5px] font-bold caps-8 text-tint-purple">
                PASSIVE & REACTIVE TRAITS ({filteredTraits.length})
              </span>
              {filteredTraits.map((t) => {
                const tMeta = traitMeta(t, catalog)
                const active = t.isActive()
                const isSelected = selectedTrait?.uid === t.uid
                return (
                  <div
                    key={t.uid}
                    onClick={() => setSelectedUid(t.uid)}
                    className={cn(
                      'flex items-start gap-3 border p-2.5 transition-colors cursor-pointer',
                      isSelected
                        ? 'border-tint-purple bg-tint-purple/10'
                        : 'border-line/40 tone-well-50 hover:border-line-strong',
                      !active && 'opacity-55'
                    )}
                  >
                    <GameArtTile
                      image={tMeta.image}
                      label={tMeta.label}
                      category="trait"
                      size="sm"
                      selected={isSelected}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12.5px] font-semibold text-ink">{tMeta.label}</span>
                        <span className={cn('font-label text-[9px] caps', active ? 'text-ok' : 'text-faint')}>
                          {t.exhausted ? 'Exhausted' : t.cooldownLeft > 0 ? gameTime(t.cooldownLeft) : active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      {tMeta.description && (
                        <p className="m-0 line-clamp-2 text-[11px] leading-snug text-dim">{tMeta.description}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. RIGHT: CODEX INSPECTOR */}
      <section className="flex h-full min-h-0 flex-col justify-between border border-line/50 tone-panel-70 p-3.5">
        {selectedAbility ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
              <div className="flex items-start gap-3 border-b border-line/45 pb-3">
                <GameArtTile
                  image={selImage}
                  label={selLabel}
                  category="ability"
                  size="xl"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-[16px] font-bold leading-snug text-ink">{selLabel}</span>
                  <span className="font-label text-[9.5px] font-bold caps-5 text-accent">
                    {targetBadge(selectedAbility)} · {selAction}
                  </span>
                  {Boolean(selectedAbility.params.sourceClass) && (
                    <span className="text-[10.5px] text-tint-cyan">
                      Class: {classTitleOf(String(selectedAbility.params.sourceClass))}
                    </span>
                  )}
                  {selectedAbility.item && (
                    <span className="text-[10.5px] text-dim">
                      Granted by {itemName(selectedAbility.item)}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-ui text-[11px]">
                <div className="border border-line/35 tone-well-60 p-2">
                  <span className="block font-label text-[9px] caps text-faint">Action Economy</span>
                  <span className="font-bold caps text-ink">{selAction}</span>
                </div>
                <div className="border border-line/35 tone-well-60 p-2">
                  <span className="block font-label text-[9px] caps text-faint">Range</span>
                  <span className="font-data font-bold text-tint-cyan">{selSelf ? 'Self' : `${selReach} ft`}</span>
                </div>
                <div className="border border-line/35 tone-well-60 p-2">
                  <span className="block font-label text-[9px] caps text-faint">Targeting</span>
                  <span className="font-bold text-ink">{targetBadge(selectedAbility)}</span>
                </div>
                <div className="border border-line/35 tone-well-60 p-2">
                  <span className="block font-label text-[9px] caps text-faint">Cost</span>
                  <span className="font-data font-bold text-tint-purple">
                    {selCosts.length
                      ? selCosts.map(([s, n]) => `${n} ${catalog.stat(s)?.label ?? s}`).join(', ')
                      : 'Free'}
                  </span>
                </div>
              </div>

              {selDesc && (
                <p className="border-l-2 border-accent/50 pl-2.5 text-[12px] leading-relaxed text-dim">
                  {selDesc}
                </p>
              )}

              {selRows.length > 0 && (
                <div className="flex flex-col gap-1 border border-line/35 tone-well-50 p-2.5 text-[11.5px]">
                  <span className="font-label text-[9.5px] font-bold caps-8 text-faint">EFFECTS</span>
                  {selRows.map((r, i) => (
                    <div key={`${r.label}:${i}`} className="flex items-center justify-between gap-2 border-t border-line/25 pt-1 first:border-t-0 first:pt-0">
                      <span className="text-dim">{r.label}</span>
                      <span className="font-data font-semibold text-ink">{r.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 flex shrink-0 flex-col gap-1.5 border-t border-line/45 pt-3">
              <button
                type="button"
                disabled={selReady !== true}
                onClick={() => handleCast(selectedAbility)}
                className={cn(
                  'flex h-9 items-center justify-center gap-1.5 border font-label text-[11px] font-bold caps-5 transition-colors',
                  selReady === true
                    ? 'border-accent bg-accent text-on-accent hover:opacity-90 cursor-pointer'
                    : 'border-line/35 tone-well-50 text-faint opacity-50 cursor-not-allowed'
                )}
              >
                <Play className="h-3.5 w-3.5" />
                <span>{selReach > 0 ? `Use (${selReach} ft)` : 'Use Now'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleOpenSlotMenu(e, selectedAbility)}
                className="flex h-8 items-center justify-center gap-1.5 border border-line/50 tone-well-70 text-[11px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
              >
                <Sparkle className="h-3.5 w-3.5" />
                <span>Bind to Action Bar</span>
              </button>
            </div>
          </>
        ) : selectedTrait && selTraitMeta ? (
          <div className="flex flex-col gap-3 overflow-y-auto">
            <div className="flex items-start gap-3 border-b border-line/45 pb-3">
              <GameArtTile
                image={selTraitMeta.image}
                label={selTraitMeta.label}
                category="trait"
                size="xl"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[16px] font-bold text-ink">{selTraitMeta.label}</span>
                <span className="font-label text-[9.5px] font-bold caps-5 text-tint-purple">
                  {selectedTrait.isActive() ? 'Active Trait' : 'Inactive Trait'}
                </span>
                {selectedTrait.sourceClass && (
                  <span className="text-[10.5px] text-tint-cyan">
                    Class: {classTitleOf(selectedTrait.sourceClass)}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="border border-line/35 tone-well-60 p-2">
                <span className="block font-label text-[9px] caps text-faint">Trigger</span>
                <span className="font-bold text-ink">{String(selectedTrait.params.signal || 'Passive')}</span>
              </div>
              <div className="border border-line/35 tone-well-60 p-2">
                <span className="block font-label text-[9px] caps text-faint">Uses</span>
                <span className="font-data font-bold text-tint-cyan">
                  {Number(selectedTrait.params.maxUses ?? 0) > 0
                    ? `${Math.max(0, Number(selectedTrait.params.maxUses) - selectedTrait.uses)}/${Number(selectedTrait.params.maxUses)}`
                    : 'Unlimited'}
                </span>
              </div>
            </div>

            {selTraitMeta.description && (
              <p className="border-l-2 border-tint-purple/50 pl-2.5 text-[12px] leading-relaxed text-dim">
                {selTraitMeta.description}
              </p>
            )}

            {selectedTrait.cooldownLeft > 0 && (
              <div className="flex items-center gap-2 border border-line/40 tone-well-60 px-3 py-2 text-[11.5px] text-dim">
                <Clock className="h-3.5 w-3.5 text-faint" />
                <span>Cooldown: {gameTime(selectedTrait.cooldownLeft)}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-faint">
            <Sparkles className="h-6 w-6 opacity-40" />
            <span className="text-[12px]">Select an ability or trait</span>
          </div>
        )}
      </section>
    </div>
  )
}

registerGameScreen({
  id: 'spellbook',
  label: 'Spell book',
  icon: <BookOpen />,
  key: 'k',
  order: 30,
  Screen: SpellBookScreen
})
