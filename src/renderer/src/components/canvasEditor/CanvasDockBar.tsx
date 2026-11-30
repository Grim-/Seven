import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Lock,
  RotateCcw,
  Unlock
} from 'lucide-react'
import { cn } from '../../lib/cn'
import { useViewPlace } from '../../lib/viewPlace'
import { openMenu, type MenuItem } from '../ui/ContextMenu'
import type { ToolbarDock, ToolbarLayout } from './types'

const HOVER_CLOSE_DELAY_MS = 180

export interface CanvasDockBarProps {
  /** Persistence key for layout (`useViewPlace`). */
  storageKey: string
  /** Title shown in the bar's right-click menu. */
  title?: string
  /** Default docking position (`top`, `bottom`, `left`, `right`, or `free`). */
  defaultDock?: ToolbarDock
  /** Icon rendered inside the collapsed single-icon trigger button. */
  collapsedIcon: ReactNode
  /** Tooltip for the collapsed single-icon button. */
  collapsedTitle?: string
  /** Primary bar content (receives current `layout` + `vertical` orientation hint). */
  children: ReactNode | ((ctx: { layout: ToolbarLayout; vertical: boolean; updateLayout: (patch: Partial<ToolbarLayout>) => void }) => ReactNode)
  /** Optional extra controls rendered right before Lock/Collapse inside the chrome strip. */
  trailingControls?: ReactNode
  /** Omit the default right-hand Lock/Collapse chrome column when the bar renders those controls inline in its own slim rail. */
  hideChrome?: boolean
  /** Optional banner/status strip rendered above/below the bar (always visible even when collapsed). */
  statusBanner?: ReactNode
  /** Optional contextual options strip rendered adjacent to the expanded bar. */
  optionsBar?: ReactNode
  /** Optional attached popover/dropdown — keeping `dropdownOpen` true pins hover-reveal open. */
  dropdown?: ReactNode
  dropdownOpen?: boolean
  /** Extra items inserted at the top of the bar's right-click configuration menu. */
  extraMenuItems?: MenuItem[]
  /** Optional intercept for right-click (return true to consume, e.g. multi-stage tool step-back). */
  onContextMenuIntercept?: (e: React.MouseEvent<HTMLDivElement>) => boolean
  /** Optional callback whenever layout changes (e.g. syncing into `CanvasEditorStore`). */
  onLayoutChange?: (layout: ToolbarLayout) => void
  /** Optional class override on the outer positioned wrapper. */
  className?: string
  /** Optional class override on the expanded chrome container. */
  barClassName?: string
}

function defaultLayoutFor(dock: ToolbarDock): ToolbarLayout {
  return {
    x: 12,
    y: 12,
    dock,
    locked: false,
    collapsed: false
  }
}

/**
 * Reusable movable, dockable, lockable, hover-reveal floating Canvas Bar primitive.
 * Shared base for `CanvasToolbar` (Map/Atlas/3D/Image editors) and `CanvasActionBar` (Explore/Battle Play).
 */
export function CanvasDockBar({
  storageKey,
  title = 'Toolbar',
  defaultDock = 'top',
  collapsedIcon,
  collapsedTitle = 'Hover to expand',
  children,
  trailingControls,
  hideChrome = false,
  statusBanner,
  optionsBar,
  dropdown,
  dropdownOpen = false,
  extraMenuItems,
  onContextMenuIntercept,
  onLayoutChange,
  className,
  barClassName
}: CanvasDockBarProps) {
  const fallback = defaultLayoutFor(defaultDock)
  const [savedLayout, setSavedLayout] = useViewPlace<ToolbarLayout>(storageKey, fallback)
  const layout: ToolbarLayout = { ...fallback, ...savedLayout }

  const rootRef = useRef<HTMLDivElement>(null)
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null)
  const [hoverRevealed, setHoverRevealed] = useState(false)
  const leaveTimerRef = useRef<number | null>(null)

  const updateLayout = (patch: Partial<ToolbarLayout>) => {
    const next = { ...layout, ...patch }
    setSavedLayout(next)
    onLayoutChange?.(next)
  }

  // Clamp free-positioned bar inside parent container whenever parent resizes
  useEffect(() => {
    const el = rootRef.current
    const parent = el?.parentElement
    if (!el || !parent || layout.dock !== 'free') return
    const clamp = () => {
      const maxX = Math.max(8, parent.clientWidth - el.offsetWidth - 8)
      const maxY = Math.max(8, parent.clientHeight - el.offsetHeight - 8)
      const clampedX = Math.max(8, Math.min(maxX, layout.x))
      const clampedY = Math.max(8, Math.min(maxY, layout.y))
      if (clampedX !== layout.x || clampedY !== layout.y) {
        const next = { ...layout, x: clampedX, y: clampedY }
        setSavedLayout(next)
        onLayoutChange?.(next)
      }
    }
    clamp()
    const ro = new ResizeObserver(clamp)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [layout, setSavedLayout, onLayoutChange])

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current)
    }
  }, [])

  const clearLeaveTimer = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
    }
  }

  const handleSurfaceEnter = () => {
    clearLeaveTimer()
    if (layout.collapsed) setHoverRevealed(true)
  }

  const handleSurfaceLeave = () => {
    clearLeaveTimer()
    if (!layout.collapsed || dropdownOpen) return
    leaveTimerRef.current = window.setTimeout(() => {
      setHoverRevealed(false)
      leaveTimerRef.current = null
    }, HOVER_CLOSE_DELAY_MS)
  }

  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (layout.locked || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = rootRef.current
    const parent = el?.parentElement
    if (!el || !parent) return

    const parentRect = parent.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const startClientX = e.clientX
    const startClientY = e.clientY
    const originX = elRect.left - parentRect.left
    const originY = elRect.top - parentRect.top
    let dragging = false
    let finalX = originX
    let finalY = originY

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX
      const dy = ev.clientY - startClientY
      if (!dragging && Math.hypot(dx, dy) < 4) return
      dragging = true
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
      if (dragging) {
        updateLayout({ dock: 'free', x: Math.round(finalX), y: Math.round(finalY) })
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (onContextMenuIntercept?.(e)) return
    e.preventDefault()
    e.stopPropagation()

    const dockItems: MenuItem[] = [
      {
        label: 'Dock Top',
        icon: <ArrowUpToLine className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout({ dock: 'top', x: 0, y: 10 })
      },
      {
        label: 'Dock Bottom',
        icon: <ArrowDownToLine className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout({ dock: 'bottom', x: 0, y: 12 })
      },
      {
        label: 'Dock Left',
        icon: <ArrowLeftToLine className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout({ dock: 'left', x: 10, y: 0 })
      },
      {
        label: 'Dock Right',
        icon: <ArrowRightToLine className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout({ dock: 'right', x: 10, y: 0 })
      }
    ]

    openMenu(e, title, [
      ...(extraMenuItems?.length ? [...extraMenuItems, { separator: true, label: '' }] : []),
      {
        label: layout.locked ? `Unlock ${title} Position` : `Lock ${title} Position`,
        icon: layout.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout({ locked: !layout.locked })
      },
      {
        label: layout.collapsed ? `Pin ${title} Expanded` : 'Collapse to Icon (Hover Reveal)',
        icon: layout.collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />,
        onSelect: () => {
          setHoverRevealed(false)
          updateLayout({ collapsed: !layout.collapsed })
        }
      },
      {
        label: 'Dock Position',
        children: dockItems
      },
      { separator: true, label: '' },
      {
        label: `Reset ${title} Position`,
        icon: <RotateCcw className="h-3.5 w-3.5" />,
        onSelect: () => updateLayout(defaultLayoutFor(defaultDock))
      }
    ])
  }

  const isExpanded = !layout.collapsed || hoverRevealed || dropdownOpen
  const vertical = layout.dock === 'left' || layout.dock === 'right'
  const dockBottom = layout.dock === 'bottom'

  const positionStyle: React.CSSProperties =
    livePos !== null
      ? { left: livePos.x, top: livePos.y }
      : layout.dock === 'free'
        ? { left: layout.x, top: layout.y }
        : layout.dock === 'bottom'
          ? { left: '50%', bottom: 10, transform: 'translateX(-50%)' }
          : layout.dock === 'left'
            ? { left: 10, top: '50%', transform: 'translateY(-50%)' }
            : layout.dock === 'right'
              ? { right: 10, top: '50%', transform: 'translateY(-50%)' }
              : { left: '50%', top: 10, transform: 'translateX(-50%)' }

  const resolvedChildren =
    typeof children === 'function' ? children({ layout, vertical, updateLayout }) : children

  const attachedPanels = (
    <>
      {statusBanner}
      {isExpanded && optionsBar && (
        <div className="pointer-events-auto border border-line/60 tone-panel-95 px-2 py-1 shadow-panel">
          {optionsBar}
        </div>
      )}
      {dropdownOpen && dropdown && (
        <div className="pointer-events-auto border border-accent/60 border-l-2 border-l-accent tone-sidebar-95 shadow-panel backdrop-blur-[var(--panel-blur)]">
          {dropdown}
        </div>
      )}
    </>
  )

  return (
    <div
      ref={rootRef}
      data-canvas-ui
      style={positionStyle}
      onPointerEnter={handleSurfaceEnter}
      onPointerLeave={handleSurfaceLeave}
      onContextMenu={handleContextMenu}
      className={cn(
        'pointer-events-none absolute z-30 flex gap-1.5 font-ui select-none',
        vertical ? (layout.dock === 'right' ? 'flex-row-reverse items-center' : 'flex-row items-center') : 'flex-col items-center',
        className
      )}
    >
      {/* When docked at bottom, open popovers/options ABOVE the bar so they stay in view */}
      {dockBottom && attachedPanels}

      {!isExpanded ? (
        <button
          type="button"
          title={collapsedTitle}
          onClick={() => setHoverRevealed(true)}
          className="pointer-events-auto flex h-9 w-9 items-center justify-center border border-accent/60 tone-panel-95 text-accent shadow-panel transition-colors hover:bg-accent/15 cursor-pointer"
        >
          {collapsedIcon}
        </button>
      ) : (
        <div
          className={cn(
            'pointer-events-auto flex border border-line/70 tone-panel-95 shadow-panel backdrop-blur-[var(--panel-blur)]',
            vertical ? 'flex-col items-stretch' : 'flex-row items-stretch',
            barClassName
          )}
        >
          {/* DRAG GRIP HANDLE */}
          <button
            type="button"
            disabled={layout.locked}
            onPointerDown={handleGripPointerDown}
            title={layout.locked ? `${title} locked (unlock to move)` : `Drag to reposition ${title.toLowerCase()} · right-click to dock or configure`}
            className={cn(
              'flex shrink-0 items-center justify-center text-faint transition-colors',
              vertical ? 'h-5 w-full border-b border-line/35' : 'w-5 border-r border-line/35',
              layout.locked ? 'opacity-40 cursor-not-allowed' : 'hover:text-ink cursor-grab active:cursor-grabbing'
            )}
          >
            <GripVertical className={cn('h-3.5 w-3.5', vertical && 'rotate-90')} />
          </button>

          {/* BAR BODY */}
          {resolvedChildren}

          {/* TRAILING CONTROLS + LOCK & COLLAPSE CHROME */}
          {!hideChrome && (
            <div
              className={cn(
                'flex shrink-0 items-center',
                vertical ? 'flex-row justify-center border-t border-line/35' : 'flex-row border-l border-line/35'
              )}
            >
              {trailingControls}
              <button
                type="button"
                onClick={() => updateLayout({ locked: !layout.locked })}
                title={layout.locked ? `Unlock ${title.toLowerCase()} position` : `Lock ${title.toLowerCase()} position`}
                className={cn(
                  'flex h-8 w-7 items-center justify-center border-r border-line/35 transition-colors cursor-pointer',
                  layout.locked ? 'text-accent bg-accent/10' : 'text-faint hover:text-ink'
                )}
              >
                {layout.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextCollapsed = !layout.collapsed
                  if (nextCollapsed) setHoverRevealed(false)
                  updateLayout({ collapsed: nextCollapsed })
                }}
                title={layout.collapsed ? `Pin ${title.toLowerCase()} open` : `Collapse ${title.toLowerCase()} to hover-reveal icon`}
                className="flex h-8 w-7 items-center justify-center text-faint hover:text-ink transition-colors cursor-pointer"
              >
                {layout.collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}
        </div>
      )}

      {/* When docked top/left/right/free, open popovers/options BELOW/BESIDE the bar */}
      {!dockBottom && attachedPanels}
    </div>
  )
}
