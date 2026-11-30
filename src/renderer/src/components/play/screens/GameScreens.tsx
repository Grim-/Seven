import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GripHorizontal, Maximize2, Minimize2, RotateCcw, X } from 'lucide-react'
import { Classes, Progression } from '@shared/game/components'
import { showName } from '@shared/ids'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'
import type { MapToken } from '../../maps/TokenLayer'
import { useEscapeLayer } from '../../../lib/escape'
import { useLatest } from '../../../game/react/useLatest'
import { useViewPlace } from '../../../lib/viewPlace'
import { HudButton } from '../../../game/ui'
import { SheetPortrait } from '../../data/SheetPortrait'
import { cn } from '../../../lib/cn'
import { gameScreen, gameScreens, type GameScreen } from './registry'
import { useGameAct } from './useGameAct'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

interface SheetWinLayout {
  x: number | null
  y: number | null
  w: number
  h: number
  maximized: boolean
}

const DEFAULT_WIN: SheetWinLayout = {
  x: null,
  y: null,
  w: 1080,
  h: 680,
  maximized: false
}

export function GameMenu({ open, onOpen }: { open: string | null; onOpen: (id: string | null) => void }) {
  const latest = useLatest({ open, onOpen })
  const binds = useGameplaySettings((s) => s.settings.keybinds)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      const currentBinds = useGameplaySettings.getState().settings.keybinds
      const screen = gameScreens().find((s) => {
        const customBind = currentBinds[s.id]
        if (customBind && (customBind.code === e.code || customBind.display.toLowerCase() === e.key.toLowerCase())) return true
        return s.key === e.key.toLowerCase()
      })
      if (!screen) return
      e.preventDefault()
      latest.current.onOpen(latest.current.open === screen.id ? null : screen.id)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [latest])

  return (
    <div className="pointer-events-auto flex items-center gap-1">
      {gameScreens().map((s) => (
        <HudButton
          key={s.id}
          icon={s.icon}
          label={s.label}
          keyHint={binds[s.id]?.display ?? s.key.toUpperCase()}
          active={open === s.id}
          onClick={() => onOpen(open === s.id ? null : s.id)}
        />
      ))}
    </div>
  )
}

function MovableSheetFrame({
  storageKey,
  defaultSize,
  headerLeft,
  headerRight,
  onClose,
  children
}: {
  storageKey: string
  defaultSize: { w: number; h: number }
  headerLeft: ReactNode
  headerRight?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const fallback: SheetWinLayout = { ...DEFAULT_WIN, w: defaultSize.w, h: defaultSize.h }
  const [saved, setSaved] = useViewPlace<SheetWinLayout>(storageKey, fallback)
  const layout: SheetWinLayout = { ...fallback, ...saved }

  const hostRef = useRef<HTMLDivElement>(null)
  const winRef = useRef<HTMLDivElement>(null)
  const [liveRect, setLiveRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  // Resolve centered default coordinates on mount / viewport resize
  const [viewport, setViewport] = useState({ w: 1280, h: 760 })
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const sync = () => setViewport({ w: host.clientWidth || window.innerWidth, h: host.clientHeight || window.innerHeight })
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(host)
    return () => ro.disconnect()
  }, [])

  const clampedW = Math.min(Math.max(660, layout.w), Math.max(660, viewport.w - 24))
  const clampedH = Math.min(Math.max(420, layout.h), Math.max(420, viewport.h - 24))
  const defaultX = Math.max(12, Math.round((viewport.w - clampedW) / 2))
  const defaultY = Math.max(12, Math.round((viewport.h - clampedH) / 2 - 24))

  const resolvedX = layout.x === null ? defaultX : Math.max(8, Math.min(Math.max(8, viewport.w - clampedW - 8), layout.x))
  const resolvedY = layout.y === null ? defaultY : Math.max(8, Math.min(Math.max(8, viewport.h - 48), layout.y))

  const activeRect = layout.maximized
    ? { x: 16, y: 12, w: Math.max(660, viewport.w - 32), h: Math.max(420, viewport.h - 24) }
    : (liveRect ?? { x: resolvedX, y: resolvedY, w: clampedW, h: clampedH })

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, nav, input, select')) return
    if (layout.maximized) return
    e.preventDefault()
    const host = hostRef.current
    if (!host) return
    const startX = e.clientX
    const startY = e.clientY
    const originX = activeRect.x
    const originY = activeRect.y
    const curW = activeRect.w
    const curH = activeRect.h
    let finalX = originX
    let finalY = originY
    let moved = false
    setDragging(true)

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      const maxX = Math.max(8, host.clientWidth - curW - 8)
      const maxY = Math.max(8, host.clientHeight - 48)
      finalX = Math.max(8, Math.min(maxX, originX + dx))
      finalY = Math.max(8, Math.min(maxY, originY + dy))
      setLiveRect({ x: finalX, y: finalY, w: curW, h: curH })
    }

    const onUp = () => {
      setDragging(false)
      setLiveRect(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (moved) setSaved({ ...layout, x: Math.round(finalX), y: Math.round(finalY) })
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || layout.maximized) return
    e.preventDefault()
    e.stopPropagation()
    const host = hostRef.current
    if (!host) return
    const startX = e.clientX
    const startY = e.clientY
    const originX = activeRect.x
    const originY = activeRect.y
    const originW = activeRect.w
    const originH = activeRect.h
    let finalW = originW
    let finalH = originH

    const onMove = (ev: PointerEvent) => {
      const maxW = Math.max(660, host.clientWidth - originX - 8)
      const maxH = Math.max(420, host.clientHeight - originY - 8)
      finalW = Math.max(660, Math.min(maxW, originW + (ev.clientX - startX)))
      finalH = Math.max(420, Math.min(maxH, originH + (ev.clientY - startY)))
      setLiveRect({ x: originX, y: originY, w: finalW, h: finalH })
    }

    const onUp = () => {
      setLiveRect(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setSaved({ ...layout, x: Math.round(originX), y: Math.round(originY), w: Math.round(finalW), h: Math.round(finalH) })
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0 z-50 overflow-hidden">
      <div
        ref={winRef}
        style={{
          left: activeRect.x,
          top: activeRect.y,
          width: activeRect.w,
          height: activeRect.h
        }}
        className={cn(
          'pointer-events-auto absolute flex flex-col overflow-hidden border tone-panel-95 font-ui shadow-[0_24px_70px_color-mix(in_srgb,var(--color-shade)_90%,transparent)] backdrop-blur-[var(--panel-blur)]',
          dragging ? 'border-accent' : 'border-line/75'
        )}
      >
        <header
          onPointerDown={startDrag}
          onDoubleClick={() => setSaved({ ...layout, maximized: !layout.maximized })}
          title={layout.maximized ? 'Double-click to restore size' : 'Drag header to move window · double-click to maximize'}
          className={cn(
            'flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line/55 tone-well-85 px-3 select-none',
            layout.maximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-faint" />
            {headerLeft}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {headerRight}
            <button
              type="button"
              onClick={() => setSaved(fallback)}
              title="Reset window position & size"
              className="flex h-7 w-7 items-center justify-center border border-line/45 tone-panel-70 text-dim hover:border-line hover:text-ink cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSaved({ ...layout, maximized: !layout.maximized })}
              title={layout.maximized ? 'Restore size' : 'Maximize'}
              className="flex h-7 w-7 items-center justify-center border border-line/45 tone-panel-70 text-dim hover:border-line hover:text-ink cursor-pointer"
            >
              {layout.maximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close [Esc]"
              className="flex h-7 w-7 items-center justify-center border border-line/45 tone-panel-70 text-dim hover:border-alert hover:text-alert cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
          {children}
        </div>

        {/* BOTTOM-RIGHT RESIZE HANDLE */}
        {!layout.maximized && (
          <div
            onPointerDown={startResize}
            title="Drag corner to resize"
            className="absolute bottom-0 right-0 z-10 h-4 w-4 cursor-nwse-resize"
            style={{
              background: 'linear-gradient(135deg, transparent 50%, color-mix(in srgb, var(--color-accent) 60%, transparent) 50%)'
            }}
          />
        )}
      </div>
    </div>
  )
}

function ScreenWindow({
  screen,
  visitor,
  party,
  catalog,
  onOpen,
  onSheet,
  onAim
}: {
  screen: GameScreen
  visitor: PlaceVisitor
  party: PlaceVisitor[]
  catalog: Catalog
  onOpen: (id: string | null) => void
  onSheet: (sheet: string) => void
  onAim?: (aim: { uid: string; label: string } | null) => void
}) {
  const { shown, act } = useGameAct(visitor.sheet, visitor.game!, catalog)
  const entity = useMemo(() => GameEntity.fromRecord(shown, catalog), [shown, catalog])
  const tabs = gameScreens()
  const level = entity.comp(Progression)?.level ?? null
  const clsText =
    entity
      .comp(Classes)
      ?.held.filter((c) => c.isActive())
      .map((c) => c.title || c.id)
      .filter(Boolean)
      .join(' / ') ?? ''
  const subtitle = [level ? `Level ${level}` : '', clsText, visitor.faction || ''].filter(Boolean).join(' · ')

  return (
    <MovableSheetFrame
      storageKey="play.gameSheet.window"
      defaultSize={{ w: 1120, h: 680 }}
      onClose={() => onOpen(null)}
      headerLeft={
        <>
          <div className="h-8 w-8 shrink-0 overflow-hidden border border-accent/60 tone-panel-80">
            <SheetPortrait image={visitor.image ?? null} className="h-full w-full object-cover" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[13.5px] font-bold leading-tight text-ink">
              {showName(visitor.name)}
            </span>
            {subtitle && <span className="truncate text-[10px] text-dim">{subtitle}</span>}
          </div>

          {party.length > 1 && (
            <div className="ml-2 flex items-center gap-1 border-l border-line/45 pl-2.5">
              {party.map((p) => {
                const active = p.sheet === visitor.sheet
                return (
                  <button
                    key={p.sheet}
                    type="button"
                    onClick={() => onSheet(p.sheet)}
                    title={showName(p.name)}
                    className={cn(
                      'flex items-center gap-1.5 border px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent/15 text-ink'
                        : 'border-line/40 tone-panel-60 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    <SheetPortrait image={p.image ?? null} className="h-3.5 w-3.5 shrink-0 border border-line/40" />
                    <span className="max-w-[76px] truncate">{showName(p.name)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </>
      }
      headerRight={
        <nav className="mr-1 flex items-center gap-1">
          {tabs.map((t) => {
            const active = t.id === screen.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpen(t.id)}
                className={cn(
                  'flex h-7 items-center gap-1.5 border px-2.5 font-label text-[10px] font-bold caps-5 transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent/20 text-accent'
                    : 'border-line/45 tone-panel-70 text-dim hover:border-line hover:text-ink'
                )}
              >
                <span className="[&_svg]:h-3.5 [&_svg]:w-3.5">{t.icon}</span>
                <span>{t.label}</span>
                <span className="font-data text-[9px] text-faint">[{t.key.toUpperCase()}]</span>
              </button>
            )
          })}
        </nav>
      }
    >
      <screen.Screen
        entity={entity}
        catalog={catalog}
        visitor={visitor}
        act={act}
        onClose={() => onOpen(null)}
        onAim={onAim}
      />
    </MovableSheetFrame>
  )
}

function PlainInspectWindow({
  visitor,
  onClose
}: {
  visitor: PlaceVisitor
  onClose: () => void
}) {
  return (
    <MovableSheetFrame
      storageKey="play.gameSheet.plainWindow"
      defaultSize={{ w: 660, h: 420 }}
      onClose={onClose}
      headerLeft={
        <>
          <div className="h-8 w-8 shrink-0 overflow-hidden border border-accent/50">
            <SheetPortrait image={visitor.image ?? null} className="h-full w-full object-cover" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[13.5px] font-bold text-ink">{showName(visitor.name)}</span>
            {visitor.faction && <span className="font-label text-[9.5px] caps-5 text-dim">{visitor.faction}</span>}
          </div>
        </>
      }
    >
      <div className="p-2 text-[12.5px] leading-relaxed text-dim">
        This character has not joined the Game tab yet, so no Game stats, equipment, inventory, or abilities are attached.
      </div>
    </MovableSheetFrame>
  )
}

export function GameScreens({
  open,
  sheet,
  partyIds,
  tokens,
  catalog,
  onOpen,
  onSheet,
  onAim
}: {
  open: string | null
  sheet: string | null
  partyIds?: string[]
  tokens: MapToken[]
  catalog: Catalog
  onOpen: (id: string | null) => void
  onSheet: (sheet: string) => void
  onAim?: (aim: { uid: string; label: string } | null) => void
}) {
  const partySet = new Set(partyIds?.length ? partyIds : (sheet ? [sheet] : []))
  const party = tokens.flatMap((t) =>
    t.visitor.source !== 'creature' && partySet.has(t.visitor.sheet) && t.visitor.game ? [t.visitor] : []
  )
  const inspected = sheet
    ? (tokens.find((t) => t.visitor.sheet === sheet || t.visitor.token === sheet)?.visitor ?? null)
    : null
  const visitor = inspected ?? party[0] ?? null
  const screen = open ? gameScreen(open) : null
  useEscapeLayer(!!screen && !!visitor, () => onOpen(null))
  if (!screen || !visitor) return null
  if (!visitor.game) {
    return <PlainInspectWindow visitor={visitor} onClose={() => onOpen(null)} />
  }
  const showPartyRail = party.some((p) => p.sheet === visitor.sheet) ? party : [visitor]
  return (
    <ScreenWindow
      key={visitor.sheet}
      screen={screen}
      visitor={visitor}
      party={showPartyRail}
      catalog={catalog}
      onOpen={onOpen}
      onSheet={onSheet}
      onAim={onAim}
    />
  )
}
