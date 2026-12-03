import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from 'react'
import {
  BedDouble,
  Crosshair,
  Eye,
  Footprints,
  MessageSquare,
  PackageOpen,
  Shield,
  Skull,
  Store,
  Swords,
  UserRound,
  X
} from 'lucide-react'
import { Buffs, resolveMortality, resourcesOf, type Buff, type ResourceView } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import { effectiveNpcRoles, isNpcAlive } from '@shared/game/npcRoles'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import { AssetMedia } from '../../pictures/AssetMedia'
import { openMenu, type MenuItem } from '../../ui'
import { ShellSweep } from '../../ui/ShellParts'
import { hideTip, showTip } from '../../ui/TooltipHost'
import { engine } from '../../../lib/ipc'
import { cn } from '../../../lib/cn'
import { buffMeta } from '../screens/gameMeta'
import { buffTip } from '../screens/itemTip'
import { gameTime } from '../../game/character/panels/time'
import type { UnitCardData } from './UnitCardStack'

function liveEntityVitals(
  record: EntityRecord | null | undefined,
  catalog: Catalog | null
): { buffs: Buff[]; resources: ResourceView[] } {
  if (!record || !catalog) return { buffs: [], resources: [] }
  const ent = GameEntity.fromRecord(record, catalog)
  return {
    buffs: ent.comp(Buffs)?.held ?? [],
    resources: resourcesOf(ent).filter((r) => r.stat.toLowerCase() !== 'health' && r.stat.toLowerCase() !== 'hp')
  }
}

function resourceBarTone(res: ResourceView): { bar: string; text: string } {
  const c = (res.colour ?? '').toLowerCase()
  const key = res.stat.toLowerCase()
  if (c === 'purple' || key.includes('mana')) return { bar: 'bg-tint-purple', text: 'text-tint-purple' }
  if (c === 'ok' || key.includes('stamina') || key.includes('energy')) return { bar: 'bg-ok', text: 'text-ok' }
  if (c === 'cyan') return { bar: 'bg-tint-cyan', text: 'text-tint-cyan' }
  if (c === 'alert') return { bar: 'bg-alert', text: 'text-alert' }
  if (c === 'accent') return { bar: 'bg-accent', text: 'text-accent' }
  return { bar: 'bg-tint-cyan', text: 'text-tint-cyan' }
}

export interface PartyPlateEntry {
  unit: UnitCardData
  game?: EntityRecord | null
}

/**
 * Baldur's Gate 3-style illustrated Party Portrait Cards docked cleanly along the upper-left edge.
 * Full-bleed vertical portrait art, thin luminous resource ribbons hugging the bottom edge,
 * floating buff pips, zero dark wrapper boxes or admin headers.
 */
export function MovablePartyHud({
  party,
  catalog,
  onSelect,
  onInspect,
  onFocus
}: {
  party: PartyPlateEntry[]
  catalog: Catalog | null
  onSelect: (sheet: string) => void
  onInspect: (sheet: string) => void
  onFocus?: (sheet: string) => void
}) {
  if (!party.length) return null

  return (
    <div
      data-canvas-ui
      className="pointer-events-none absolute left-3 top-3 z-25 flex flex-col gap-2.5 select-none"
    >
      {party.map(({ unit, game }) => {
        const isDead = unit.hp.cur <= 0
        const max = Math.max(1, unit.hp.max)
        const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp.cur / max) * 100)))
        const hpBarColor = isDead
          ? 'bg-line/40'
          : hpPct <= 25
            ? 'bg-alert'
            : hpPct <= 50
              ? 'bg-accent'
              : 'bg-ok'
        const { buffs, resources } = liveEntityVitals(game, catalog)
        const cardColor = unit.isPlayer ? 'var(--color-accent)' : 'var(--color-tint-cyan)'

        const hoverBody = (
          <div className="flex flex-col gap-1 text-[11px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-dim">Health</span>
              <span className={cn('font-data font-bold', isDead || hpPct <= 25 ? 'text-alert' : 'text-ok')}>
                {isDead ? 'Downed' : `${unit.hp.cur} / ${unit.hp.max}`}
              </span>
            </div>
            {resources.map((r) => (
              <div key={r.stat} className="flex items-center justify-between gap-4">
                <span className="text-dim">{r.label}</span>
                <span className={cn('font-data font-semibold', resourceBarTone(r).text)}>
                  {Math.round(r.current)} / {Math.round(r.max)}
                </span>
              </div>
            ))}
            {unit.ac !== undefined && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-dim">Armour Class</span>
                <span className="font-data font-bold text-accent">{Math.round(unit.ac)}</span>
              </div>
            )}
            {unit.subtitle && <div className="pt-0.5 text-[10px] text-faint">{unit.subtitle}</div>}
            <div className="pt-0.5 text-[9.5px] italic text-faint">
              Click to select · Double-click to focus · Right-click for options
            </div>
          </div>
        )

        return (
          <div key={unit.id} className="pointer-events-auto flex items-start gap-1.5">
            <button
              type="button"
              onClick={() => unit.sheet && onSelect(unit.sheet)}
              onDoubleClick={() => {
                if (!unit.sheet) return
                if (onFocus) onFocus(unit.sheet)
                else onInspect(unit.sheet)
              }}
              onContextMenu={(e) => {
                if (!unit.sheet) return
                e.preventDefault()
                e.stopPropagation()
                const items: MenuItem[] = [
                  ...(onFocus
                    ? [{ label: 'Focus Camera', icon: <Crosshair className="h-3.5 w-3.5" />, onSelect: () => onFocus(unit.sheet!) }]
                    : []),
                  {
                    label: 'Open Character Sheet',
                    icon: <Eye className="h-3.5 w-3.5" />,
                    onSelect: () => onInspect(unit.sheet!)
                  }
                ]
                openMenu(e, unit.name, items)
              }}
              onMouseEnter={(e) => showTip(e.currentTarget, unit.name, hoverBody, 'bottom')}
              onMouseLeave={() => hideTip('component')}
              style={{ '--c': cardColor } as CSSProperties}
              className={cn(
                'shell-slate group relative h-[116px] w-[84px] shrink-0 overflow-hidden p-0 text-left shadow-[0_10px_28px_color-mix(in_srgb,var(--color-shade)_80%,transparent)] transition-all duration-200 cursor-pointer',
                unit.isSelected
                  ? 'ring-2 ring-accent shadow-[0_0_20px_color-mix(in_srgb,var(--color-accent)_35%,transparent)] scale-[1.03]'
                  : 'hover:scale-[1.03] hover:ring-1 hover:ring-accent/70',
                isDead && 'grayscale opacity-80'
              )}
            >
              <ShellSweep />

              {/* Full-bleed illustrated character portrait */}
              {unit.image ? (
                <AssetMedia id={unit.image} className="h-full w-full object-cover object-top" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-accent/15 via-surface/80 to-bg text-dim">
                  <UserRound className="h-8 w-8 opacity-65" />
                </div>
              )}

              {/* Subtle top-right AC crest */}
              {unit.ac !== undefined && (
                <span className="pointer-events-none absolute right-1 top-1 flex items-center gap-0.5 rounded-full bg-bg/75 px-1.5 py-0.5 font-data text-[9px] font-bold text-accent backdrop-blur-sm">
                  <Shield className="h-2.5 w-2.5" />
                  <span>{Math.round(unit.ac)}</span>
                </span>
              )}

              {isDead && (
                <span className="pointer-events-none absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-bg/85 text-alert">
                  <Skull className="h-3 w-3" />
                </span>
              )}

              {/* Bottom integrated name + thin luminous resource ribbons */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-bg via-bg/85 to-transparent px-1.5 pb-1.5 pt-7">
                <span
                  className={cn(
                    'truncate font-display text-[11px] font-bold leading-tight drop-shadow',
                    isDead ? 'text-faint line-through' : 'text-ink'
                  )}
                >
                  {unit.name}
                </span>

                <div className="flex flex-col gap-[2px]">
                  <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-bg/90">
                    <div className={cn('h-full transition-all duration-300', hpBarColor)} style={{ width: `${hpPct}%` }} />
                  </div>
                  {resources.map((res) => {
                    const rPct = res.max > 0 ? Math.max(0, Math.min(100, Math.round((res.current / res.max) * 100))) : 0
                    const tone = resourceBarTone(res)
                    return (
                      <div key={res.stat} className="h-[2.5px] w-full overflow-hidden rounded-full bg-bg/85">
                        <div className={cn('h-full transition-all duration-300', tone.bar)} style={{ width: `${rPct}%` }} />
                      </div>
                    )
                  })}
                </div>
              </div>
            </button>

            {/* Floating active buff pips beside the portrait card */}
            {buffs.length > 0 && (
              <div className="flex flex-col gap-1 pt-1">
                {buffs.slice(0, 4).map((b) => {
                  const meta = buffMeta(b, catalog)
                  const tip = buffTip(b, catalog)
                  return (
                    <span
                      key={b.uid}
                      onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'bottom')}
                      onMouseLeave={() => hideTip('component')}
                      className="flex h-6 min-w-6 items-center justify-center rounded-full bg-bg/80 px-1.5 font-data text-[8.5px] font-bold text-accent shadow-md ring-1 ring-accent/50 backdrop-blur-sm"
                    >
                      <span className="max-w-[54px] truncate">{meta.label.slice(0, 3).toUpperCase()}</span>
                      {b.stacks > 1 && <span className="ml-0.5 text-ink">×{b.stacks}</span>}
                    </span>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Illustrated RPG Target Card anchored cleanly in the bottom-right corner above Narration.
 * Uses Seven's physical card craft (`shell-slate` + `ShellSweep` + full-bleed portrait art)
 * with direct story-first interaction actions right on the card (Talk, Trade, Room, Walk Over,
 * Inspect, Fight) — while keeping right-click menus fully working as a shortcut.
 */
export function MovableTargetHud({
  worldId,
  target,
  game,
  catalog,
  isPartyMember = false,
  isCreature = false,
  onClear,
  onTalk,
  onTrade,
  onInn,
  onApproach,
  onInspect,
  onLoot,
  onEngage
}: {
  worldId?: string | null
  target: UnitCardData | null
  game?: EntityRecord | null
  catalog: Catalog | null
  isPartyMember?: boolean
  isCreature?: boolean
  onClear: () => void
  onTalk?: () => void
  onTrade?: (npc: WorldNpc) => void
  onInn?: (npc: WorldNpc) => void
  onApproach?: () => void
  onInspect?: () => void
  onLoot?: () => void
  onEngage?: () => void
}) {
  const [npcData, setNpcData] = useState<WorldNpc | null>(null)

  useEffect(() => {
    const ref = target?.sheet ? splitNpcRef(target.sheet) : null
    if (!ref || !worldId) {
      setNpcData(null)
      return
    }
    let alive = true
    void engine('npcs.get', { id: ref.id, world: ref.world || worldId, layer: 'play' })
      .then((npc) => {
        if (alive) setNpcData(npc)
      })
      .catch(() => {
        if (alive) setNpcData(null)
      })
    return () => {
      alive = false
    }
  }, [worldId, target?.sheet])

  const roles = useMemo(() => effectiveNpcRoles(npcData, isCreature), [npcData, isCreature])
  const alive = useMemo(() => {
    if (!target) return false
    if (target.hp.cur <= 0) return false
    return isNpcAlive(npcData, game, catalog)
  }, [target, npcData, game, catalog])

  if (!target) return null

  const max = Math.max(1, target.hp.max)
  const hpPct = Math.max(0, Math.min(100, Math.round((target.hp.cur / max) * 100)))
  const { buffs, resources } = liveEntityVitals(game, catalog)
  const canTrade = Boolean(alive && onTrade && npcData && roles.merchant?.enabled && (roles.merchant.tableId || roles.merchant.staticStock?.length || npcData.lootTableId))
  const canInn = Boolean(alive && onInn && npcData && roles.innkeeper?.enabled)
  const canTalk = Boolean(onTalk && (!isCreature || roles.talkable?.allowWhenCreature))
  const cardColor = !alive
    ? 'var(--color-faint)'
    : isPartyMember
      ? 'var(--color-tint-cyan)'
      : isCreature
        ? 'var(--color-alert)'
        : 'var(--color-accent)'

  const openTargetMenu = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const items: MenuItem[] = [
      ...(canTalk && onTalk ? [{ label: alive ? 'Talk' : 'Examine Body', icon: <MessageSquare className="h-3.5 w-3.5" />, onSelect: onTalk }] : []),
      ...(canTrade && onTrade && npcData ? [{ label: 'Browse Wares', icon: <Store className="h-3.5 w-3.5" />, onSelect: () => onTrade(npcData) }] : []),
      ...(canInn && onInn && npcData ? [{ label: 'Take a Room', icon: <BedDouble className="h-3.5 w-3.5" />, onSelect: () => onInn(npcData) }] : []),
      ...(onApproach ? [{ label: 'Walk Over', icon: <Footprints className="h-3.5 w-3.5" />, onSelect: onApproach }] : []),
      ...(onInspect ? [{ label: 'Inspect Sheet', icon: <Eye className="h-3.5 w-3.5" />, onSelect: onInspect }] : []),
      ...(onEngage && alive && !isPartyMember
        ? [{ label: 'Engage in Combat', icon: <Swords className="h-3.5 w-3.5" />, danger: true, onSelect: onEngage }]
        : []),
      { separator: true, label: '' },
      { label: 'Dismiss', icon: <X className="h-3.5 w-3.5" />, onSelect: onClear }
    ]
    openMenu(e, target.name, items)
  }

  return (
    <div
      data-canvas-ui
      onContextMenu={openTargetMenu}
      style={{ '--c': cardColor } as CSSProperties}
      className="shell-slate pointer-events-auto absolute bottom-3 right-3 z-25 flex w-[256px] flex-col overflow-hidden p-0 font-ui shadow-[0_18px_46px_color-mix(in_srgb,var(--color-shade)_88%,transparent)] select-none"
    >
      <ShellSweep />

      {/* 1. ILLUSTRATED PORTRAIT ARTWORK HEADER */}
      <div className="relative h-[126px] w-full overflow-hidden">
        {target.image ? (
          <AssetMedia
            id={target.image}
            className={cn('h-full w-full object-cover object-top', !alive && 'grayscale brightness-75')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-accent/15 via-surface/80 to-bg text-dim">
            {!alive ? <Skull className="h-10 w-10 text-alert/70" /> : <UserRound className="h-11 w-11 opacity-55" />}
          </div>
        )}

        {/* Floating AC / Fallen & Close pills */}
        <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {target.ac !== undefined && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-bg/75 px-2 py-0.5 font-data text-[9.5px] font-bold text-accent backdrop-blur-sm">
                <Shield className="h-2.5 w-2.5" />
                <span>{Math.round(target.ac)}</span>
              </span>
            )}
            {!alive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-alert/25 px-2 py-0.5 text-[9.5px] font-bold text-alert backdrop-blur-sm">
                <Skull className="h-2.5 w-2.5" />
                <span>Fallen</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClear}
            title="Dismiss [Esc]"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-bg/70 text-dim backdrop-blur-sm transition-colors hover:bg-bg hover:text-ink cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Name & subtitle seamlessly overlaid on bottom portrait gradient */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/85 to-transparent px-3 pb-2 pt-8">
          <div className={cn('truncate font-display text-[17px] font-bold leading-tight drop-shadow', !alive ? 'text-dim line-through' : 'text-ink')}>
            {target.name}
          </div>
          {(target.subtitle || target.faction) && (
            <div className="truncate text-[10.5px] text-dim">
              {target.subtitle ?? target.faction}
            </div>
          )}
        </div>
      </div>

      {/* 2. LIVE RESOURCE POOLS & ACTIVE BUFFS */}
      <div className="flex flex-col gap-1.5 px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-bg/85">
            <div
              className={cn(
                'h-full transition-all duration-300',
                !alive ? 'bg-line/40' : isPartyMember ? 'bg-ok' : hpPct <= 30 ? 'bg-alert' : 'bg-accent'
              )}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <span className={cn('font-data text-[10px] font-bold tabular-nums', !alive ? 'text-alert' : 'text-ink')}>
            {alive ? `${target.hp.cur}/${target.hp.max}` : '0/' + target.hp.max}
          </span>
        </div>

        {resources.map((res) => {
          const cur = Math.round(res.current)
          const rMax = Math.round(res.max)
          const rPct = rMax > 0 ? Math.max(0, Math.min(100, Math.round((cur / rMax) * 100))) : 0
          const tone = resourceBarTone(res)
          return (
            <div key={res.stat} className="flex items-center gap-2" title={`${res.label}: ${cur}/${rMax}`}>
              <div className="h-[3.5px] flex-1 overflow-hidden rounded-full bg-bg/85">
                <div className={cn('h-full transition-all duration-300', tone.bar)} style={{ width: `${rPct}%` }} />
              </div>
              <span className={cn('font-data text-[9.5px] font-semibold tabular-nums', tone.text)}>
                {cur}/{rMax}
              </span>
            </div>
          )
        })}

        {buffs.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {buffs.map((b) => {
              const meta = buffMeta(b, catalog)
              const tip = buffTip(b, catalog)
              return (
                <span
                  key={b.uid}
                  onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                  onMouseLeave={() => hideTip('component')}
                  className="inline-flex items-center gap-1 rounded-full bg-accent/14 px-2 py-0.5 text-[9.5px] font-medium text-accent"
                >
                  <span className="max-w-[90px] truncate">{meta.label}</span>
                  {b.stacks > 1 && <span className="font-data">×{b.stacks}</span>}
                  {b.remaining !== Infinity && <span className="font-data text-dim">{gameTime(b.remaining)}</span>}
                </span>
              )
            })}
          </div>
        )}
      </div>

      {/* 3. DIRECT STORY-FIRST INTERACTION ACTIONS (NO RIGHT-CLICK HUNTING!) */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line/25 px-3 pb-3 pt-2">
        {canTalk && onTalk && (
          <button
            type="button"
            onClick={onTalk}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-[11px] font-bold text-on-accent shadow-sm transition-all hover:brightness-110 cursor-pointer"
          >
            <MessageSquare className="h-3 w-3" />
            <span>{alive ? 'Talk' : 'Examine'}</span>
          </button>
        )}

        {canTrade && onTrade && npcData && (
          <button
            type="button"
            onClick={() => onTrade(npcData)}
            className="inline-flex h-7 items-center gap-1 rounded-full bg-accent/18 px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <Store className="h-3 w-3" />
            <span>Trade</span>
          </button>
        )}

        {canInn && onInn && npcData && (
          <button
            type="button"
            onClick={() => onInn(npcData)}
            className="inline-flex h-7 items-center gap-1 rounded-full bg-tint-cyan/18 px-2.5 text-[11px] font-semibold text-tint-cyan transition-colors hover:bg-tint-cyan hover:text-on-accent cursor-pointer"
          >
            <BedDouble className="h-3 w-3" />
            <span>Room</span>
          </button>
        )}

        {onApproach && (
          <button
            type="button"
            onClick={onApproach}
            title="Walk over to them"
            className="inline-flex h-7 items-center gap-1 rounded-full bg-bg/65 px-2.5 text-[11px] font-medium text-dim transition-colors hover:bg-bg hover:text-ink cursor-pointer"
          >
            <Footprints className="h-3 w-3" />
            <span>Go</span>
          </button>
        )}

        {onInspect && (
          <button
            type="button"
            onClick={onInspect}
            title="Inspect character sheet"
            className="inline-flex h-7 items-center gap-1 rounded-full bg-bg/65 px-2.5 text-[11px] font-medium text-dim transition-colors hover:bg-bg hover:text-ink cursor-pointer"
          >
            <Eye className="h-3 w-3" />
            <span>Sheet</span>
          </button>
        )}

        {onLoot && !alive && resolveMortality(game, catalog, { isSpawnedCreature: isCreature }).lootable && (
          <button
            type="button"
            onClick={onLoot}
            title="Loot fallen body"
            className="inline-flex h-7 items-center gap-1 rounded-full bg-accent/18 px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent cursor-pointer"
          >
            <PackageOpen className="h-3 w-3" />
            <span>Loot</span>
          </button>
        )}

        {onEngage && alive && !isPartyMember && (
          <button
            type="button"
            onClick={onEngage}
            title="Engage in combat"
            className="inline-flex h-7 items-center gap-1 rounded-full bg-alert/15 px-2.5 text-[11px] font-semibold text-alert transition-colors hover:bg-alert hover:text-on-accent cursor-pointer"
          >
            <Swords className="h-3 w-3" />
            <span>Fight</span>
          </button>
        )}
      </div>
    </div>
  )
}
