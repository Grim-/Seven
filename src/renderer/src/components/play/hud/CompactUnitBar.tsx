import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Eye,
  Footprints,
  GripVertical,
  Lock,
  MessageSquare,
  RotateCcw,
  Shield,
  Swords,
  Unlock,
  X
} from 'lucide-react'
import { Buffs, resourcesOf, type Buff, type ResourceView } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import { SheetPortrait } from '../../data/SheetPortrait'
import { openMenu, type MenuItem } from '../../ui'
import { hideTip, showTip } from '../../ui/TooltipHost'
import { cn } from '../../../lib/cn'
import { useViewPlace } from '../../../lib/viewPlace'
import { buffMeta } from '../screens/gameMeta'
import { buffTip } from '../screens/itemTip'
import { gameTime } from '../../game/character/panels/time'
import type { UnitCardData } from './UnitCardStack'

interface FloatingPlateState {
  x: number
  y: number
  locked: boolean
}

/**
 * Independently movable, lockable, viewport-clamped HUD plate.
 * Persists screen coordinates and lock state via `useViewPlace`.
 */
export function FloatingHudPlate({
  storageKey,
  title,
  defaultPos,
  onClear,
  className,
  children
}: {
  storageKey: string
  title: string
  defaultPos: { x: number; y: number }
  onClear?: () => void
  className?: string
  children: ReactNode
}) {
  const fallback: FloatingPlateState = { x: defaultPos.x, y: defaultPos.y, locked: false }
  const [saved, setSaved] = useViewPlace<FloatingPlateState>(storageKey, fallback)
  const state: FloatingPlateState = { ...fallback, ...saved }

  const rootRef = useRef<HTMLDivElement>(null)
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const el = rootRef.current
    const parent = el?.parentElement
    if (!el || !parent) return
    const clamp = () => {
      const maxX = Math.max(8, parent.clientWidth - el.offsetWidth - 8)
      const maxY = Math.max(8, parent.clientHeight - el.offsetHeight - 8)
      const nx = Math.max(8, Math.min(maxX, state.x))
      const ny = Math.max(8, Math.min(maxY, state.y))
      if (nx !== state.x || ny !== state.y) setSaved({ ...state, x: nx, y: ny })
    }
    clamp()
    const ro = new ResizeObserver(clamp)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [state, setSaved])

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (state.locked || e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    e.stopPropagation()
    const el = rootRef.current
    const parent = el?.parentElement
    if (!el || !parent) return

    const parentRect = parent.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const originX = elRect.left - parentRect.left
    const originY = elRect.top - parentRect.top
    let finalX = originX
    let finalY = originY
    let moved = false

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      const maxX = Math.max(8, parent.clientWidth - el.offsetWidth - 8)
      const maxY = Math.max(8, parent.clientHeight - el.offsetHeight - 8)
      finalX = Math.max(8, Math.min(maxX, originX + dx))
      finalY = Math.max(8, Math.min(maxY, originY + dy))
      setLivePos({ x: finalX, y: finalY })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setLivePos(null)
      if (moved) setSaved({ ...state, x: Math.round(finalX), y: Math.round(finalY) })
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const pos = livePos ?? { x: state.x, y: state.y }

  const handleGripMenu = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openMenu(e, `${title} Panel`, [
      {
        label: state.locked ? 'Unlock Position' : 'Lock Position',
        icon: state.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
        onSelect: () => setSaved({ ...state, locked: !state.locked })
      },
      {
        label: 'Reset Position',
        icon: <RotateCcw className="h-3.5 w-3.5" />,
        onSelect: () => setSaved(fallback)
      }
    ])
  }

  return (
    <div
      ref={rootRef}
      data-canvas-ui
      style={{ left: pos.x, top: pos.y }}
      className={cn(
        'pointer-events-auto absolute z-25 flex flex-col border tone-panel-95 font-ui shadow-panel backdrop-blur-[var(--panel-blur)] select-none',
        livePos ? 'border-accent' : 'border-line/70',
        className
      )}
    >
      <div
        onPointerDown={startDrag}
        onContextMenu={handleGripMenu}
        title={state.locked ? `${title} locked — click lock icon to move` : `Drag to move ${title} · right-click to reset`}
        className={cn(
          'flex h-[18px] items-center justify-between gap-2 border-b border-line/40 tone-well-85 px-1.5',
          state.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        )}
      >
        <div className="flex items-center gap-1">
          <GripVertical className="h-2.5 w-2.5 text-faint" />
          <span className="font-label text-[8px] font-bold caps-10 text-faint">{title}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSaved({ ...state, locked: !state.locked })}
            title={state.locked ? `Unlock ${title}` : `Lock ${title}`}
            className={cn(
              'flex h-3.5 w-4 items-center justify-center cursor-pointer',
              state.locked ? 'text-accent' : 'text-faint hover:text-ink'
            )}
          >
            {state.locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
          </button>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              title="Clear target [Esc]"
              className="flex h-3.5 w-4 items-center justify-center text-faint hover:text-ink cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}

function liveEntityVitals(record: EntityRecord | null | undefined, catalog: Catalog | null): { buffs: Buff[]; resources: ResourceView[] } {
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

function UnitPlateRow({
  unit,
  game,
  catalog,
  side,
  onClick,
  onDoubleClick,
  onContextMenu
}: {
  unit: UnitCardData
  game?: EntityRecord | null
  catalog: Catalog | null
  side: 'party' | 'target'
  onClick?: () => void
  onDoubleClick?: () => void
  onContextMenu?: (e: MouseEvent) => void
}) {
  const isDead = unit.hp.cur <= 0
  const max = Math.max(1, unit.hp.max)
  const pct = Math.max(0, Math.min(100, Math.round((unit.hp.cur / max) * 100)))
  const barColor = isDead
    ? 'bg-line/40'
    : pct <= 25
      ? 'bg-alert'
      : pct <= 50
        ? 'bg-accent'
        : side === 'party'
          ? 'bg-ok'
          : 'bg-alert'
  const { buffs, resources } = liveEntityVitals(game, catalog)

  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      className={cn(
        'flex w-[236px] flex-col gap-1 border-b border-line/30 px-2 py-1.5 last:border-b-0 transition-colors',
        onClick && 'cursor-pointer hover:bg-ink/[0.03]',
        unit.isSelected && side === 'party' && 'bg-accent/[0.06]'
      )}
    >
      <div className="flex items-center gap-2">
        <div
          className={cn(
            'h-9 w-9 shrink-0 overflow-hidden border tone-well-85',
            isDead
              ? 'border-line/40 grayscale opacity-60'
              : side === 'target'
                ? 'border-alert/70'
                : unit.isPlayer
                  ? 'border-accent/80'
                  : 'border-line/60'
          )}
        >
          {unit.image ? (
            <SheetPortrait image={unit.image} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-ui text-[10px] font-bold text-dim">
              {unit.name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className={cn('truncate text-[11.5px] font-semibold leading-none', isDead ? 'text-faint line-through' : 'text-ink')}>
              {unit.name}
            </span>
            {unit.ac !== undefined && (
              <span className="flex shrink-0 items-center gap-0.5 font-data text-[9.5px] font-bold text-accent" title={`Armour Class ${unit.ac}`}>
                <Shield className="h-2.5 w-2.5" />
                <span>{Math.round(unit.ac)}</span>
              </span>
            )}
          </div>

          {/* HP BAR */}
          <div className="flex items-center gap-1.5" title={`Health: ${unit.hp.cur} / ${unit.hp.max}`}>
            <span className="w-5 shrink-0 font-label text-[8px] font-bold caps text-faint">HP</span>
            <div className="h-1.5 flex-1 overflow-hidden border border-line/40 tone-well-80">
              <div className={cn('h-full transition-all duration-300', barColor)} style={{ width: `${pct}%` }} />
            </div>
            <span
              className={cn(
                'w-10 shrink-0 text-right font-data text-[9.5px] font-bold tabular-nums leading-none',
                isDead || pct <= 25 ? 'text-alert' : 'text-ink'
              )}
            >
              {isDead ? 'DOWN' : `${unit.hp.cur}/${unit.hp.max}`}
            </span>
          </div>

          {/* SECONDARY RESOURCE BARS (MANA, STAMINA, CUSTOM RESOURCES) */}
          {resources.map((res) => {
            const cur = Math.round(res.current)
            const rMax = Math.round(res.max)
            const rPct = rMax > 0 ? Math.max(0, Math.min(100, Math.round((cur / rMax) * 100))) : 0
            const tone = resourceBarTone(res)
            const short = res.label.slice(0, 3).toUpperCase()
            return (
              <div key={res.stat} className="flex items-center gap-1.5" title={`${res.label}: ${cur} / ${rMax}`}>
                <span className={cn('w-5 shrink-0 font-label text-[8px] font-bold caps', tone.text)}>{short}</span>
                <div className="h-1 flex-1 overflow-hidden border border-line/30 tone-well-80">
                  <div className={cn('h-full transition-all duration-300', tone.bar)} style={{ width: `${rPct}%` }} />
                </div>
                <span className="w-10 shrink-0 text-right font-data text-[9px] font-semibold tabular-nums leading-none text-dim">
                  {cur}/{rMax}
                </span>
              </div>
            )
          })}

          {unit.subtitle && <span className="truncate pt-0.5 text-[9px] leading-none text-faint">{unit.subtitle}</span>}
        </div>
      </div>

      {/* FULL BUFF CHIPS WITH RICH HOVER TOOLTIPS (IDENTICAL ON PARTY & TARGET) */}
      {buffs.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {buffs.map((b) => {
            const meta = buffMeta(b, catalog)
            const tip = buffTip(b, catalog)
            return (
              <span
                key={b.uid}
                onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'bottom')}
                onMouseLeave={() => hideTip('component')}
                className="inline-flex items-center gap-1 border border-accent/40 bg-accent/10 px-1 py-px font-label text-[8px] font-bold caps text-accent"
              >
                <span className="max-w-[84px] truncate">{meta.label}</span>
                {b.stacks > 1 && <span className="font-data">×{b.stacks}</span>}
                {b.remaining !== Infinity && <span className="font-data text-dim">{gameTime(b.remaining)}</span>}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

export interface PartyPlateEntry {
  unit: UnitCardData
  game?: EntityRecord | null
}

export function MovablePartyHud({
  party,
  catalog,
  onSelect,
  onInspect
}: {
  party: PartyPlateEntry[]
  catalog: Catalog | null
  onSelect: (sheet: string) => void
  onInspect: (sheet: string) => void
}) {
  if (!party.length) return null
  return (
    <FloatingHudPlate storageKey="play.hud.partyPlate" title="Party" defaultPos={{ x: 12, y: 12 }}>
      {party.map(({ unit, game }) => (
        <UnitPlateRow
          key={unit.id}
          unit={unit}
          game={game}
          catalog={catalog}
          side="party"
          onClick={() => unit.sheet && onSelect(unit.sheet)}
          onDoubleClick={() => unit.sheet && onInspect(unit.sheet)}
          onContextMenu={(e) => {
            if (!unit.sheet) return
            e.preventDefault()
            e.stopPropagation()
            openMenu(e, unit.name, [
              { label: 'Open Character Sheet', icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => onInspect(unit.sheet!) }
            ])
          }}
        />
      ))}
    </FloatingHudPlate>
  )
}

export function MovableTargetHud({
  target,
  game,
  catalog,
  onClear,
  onTalk,
  onApproach,
  onInspect,
  onEngage
}: {
  target: UnitCardData | null
  game?: EntityRecord | null
  catalog: Catalog | null
  onClear: () => void
  onTalk?: () => void
  onApproach?: () => void
  onInspect?: () => void
  onEngage?: () => void
}) {
  if (!target) return null

  const openTargetMenu = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const items: MenuItem[] = [
      ...(onTalk ? [{ label: 'Talk', icon: <MessageSquare className="h-3.5 w-3.5" />, onSelect: onTalk }] : []),
      ...(onApproach ? [{ label: 'Approach', icon: <Footprints className="h-3.5 w-3.5" />, onSelect: onApproach }] : []),
      ...(onInspect ? [{ label: 'Inspect Character Sheet', icon: <Eye className="h-3.5 w-3.5" />, onSelect: onInspect }] : []),
      ...(onEngage ? [{ label: 'Engage in Combat', icon: <Swords className="h-3.5 w-3.5" />, danger: true, onSelect: onEngage }] : []),
      { separator: true, label: '' },
      { label: 'Clear Target', icon: <X className="h-3.5 w-3.5" />, onSelect: onClear }
    ]
    openMenu(e, target.name, items)
  }

  return (
    <FloatingHudPlate
      storageKey="play.hud.targetPlate"
      title={target.faction || 'Target'}
      defaultPos={{ x: 260, y: 12 }}
      onClear={onClear}
      className="border-alert/55"
    >
      <UnitPlateRow
        unit={target}
        game={game}
        catalog={catalog}
        side="target"
        onClick={onInspect}
        onContextMenu={openTargetMenu}
      />
    </FloatingHudPlate>
  )
}
