import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Ungroup,
  X
} from 'lucide-react'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'
import { showName } from '@shared/ids'
import type { MapToken } from '../../maps/TokenLayer'
import { useEscapeLayer } from '../../../lib/escape'
import { useLatest } from '../../../game/react/useLatest'
import { openMenu, Popover, type MenuItem } from '../../ui'
import { SheetPortrait } from '../../data/SheetPortrait'
import { cn } from '../../../lib/cn'
import { gameScreen, gameScreens, type GameScreen } from './registry'
import { useGameAct } from './useGameAct'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'
import { usePlayWindows, type PlayPanelGeometry, type PlayPanelSnap } from './playWindowsStore'

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

const SNAP_EDGE_PX = 38

/**
 * Corner dock menu for opening/toggling independent Play Panels.
 * Automatically evaluates each screen's `when(entity, catalog)` predicate so conditional tabs
 * only appear for characters where they apply, and renders live badges (such as pending Class Awakenings).
 */
export function GameMenu({
  open,
  onOpen,
  entity,
  catalog
}: {
  open: string | null
  onOpen: (id: string | null) => void
  entity?: GameEntity | null
  catalog?: Catalog | null
}) {
  const openIds = usePlayWindows((s) => s.openIds)
  const toggleWindow = usePlayWindows((s) => s.toggleWindow)
  const visibleScreens = useMemo(() => gameScreens(entity, catalog), [entity, catalog])
  const latest = useLatest({ open, onOpen, visibleScreens, toggleWindow })
  const binds = useGameplaySettings((s) => s.settings.keybinds)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      const currentBinds = useGameplaySettings.getState().settings.keybinds
      const screen = latest.current.visibleScreens.find((s) => {
        const customBind = currentBinds[s.id]
        if (customBind && (customBind.code === e.code || customBind.display.toLowerCase() === e.key.toLowerCase())) return true
        return s.key === e.key.toLowerCase()
      })
      if (!screen) return
      e.preventDefault()
      latest.current.toggleWindow(screen.id, screen.defaultSize)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [latest])

  return (
    <div className="pointer-events-auto flex items-center gap-1.5">
      {visibleScreens.map((s) => {
        const isOpen = openIds.includes(s.id)
        const badge = entity && catalog && s.badge ? s.badge(entity, catalog) : null
        const keyLabel = binds[s.id]?.display ?? s.key.toUpperCase()
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => toggleWindow(s.id, s.defaultSize)}
            title={`${s.label} [${keyLabel}]`}
            className={cn(
              'shell-slate relative flex h-9 w-9 items-center justify-center p-0 shadow-lg transition-all duration-150 cursor-pointer [&_svg]:h-4 [&_svg]:w-4',
              isOpen
                ? 'border-l-2 border-l-accent text-accent -translate-y-0.5 shadow-[0_8px_22px_color-mix(in_srgb,var(--color-accent)_26%,transparent)]'
                : 'text-dim hover:-translate-y-0.5 hover:text-ink'
            )}
          >
            {s.icon}
            {badge !== null && badge !== undefined && badge !== 0 && (
              <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center bg-accent px-1 font-data text-[9px] font-extrabold text-on-accent shadow-md animate-pulse">
                {badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function snapRectFor(zone: PlayPanelSnap, viewport: { w: number; h: number }): { x: number; y: number; w: number; h: number } | null {
  if (!zone) return null
  const pad = 12
  const top = 12
  const bottom = 104
  const h = Math.max(360, viewport.h - top - bottom)
  const halfW = Math.max(360, Math.floor((viewport.w - pad * 3) / 2))
  if (zone === 'left') return { x: pad, y: top, w: halfW, h }
  return { x: viewport.w - halfW - pad, y: top, w: halfW, h }
}

interface FloatingPanelProps {
  screen: GameScreen
  stackMembers: GameScreen[]
  layout: PlayPanelGeometry
  viewport: { w: number; h: number }
  cascadeIndex: number
  zIndex: number
  stackHighlight: boolean
  visitor: PlaceVisitor
  party: PlaceVisitor[]
  entity: GameEntity
  catalog: Catalog
  act: ReturnType<typeof useGameAct>['act']
  onSheet: (sheet: string) => void
  onAim?: (aim: { uid: string; label: string } | null) => void
  onFocus: () => void
  onClose: () => void
  onDragHoverHeader: (draggedId: string, clientX: number, clientY: number) => void
  onDragEndHeader: (draggedId: string, clientX: number, clientY: number) => boolean
  onSnapPreview: (zone: PlayPanelSnap) => void
}

function FloatingPlayPanel({
  screen,
  stackMembers,
  layout,
  viewport,
  cascadeIndex,
  zIndex,
  stackHighlight,
  visitor,
  party,
  entity,
  catalog,
  act,
  onSheet,
  onAim,
  onFocus,
  onClose,
  onDragHoverHeader,
  onDragEndHeader,
  onSnapPreview
}: FloatingPanelProps) {
  const updateLayout = usePlayWindows((s) => s.updateLayout)
  const resetLayout = usePlayWindows((s) => s.resetLayout)
  const setStackActive = usePlayWindows((s) => s.setStackActive)
  const popOutOfStack = usePlayWindows((s) => s.popOutOfStack)

  const defaultSize = screen.defaultSize ?? { w: 680, h: 540 }
  const [liveRect, setLiveRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [interacting, setInteracting] = useState(false)
  const [hovered, setHovered] = useState(false)

  const hasStack = stackMembers.length > 1
  const stackIdx = Math.max(0, stackMembers.findIndex((m) => m.id === screen.id))
  const collapsed = Boolean(layout.collapsed)

  const snappedRect = !collapsed ? snapRectFor(layout.snapped ?? null, viewport) : null
  const clampedW = Math.min(Math.max(320, layout.w || defaultSize.w), Math.max(320, viewport.w - 24))
  const clampedH = Math.min(Math.max(280, layout.h || defaultSize.h), Math.max(280, viewport.h - 48))

  // Clean staggered default positions so opening Equipment + Inventory puts them side-by-side naturally!
  const defaultX = Math.max(
    14,
    Math.min(
      Math.max(14, viewport.w - clampedW - 14),
      Math.round((viewport.w - clampedW) / 2) + (cascadeIndex === 0 ? -90 : cascadeIndex === 1 ? 120 : cascadeIndex * 36)
    )
  )
  const defaultY = Math.max(14, Math.min(Math.max(14, viewport.h - clampedH - 96), 44 + cascadeIndex * 24))

  const baseRect = snappedRect ?? {
    x: layout.x === null ? defaultX : Math.max(8, Math.min(Math.max(8, viewport.w - clampedW - 8), layout.x)),
    y: layout.y === null ? defaultY : Math.max(8, Math.min(Math.max(8, viewport.h - 44), layout.y)),
    w: clampedW,
    h: clampedH
  }

  const activeRect = liveRect ?? baseRect

  const stepStack = (delta: number) => {
    if (!hasStack || !layout.stackId) return
    const next = stackMembers[(stackIdx + delta + stackMembers.length) % stackMembers.length]
    if (next) setStackActive(layout.stackId, next.id)
  }

  const applySnap = (zone: PlayPanelSnap) => {
    if (!zone) {
      updateLayout(
        screen.id,
        {
          snapped: null,
          ...(layout.restoreSize ? { w: layout.restoreSize.w, h: layout.restoreSize.h, restoreSize: null } : {})
        },
        defaultSize
      )
      return
    }
    const r = snapRectFor(zone, viewport)
    if (!r) return
    updateLayout(
      screen.id,
      {
        snapped: zone,
        collapsed: false,
        restoreSize: layout.snapped ? layout.restoreSize : { w: baseRect.w, h: baseRect.h },
        x: r.x,
        y: r.y
      },
      defaultSize
    )
  }

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, [role="button"], a, input, select')) return
    onFocus()

    // Shift+Click on stacked header pops this tab cleanly out of the stack!
    if (e.shiftKey && hasStack) {
      e.preventDefault()
      popOutOfStack(screen.id, { x: activeRect.x + 32, y: activeRect.y + 32 })
      return
    }

    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const originX = activeRect.x
    const originY = activeRect.y
    const dragW = layout.snapped && layout.restoreSize ? layout.restoreSize.w : activeRect.w
    const dragH = layout.snapped && layout.restoreSize ? layout.restoreSize.h : activeRect.h
    let finalX = originX
    let finalY = originY
    let moved = false
    let pendingSnap: PlayPanelSnap = null
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 4) return
      moved = true
      finalX = Math.max(8, Math.min(Math.max(8, viewport.w - dragW - 8), originX + dx))
      finalY = Math.max(8, Math.min(Math.max(8, viewport.h - 44), originY + dy))
      setLiveRect({ x: finalX, y: finalY, w: dragW, h: dragH })

      if (!collapsed && ev.clientX <= SNAP_EDGE_PX) pendingSnap = 'left'
      else if (!collapsed && ev.clientX >= window.innerWidth - SNAP_EDGE_PX) pendingSnap = 'right'
      else pendingSnap = null
      onSnapPreview(pendingSnap)
      onDragHoverHeader(screen.id, ev.clientX, ev.clientY)
    }

    const onUp = (ev: PointerEvent) => {
      setInteracting(false)
      setLiveRect(null)
      onSnapPreview(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (!moved) return

      // Check drop-to-stack onto another open panel header first
      if (onDragEndHeader(screen.id, ev.clientX, ev.clientY)) return

      if (pendingSnap) {
        applySnap(pendingSnap)
      } else {
        updateLayout(
          screen.id,
          {
            x: Math.round(finalX),
            y: Math.round(finalY),
            snapped: null,
            ...(layout.snapped && layout.restoreSize ? { w: layout.restoreSize.w, h: layout.restoreSize.h, restoreSize: null } : {})
          },
          defaultSize
        )
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || collapsed) return
    e.preventDefault()
    e.stopPropagation()
    onFocus()
    const startX = e.clientX
    const startY = e.clientY
    const originX = activeRect.x
    const originY = activeRect.y
    const originW = activeRect.w
    const originH = activeRect.h
    let finalW = originW
    let finalH = originH
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const maxW = Math.max(320, viewport.w - originX - 8)
      const maxH = Math.max(280, viewport.h - originY - 8)
      finalW = Math.max(320, Math.min(maxW, originW + (ev.clientX - startX)))
      finalH = Math.max(280, Math.min(maxH, originH + (ev.clientY - startY)))
      setLiveRect({ x: originX, y: originY, w: finalW, h: finalH })
    }

    const onUp = () => {
      setInteracting(false)
      setLiveRect(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      updateLayout(
        screen.id,
        {
          x: Math.round(originX),
          y: Math.round(originY),
          w: Math.round(finalW),
          h: Math.round(finalH),
          snapped: null,
          restoreSize: null
        },
        defaultSize
      )
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const panelMenuItems = (): MenuItem[] => [
    {
      label: layout.snapped === 'left' ? 'Unsnap from Left' : 'Snap Left Half',
      icon: <PanelLeft className="h-3.5 w-3.5" />,
      onSelect: () => applySnap(layout.snapped === 'left' ? null : 'left')
    },
    {
      label: layout.snapped === 'right' ? 'Unsnap from Right' : 'Snap Right Half',
      icon: <PanelRight className="h-3.5 w-3.5" />,
      onSelect: () => applySnap(layout.snapped === 'right' ? null : 'right')
    },
    ...(hasStack
      ? [
          {
            label: 'Pop Out of Stack (Shift+Click)',
            icon: <Ungroup className="h-3.5 w-3.5" />,
            onSelect: () => popOutOfStack(screen.id)
          }
        ]
      : []),
    {
      label: 'Reset Position & Size',
      icon: <RotateCcw className="h-3.5 w-3.5" />,
      onSelect: () => resetLayout(screen.id, defaultSize)
    }
  ]

  const collapsedIdle = collapsed && !hovered && !interacting && !stackHighlight
  const headerRef = useRef<HTMLElement>(null)
  const stepStackRef = useRef(stepStack)
  stepStackRef.current = stepStack

  useEffect(() => {
    const el = headerRef.current
    if (!el || !hasStack) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      stepStackRef.current(e.deltaY > 0 ? 1 : -1)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [hasStack])

  return (
    <div
      data-play-panel-id={screen.id}
      style={{
        left: activeRect.x,
        top: activeRect.y,
        width: collapsed ? Math.min(280, activeRect.w) : activeRect.w,
        height: collapsed ? 'auto' : activeRect.h,
        zIndex: interacting ? 90 : zIndex
      }}
      onMouseDown={onFocus}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-auto absolute select-none"
    >
      {/* PEEKING STACKED CARD EDGES BEHIND THE TOP CARD */}
      {hasStack && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-2 -top-1.5 z-0 h-2 border-x border-t border-line/40 bg-panel/75 transition-opacity',
            collapsedIdle ? 'opacity-30' : 'opacity-85'
          )}
        />
      )}

      {/* MAIN OBSIDIAN FOLIO CARD */}
      <div
        className={cn(
          'relative z-10 flex h-full w-full flex-col overflow-hidden border font-ui backdrop-blur-xl transition-all duration-200',
          collapsedIdle
            ? 'border-line/25 bg-bg/55 opacity-55 shadow-none'
            : stackHighlight
              ? 'border-accent bg-bg/95 shadow-[0_0_32px_color-mix(in_srgb,var(--color-accent)_40%,transparent)] ring-1 ring-accent'
              : interacting
                ? 'border-accent/80 bg-bg/95 shadow-[0_28px_80px_color-mix(in_srgb,var(--color-shade)_92%,transparent)]'
                : 'border-line/45 bg-bg/92 shadow-[0_24px_70px_color-mix(in_srgb,var(--color-shade)_90%,transparent)]'
        )}
      >
        {/* TOP ACCENT GLEAM */}
        {!collapsedIdle && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
        )}

        {/* DROP TO STACK INDICATOR */}
        {stackHighlight && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex h-10 items-center justify-center bg-accent/20 backdrop-blur-sm">
            <span className="border border-accent bg-accent px-2.5 py-0.5 font-label text-[10px] font-extrabold caps-8 text-on-accent shadow-md">
              DROP TO STACK
            </span>
          </div>
        )}

        {/* DRAGGABLE HEADER RAIL */}
        <header
          ref={headerRef}
          data-play-panel-header={screen.id}
          onPointerDown={startDrag}
          onContextMenu={(e) => {
            e.preventDefault()
            openMenu(e, screen.label, panelMenuItems())
          }}
          title={hasStack ? 'Drag to move · Scroll to flip stack · Shift+Click to pop out' : 'Drag to move · Drag to screen edge to snap · Drop on another panel header to stack'}
          className="relative z-10 flex h-10 shrink-0 items-center justify-between gap-2 px-3 cursor-grab active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => updateLayout(screen.id, { collapsed: !collapsed }, defaultSize)}
              title={collapsed ? 'Expand panel' : 'Collapse into pill'}
              className="flex h-5 w-5 shrink-0 items-center justify-center text-faint hover:text-ink transition-colors cursor-pointer"
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            <span className="shrink-0 text-accent [&_svg]:h-3.5 [&_svg]:w-3.5">{screen.icon}</span>
            <span className="truncate font-display text-[15px] font-bold tracking-tight text-ink">
              {screen.label}
            </span>

            {!collapsed && (
              <span className="hidden truncate text-[11px] italic text-faint sm:inline">
                · {showName(visitor.name)}
              </span>
            )}

            {/* COMPACT PARTY PORTRAIT SWITCHER PIPS */}
            {!collapsed && party.length > 1 && (
              <div className="ml-1 flex items-center gap-1 border-l border-line/30 pl-2">
                {party.map((p) => {
                  const active = p.sheet === visitor.sheet
                  return (
                    <button
                      key={p.sheet}
                      type="button"
                      onClick={() => onSheet(p.sheet)}
                      title={showName(p.name)}
                      className={cn(
                        'h-5 w-5 overflow-hidden transition-all cursor-pointer',
                        active ? 'ring-1 ring-accent opacity-100' : 'opacity-45 hover:opacity-95'
                      )}
                    >
                      <SheetPortrait image={p.image ?? null} className="h-full w-full object-cover object-top" />
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* STACK PAGER + VERTICAL POPOVER */}
            {hasStack && layout.stackId && (
              <div className="mr-1 flex items-center gap-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => stepStack(-1)}
                  title="Previous stacked panel"
                  className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <Popover
                  side="bottom"
                  align="end"
                  title="Stacked panels"
                  className="w-52 border border-line tone-panel-95 p-1.5 shadow-2xl"
                  trigger={
                    <span className="inline-flex h-5 items-center gap-1 px-1.5 font-data text-[10px] font-semibold text-accent hover:text-ink cursor-pointer">
                      <Layers className="h-3 w-3" />
                      <span>
                        {stackIdx + 1}/{stackMembers.length}
                      </span>
                    </span>
                  }
                >
                  {(close) => (
                    <div className="flex flex-col gap-0.5">
                      {stackMembers.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setStackActive(layout.stackId!, m.id)
                              close()
                            }}
                            className={cn(
                              'flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left text-[11.5px] transition-colors cursor-pointer',
                              m.id === screen.id ? 'bg-accent/15 font-semibold text-accent' : 'text-dim hover:text-ink'
                            )}
                          >
                            <span className="[&_svg]:h-3 [&_svg]:w-3">{m.icon}</span>
                            <span className="truncate">{m.label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              popOutOfStack(m.id)
                              close()
                            }}
                            title="Pop out of stack"
                            className="p-1 text-faint hover:text-accent cursor-pointer"
                          >
                            <Ungroup className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Popover>
                <button
                  type="button"
                  onClick={() => stepStack(1)}
                  title="Next stacked panel"
                  className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={(e) => openMenu(e, screen.label, panelMenuItems())}
              title="Snap / stack / layout options"
              className="flex h-6 w-6 items-center justify-center text-faint hover:text-ink transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close panel"
              className="flex h-6 w-6 items-center justify-center text-dim hover:text-alert transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* BODY (NORMAL FLEX FLOW — NEVER STUCK BEHIND HEADER) */}
        {!collapsed && (
          <>
            <div className="mx-3 h-px shrink-0 bg-gradient-to-r from-transparent via-line/45 to-transparent" />
            <div key={screen.id} className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 pt-3">
              <screen.Screen
                entity={entity}
                catalog={catalog}
                visitor={visitor}
                act={act}
                onClose={onClose}
                onAim={onAim}
              />
            </div>
          </>
        )}

        {/* RESIZE HANDLE */}
        {!collapsed && (
          <div
            onPointerDown={startResize}
            title="Drag corner to resize"
            className="absolute bottom-0 right-0 z-20 h-4 w-4 cursor-nwse-resize"
            style={{
              background: 'linear-gradient(135deg, transparent 55%, color-mix(in srgb, var(--color-accent) 55%, transparent) 55%)'
            }}
          />
        )}
      </div>
    </div>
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
  const openIds = usePlayWindows((s) => s.openIds)
  const layouts = usePlayWindows((s) => s.layouts)
  const stackActive = usePlayWindows((s) => s.stackActive)
  const openWindow = usePlayWindows((s) => s.openWindow)
  const closeWindow = usePlayWindows((s) => s.closeWindow)
  const focusWindow = usePlayWindows((s) => s.focusWindow)
  const stackOnto = usePlayWindows((s) => s.stackOnto)

  const hostRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState({ w: 1280, h: 760 })
  const [snapPreview, setSnapPreview] = useState<PlayPanelSnap>(null)
  const [stackTargetId, setStackTargetId] = useState<string | null>(null)

  // Sync legacy single-screen callers (e.g., Inspect button passing `open="character"`) into multi-window store
  useEffect(() => {
    if (!open) return
    const sc = gameScreen(open)
    if (sc) openWindow(sc.id, sc.defaultSize)
    onOpen(null)
  }, [open, openWindow, onOpen])

  const partySet = new Set(partyIds?.length ? partyIds : (sheet ? [sheet] : []))
  const party = tokens.flatMap((t) =>
    t.visitor.source !== 'creature' && partySet.has(t.visitor.sheet) && t.visitor.game ? [t.visitor] : []
  )
  const inspected = sheet
    ? (tokens.find((t) => t.visitor.sheet === sheet || t.visitor.token === sheet)?.visitor ?? null)
    : null
  const visitor = inspected ?? party[0] ?? null

  const { shown, act } = useGameAct(
    visitor?.sheet ?? '',
    visitor?.game ?? (null as unknown as NonNullable<PlaceVisitor['game']>),
    catalog
  )
  const entity = useMemo(() => (visitor?.game && shown ? GameEntity.fromRecord(shown, catalog) : null), [visitor?.game, shown, catalog])

  const hostMounted = Boolean(visitor && entity && openIds.length > 0)

  // Track viewport size for snapping & clamping whenever host mounts
  useEffect(() => {
    if (!hostMounted) return
    const host = hostRef.current
    if (!host) return
    const sync = () => setViewport({ w: host.clientWidth || window.innerWidth, h: host.clientHeight || window.innerHeight })
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(host)
    return () => ro.disconnect()
  }, [hostMounted])

  // Escape closes the frontmost open panel one by one
  useEscapeLayer(openIds.length > 0 && Boolean(visitor), () => {
    const top = openIds[openIds.length - 1]
    if (top) {
      closeWindow(top)
      if (openIds.length <= 1) onOpen(null)
    }
  })

  if (!visitor || !entity || openIds.length === 0) return null

  const showPartyRail = party.some((p) => p.sheet === visitor.sheet) ? party : [visitor]

  // Resolve visible panels (collapsing stacked siblings into their active visible tab!)
  const renderedStacks = new Set<string>()
  const visiblePanels: { screen: GameScreen; stackMembers: GameScreen[]; zOrder: number }[] = []

  openIds.forEach((id, zOrder) => {
    const sc = gameScreen(id)
    if (!sc) return
    if (sc.when && !sc.when(entity, catalog)) return
    const lay = layouts[id]
    const sid = lay?.stackId ?? null
    if (sid) {
      if (renderedStacks.has(sid)) return
      renderedStacks.add(sid)
      const members = openIds
        .filter((x) => layouts[x]?.stackId === sid)
        .map((x) => gameScreen(x))
        .filter((x): x is GameScreen => Boolean(x && (!x.when || x.when(entity, catalog))))
        .sort((a, b) => (layouts[a.id]?.stackOrder ?? 0) - (layouts[b.id]?.stackOrder ?? 0))
      if (!members.length) return
      const activeId = stackActive[sid]
      const activeSc = members.find((m) => m.id === activeId) ?? members[members.length - 1]
      const topZ = Math.max(...members.map((m) => openIds.indexOf(m.id)))
      visiblePanels.push({ screen: activeSc, stackMembers: members, zOrder: topZ })
    } else {
      visiblePanels.push({ screen: sc, stackMembers: [sc], zOrder })
    }
  })

  const findHeaderHit = (draggedId: string, clientX: number, clientY: number): string | null => {
    const headers = document.querySelectorAll<HTMLElement>('[data-play-panel-header]')
    for (const el of headers) {
      const targetId = el.dataset.playPanelHeader
      if (!targetId || targetId === draggedId) continue
      const r = el.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom + 14) {
        return targetId
      }
    }
    return null
  }

  const snapPreviewRect = snapRectFor(snapPreview, viewport)

  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0 z-50 overflow-hidden">
      {/* MAGNETIC EDGE SNAP PREVIEW GHOST */}
      {snapPreviewRect && (
        <div
          style={{
            left: snapPreviewRect.x,
            top: snapPreviewRect.y,
            width: snapPreviewRect.w,
            height: snapPreviewRect.h
          }}
          className="pointer-events-none absolute z-[85] flex items-center justify-center border-2 border-dashed border-accent bg-accent/10 backdrop-blur-[2px] transition-all duration-150"
        >
          <span className="border border-accent bg-bg/90 px-3 py-1 font-label text-[11px] font-bold caps-8 text-accent shadow-lg">
            {snapPreview === 'left' ? 'SNAP LEFT HALF' : 'SNAP RIGHT HALF'}
          </span>
        </div>
      )}

      {visiblePanels.map(({ screen, stackMembers, zOrder }, idx) => (
        <FloatingPlayPanel
          key={screen.id}
          screen={screen}
          stackMembers={stackMembers}
          layout={
            layouts[screen.id] ?? {
              x: null,
              y: null,
              w: screen.defaultSize?.w ?? 640,
              h: screen.defaultSize?.h ?? 540
            }
          }
          viewport={viewport}
          cascadeIndex={idx}
          zIndex={55 + zOrder}
          stackHighlight={stackTargetId === screen.id}
          visitor={visitor}
          party={showPartyRail}
          entity={entity}
          catalog={catalog}
          act={act}
          onSheet={onSheet}
          onAim={onAim}
          onFocus={() => focusWindow(screen.id)}
          onClose={() => {
            closeWindow(screen.id)
            if (openIds.length <= 1) onOpen(null)
          }}
          onDragHoverHeader={(draggedId, cx, cy) => {
            setStackTargetId(findHeaderHit(draggedId, cx, cy))
          }}
          onDragEndHeader={(draggedId, cx, cy) => {
            const hit = findHeaderHit(draggedId, cx, cy)
            setStackTargetId(null)
            if (!hit) return false
            stackOnto(draggedId, hit)
            return true
          }}
          onSnapPreview={setSnapPreview}
        />
      ))}
    </div>
  )
}
