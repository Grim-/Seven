import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers,
  Package,
  Sparkles
} from 'lucide-react'
import {
  Equipment,
  Inventory,
  Item,
  usableAbilities,
  type Ability
} from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'
import { GameArtTile } from '../../../game/ui'
import { ShellSweep } from '../../ui/ShellParts'
import { hideTip, showTip } from '../../ui/TooltipHost'
import { useLatest } from '../../../game/react/useLatest'
import { isTypingTarget } from '../../../store/keybinds'
import { toast } from '../../../store/toasts'
import { cn } from '../../../lib/cn'
import { useGameAct } from '../screens/useGameAct'
import { abilityMeta, itemMeta } from '../screens/gameMeta'
import { abilityTip, itemName, itemTip } from '../screens/itemTip'
import {
  abilityBlockReason,
  abilityLabel,
  canSpendTurnCost,
  runAbilityUse,
  runItemUse
} from '../state/combatGate'
import { useGameState } from '../state/gameStateStore'
import { useTargeting } from '../targeting/targetingStore'

type DeckKind = 'abilities' | 'items' | 'deck'

const CARDS_PER_PAGE = 6

function cardToneForAbility(ability: Ability): string {
  const dmg = String(ability.params.damageType ?? '').toLowerCase()
  const name = abilityLabel(ability).toLowerCase()
  const mode = ability.targeting().mode
  if (dmg.includes('fire') || dmg.includes('radiant') || name.includes('fire') || name.includes('flame')) return 'var(--color-accent)'
  if (dmg.includes('cold') || dmg.includes('lightning') || dmg.includes('ice')) return 'var(--color-tint-cyan)'
  if (dmg.includes('necrotic') || dmg.includes('psychic') || dmg.includes('arcane')) return 'var(--color-tint-purple)'
  if (name.includes('heal') || name.includes('cure') || name.includes('mend') || mode === 'self') return 'var(--color-ok)'
  return 'var(--color-accent)'
}

function targetScopeLabel(ability: Ability): string {
  const spec = ability.targeting()
  if (spec.mode === 'self') return 'Self'
  if (spec.mode === 'cleave') return 'Cleave'
  if (spec.mode === 'group') return spec.side === 'ally' ? 'Allies' : 'All'
  if (spec.mode === 'multi') return `${spec.count} Targets`
  return 'Single'
}

function abilityCostBadge(ability: Ability): string {
  const spend = ability.params.spend
  if (spend && typeof spend === 'object') {
    const entries = Object.entries(spend as Record<string, unknown>).filter(([, v]) => Number(v) > 0)
    if (entries.length) {
      const [stat, val] = entries[0]
      return `${val} ${stat.slice(0, 3).toUpperCase()}`
    }
  }
  const cost = String(ability.params.cost ?? 'action').toLowerCase()
  if (cost === 'bonus') return 'Bonus'
  if (cost === 'free') return 'Free'
  return 'Action'
}

export interface PlayCardHandProps {
  visitor: PlaceVisitor | null
  catalog: Catalog | null
  disabled?: boolean
  disabledHint?: string
  onTriggerAbility?: (ability: Ability) => void
  onTriggerItem?: (item: Item) => void
  deckHand?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  className?: string
}

/**
 * Unified, compact Playable Card Hand for Explore & Battle.
 * Replaces the MMO square action grid and resolves overlap with Seven's CardHand:
 * - Physical notched `.shell-slate` illustrated cards with stationary hover hit-zones
 *   (cards rise straight under your mouse — never rotating or fleeing away!)
 * - Paged 6 cards at a time (`1–6` hotkeys + scroll wheel) across Spells/Abilities, Items, and Story Deck
 * - Preserves full combat validation & smart targeting
 */
export function PlayCardHand({
  visitor,
  catalog,
  disabled = false,
  disabledHint,
  onTriggerAbility,
  onTriggerItem,
  deckHand,
  leading,
  trailing,
  className
}: PlayCardHandProps) {
  const [deck, setDeck] = useState<DeckKind>('abilities')
  const [page, setPage] = useState(0)
  const [folded, setFolded] = useState(false)

  const worldId = useGameState((s) => s.world)
  const battle = useGameState((s) => s.battle)
  const targeting = useTargeting((s) => s.session)

  const { shown, act } = useGameAct(
    visitor?.sheet ?? '',
    visitor?.game ?? (null as unknown as NonNullable<PlaceVisitor['game']>),
    catalog as Catalog
  )

  const entity = useMemo(
    () => (visitor?.game && shown && catalog ? GameEntity.fromRecord(shown, catalog) : null),
    [visitor?.game, shown, catalog]
  )

  const abilities = useMemo(() => (entity ? usableAbilities(entity) : []), [entity])

  const usableItems = useMemo(() => {
    if (!entity) return []
    const bag = entity.comp(Inventory)?.items ?? []
    const worn = (entity.comp(Equipment)?.comps ?? []).filter((c): c is Item => c instanceof Item)
    const seen = new Set<string>()
    const out: Item[] = []
    for (const item of [...worn, ...bag]) {
      if (seen.has(item.uid)) continue
      if (!item.usable()) continue
      seen.add(item.uid)
      out.push(item)
    }
    return out
  }, [entity])

  const hasStoryDeck = Boolean(deckHand)

  // Fall back gracefully if active tab becomes empty
  const effectiveDeck: DeckKind =
    deck === 'deck' && !hasStoryDeck
      ? 'abilities'
      : deck

  const activeItems = effectiveDeck === 'abilities' ? abilities : effectiveDeck === 'items' ? usableItems : []
  const pageCount = Math.max(1, Math.ceil(activeItems.length / CARDS_PER_PAGE))
  const safePage = Math.min(page, pageCount - 1)
  const pageSlice = activeItems.slice(safePage * CARDS_PER_PAGE, (safePage + 1) * CARDS_PER_PAGE)

  useEffect(() => {
    setPage(0)
  }, [effectiveDeck, visitor?.sheet])

  const fireAbility = (ab: Ability) => {
    if (disabled) {
      if (disabledHint) toast.info('Wait', disabledHint)
      return
    }
    if (!entity || !catalog || !visitor) return
    const block = abilityBlockReason({
      battle,
      sheet: visitor.sheet,
      entity,
      ability: ab,
      catalog
    })
    if (block) {
      toast.error(abilityMeta(ab, catalog).label, block)
      return
    }
    if (onTriggerAbility) {
      onTriggerAbility(ab)
      return
    }
    runAbilityUse({
      sheet: visitor.sheet,
      entity,
      ability: ab,
      world: worldId,
      battle,
      act
    })
  }

  const fireItem = (item: Item) => {
    if (disabled) {
      if (disabledHint) toast.info('Wait', disabledHint)
      return
    }
    if (!entity || !visitor) return
    if (onTriggerItem) {
      onTriggerItem(item)
      return
    }
    runItemUse({
      sheet: visitor.sheet,
      item,
      label: itemName(item, catalog),
      world: worldId,
      battle,
      act
    })
  }

  const latest = useLatest({
    folded,
    effectiveDeck,
    pageSlice,
    fireAbility,
    fireItem
  })

  // Hotkeys 1..6 trigger visible cards in the active hand
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (isTypingTarget(e)) return
      if (latest.current.folded || latest.current.effectiveDeck === 'deck') return
      const match = /^Digit([1-6])$/.exec(e.code)
      if (!match) return
      const idx = Number(match[1]) - 1
      const entry = latest.current.pageSlice[idx]
      if (!entry) return
      e.preventDefault()
      if (latest.current.effectiveDeck === 'abilities') latest.current.fireAbility(entry as Ability)
      else latest.current.fireItem(entry as Item)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [latest])

  if (!visitor || !catalog) return null

  // Folded unobtrusive deck stub
  if (folded) {
    return (
      <div
        data-canvas-ui
        className={cn('pointer-events-auto absolute bottom-2 left-1/2 z-25 -translate-x-1/2 select-none', className)}
      >
        <button
          type="button"
          onClick={() => setFolded(false)}
          className="shell-slate flex items-center gap-2 px-4 py-1.5 font-display text-[12px] font-semibold text-ink shadow-xl transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <ShellSweep />
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Draw Hand ({abilities.length})</span>
          <ChevronUp className="h-3.5 w-3.5 text-dim" />
        </button>
      </div>
    )
  }

  return (
    <div
      data-canvas-ui
      onWheel={(e) => {
        if (effectiveDeck === 'deck' || pageCount <= 1) return
        e.stopPropagation()
        if (e.deltaY > 0) setPage((p) => (p + 1) % pageCount)
        else if (e.deltaY < 0) setPage((p) => (p - 1 + pageCount) % pageCount)
      }}
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 z-25 flex items-end justify-center gap-3 px-4 pb-2 select-none',
        className
      )}
    >
      {/* OPTIONAL LEADING ACTOR BADGE (BATTLE MODE) */}
      {leading && (
        <div className="pointer-events-auto mb-1 shrink-0">{leading}</div>
      )}

      {/* LEFT PHYSICAL DECK STACK SWITCHER (NOT A SAAS PILL BAR!) */}
      <div className="pointer-events-auto mb-1 flex shrink-0 flex-col gap-1">
        <button
          type="button"
          onClick={() => setDeck('abilities')}
          title="Spells & Abilities"
          className={cn(
            'shell-slate flex h-7 items-center gap-1.5 px-2.5 text-[10.5px] font-semibold transition-all cursor-pointer',
            effectiveDeck === 'abilities'
              ? 'border-l-2 border-l-accent text-accent shadow-md'
              : 'text-dim opacity-80 hover:opacity-100 hover:text-ink'
          )}
        >
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>Abilities</span>
          <span className="font-data text-[9.5px] text-faint">{abilities.length}</span>
        </button>

        <button
          type="button"
          onClick={() => setDeck('items')}
          title="Usable Items & Consumables"
          className={cn(
            'shell-slate flex h-7 items-center gap-1.5 px-2.5 text-[10.5px] font-semibold transition-all cursor-pointer',
            effectiveDeck === 'items'
              ? 'border-l-2 border-l-tint-cyan text-tint-cyan shadow-md'
              : 'text-dim opacity-80 hover:opacity-100 hover:text-ink'
          )}
        >
          <Package className="h-3 w-3 shrink-0" />
          <span>Items</span>
          <span className="font-data text-[9.5px] text-faint">{usableItems.length}</span>
        </button>

        {hasStoryDeck && (
          <button
            type="button"
            onClick={() => setDeck('deck')}
            title="Story & Gameplay Cards"
            className={cn(
              'shell-slate flex h-7 items-center gap-1.5 px-2.5 text-[10.5px] font-semibold transition-all cursor-pointer',
              effectiveDeck === 'deck'
                ? 'border-l-2 border-l-tint-purple text-tint-purple shadow-md'
                : 'text-dim opacity-80 hover:opacity-100 hover:text-ink'
            )}
          >
            <Layers className="h-3 w-3 shrink-0" />
            <span>Deck</span>
          </button>
        )}
      </div>

      {/* CENTER: COMPACT PHYSICAL CARD HAND */}
      {effectiveDeck === 'deck' && deckHand ? (
        <div className="relative flex min-h-[96px] min-w-[340px] max-w-[560px] flex-1 items-end justify-center">
          {deckHand}
        </div>
      ) : (
        <div className="pointer-events-auto relative flex items-end gap-1.5">
          {pageCount > 1 && (
            <button
              type="button"
              onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)}
              title="Previous page of cards"
              className="shell-slate mb-5 flex h-8 w-7 items-center justify-center text-dim hover:text-accent cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}

          {pageSlice.length === 0 ? (
            <div className="shell-slate mb-2 px-5 py-3 font-body text-[12px] italic text-faint">
              {effectiveDeck === 'abilities' ? 'No active abilities prepared.' : 'No usable items in satchel.'}
            </div>
          ) : (
            <div className="flex items-end -space-x-1.5 px-1">
              {pageSlice.map((entry, idx) => {
                const mid = (pageSlice.length - 1) / 2
                const offset = idx - mid
                const fanAngle = offset * 2.2
                const fanDrop = Math.abs(offset) * 3.5

                if (effectiveDeck === 'abilities') {
                  const ab = entry as Ability
                  const meta = abilityMeta(ab, catalog)
                  const tip = abilityTip(ab, catalog)
                  const block = entity
                    ? abilityBlockReason({ battle, sheet: visitor.sheet, entity, ability: ab, catalog })
                    : null
                  const costAction = String(ab.params.action || 'action')
                  const econOk = battle ? canSpendTurnCost(battle, visitor.sheet, costAction) : true
                  const isAimed = targeting?.abilityUid === ab.uid
                  const isBlocked = disabled || Boolean(block) || !econOk
                  const tone = isBlocked ? 'var(--color-faint)' : cardToneForAbility(ab)
                  const costLabel = abilityCostBadge(ab)
                  const scopeLabel = targetScopeLabel(ab)

                  return (
                    /* STATIONARY HIT-ZONE WRAPPER — card rises cleanly inside it without fleeing the cursor! */
                    <div
                      key={ab.uid}
                      onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                      onMouseLeave={() => hideTip('component')}
                      style={{
                        zIndex: isAimed ? 45 : 10 + idx,
                        paddingTop: '20px'
                      }}
                      className="group relative hover:!z-50"
                    >
                      <button
                        type="button"
                        onClick={() => fireAbility(ab)}
                        style={
                          {
                            '--c': tone,
                            transform: isAimed
                              ? 'translateY(-22px) scale(1.08)'
                              : `translateY(${fanDrop}px) rotate(${fanAngle}deg)`
                          } as CSSProperties
                        }
                        className={cn(
                          'shell-slate relative flex h-[124px] w-[96px] flex-col overflow-hidden p-0 text-left shadow-[0_10px_26px_color-mix(in_srgb,var(--color-shade)_85%,transparent)] transition-all duration-200 ease-out cursor-pointer',
                          'group-hover:!-translate-y-6 group-hover:!rotate-0 group-hover:!scale-[1.12] group-hover:shadow-[0_16px_36px_color-mix(in_srgb,var(--color-accent)_32%,transparent)]',
                          isAimed && 'ring-2 ring-accent',
                          isBlocked && 'opacity-50 grayscale-[0.45]'
                        )}
                      >
                        <ShellSweep />

                        {/* FULL-BLEED TOP ARTWORK */}
                        <div className="relative h-[74px] w-full shrink-0 overflow-hidden">
                          <GameArtTile
                            image={meta.image}
                            label={meta.label}
                            category="ability"
                            damageType={String(ab.params.damageType ?? '')}
                            size="fill"
                            className="!border-0 !ring-0"
                          />

                          {/* Top-left hotkey stamp */}
                          <span className="pointer-events-none absolute left-1 top-1 bg-bg/80 px-1.5 py-px font-data text-[9px] font-extrabold text-accent backdrop-blur-sm">
                            {idx + 1}
                          </span>

                          {/* Top-right cost badge */}
                          <span className="pointer-events-none absolute right-1 top-1 bg-bg/80 px-1.5 py-px font-data text-[8.5px] font-bold text-ink/90 backdrop-blur-sm">
                            {costLabel}
                          </span>
                        </div>

                        {/* BOTTOM SCULPTED CARD NAMEPLATE */}
                        <div className="flex min-h-0 flex-1 flex-col justify-between bg-gradient-to-b from-surface/95 to-bg/98 px-2 py-1.5">
                          <span className="line-clamp-2 font-display text-[11px] font-bold leading-[1.15] text-ink">
                            {meta.label}
                          </span>
                          <span className="font-data text-[8.5px] text-dim">{scopeLabel}</span>
                        </div>
                      </button>
                    </div>
                  )
                }

                // USABLE ITEM CARD
                const item = entry as Item
                const meta = itemMeta(item, catalog)
                const tip = itemTip(item, undefined, catalog)

                return (
                  <div
                    key={item.uid}
                    onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                    onMouseLeave={() => hideTip('component')}
                    style={{ zIndex: 10 + idx, paddingTop: '20px' }}
                    className="group relative hover:!z-50"
                  >
                    <button
                      type="button"
                      onClick={() => fireItem(item)}
                      style={
                        {
                          '--c': 'var(--color-tint-cyan)',
                          transform: `translateY(${fanDrop}px) rotate(${fanAngle}deg)`
                        } as CSSProperties
                      }
                      className={cn(
                        'shell-slate relative flex h-[124px] w-[96px] flex-col overflow-hidden p-0 text-left shadow-[0_10px_26px_color-mix(in_srgb,var(--color-shade)_85%,transparent)] transition-all duration-200 ease-out cursor-pointer',
                        'group-hover:!-translate-y-6 group-hover:!rotate-0 group-hover:!scale-[1.12]',
                        disabled && 'opacity-50 grayscale-[0.45]'
                      )}
                    >
                      <ShellSweep />

                      <div className="relative h-[74px] w-full shrink-0 overflow-hidden">
                        <GameArtTile
                          image={meta.image}
                          label={meta.label}
                          category="item"
                          size="fill"
                          className="!border-0 !ring-0"
                        />
                        <span className="pointer-events-none absolute left-1 top-1 bg-bg/80 px-1.5 py-px font-data text-[9px] font-extrabold text-tint-cyan backdrop-blur-sm">
                          {idx + 1}
                        </span>
                        {item.count > 1 && (
                          <span className="pointer-events-none absolute right-1 top-1 bg-bg/80 px-1.5 py-px font-data text-[8.5px] font-bold text-ink backdrop-blur-sm">
                            ×{item.count}
                          </span>
                        )}
                      </div>

                      <div className="flex min-h-0 flex-1 flex-col justify-between bg-gradient-to-b from-surface/95 to-bg/98 px-2 py-1.5">
                        <span className="line-clamp-2 font-display text-[11px] font-bold leading-[1.15] text-ink">
                          {meta.label}
                        </span>
                        <span className="font-data text-[8.5px] text-dim">Use</span>
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {pageCount > 1 && (
            <button
              type="button"
              onClick={() => setPage((p) => (p + 1) % pageCount)}
              title={`Next page (${safePage + 1}/${pageCount})`}
              className="shell-slate mb-5 flex h-8 w-7 items-center justify-center text-dim hover:text-accent cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* RIGHT UTILITY: FOLD HAND + OPTIONAL TRAILING (BATTLE END TURN / LOG) */}
      <div className="pointer-events-auto mb-1 flex shrink-0 items-end gap-1.5">
        {trailing}
        <button
          type="button"
          onClick={() => setFolded(true)}
          title="Fold card hand"
          className="shell-slate flex h-7 w-7 items-center justify-center text-faint hover:text-ink cursor-pointer"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
