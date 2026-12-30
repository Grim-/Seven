import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { ChevronDown, ChevronLeft, ChevronRight, Layers, Maximize2, Minimize2, MoreHorizontal, Sparkles, Ungroup, X } from 'lucide-react'
import { showName } from '@shared/ids'
import { on } from '../../lib/ipc'
import { presentOf, setDefaultEntrySlate, type EntrySlateProps } from '../../registries/kinds'
import { useEntryPreview } from './entryPreview'
import { AssetMedia } from '../pictures/AssetMedia'
import { Facts, InsideSlateContext } from './EntryCard'
import { Markdown } from '../chat/Markdown'
import { showInData } from '../../lib/library'
import { showInPanel, slateSurfaceMenuItems } from '../data/showInPanel'
import { ErrorBoundary, openMenu, Popover } from '../ui'
import { pinToChatTable, type SlateChromeMode } from '../chat/tabletopStore'
import { useEscapeLayer } from '../../lib/escape'
import { ANY_STATE, mountKeyActions, useKeybindLabel, type KeyAction } from '../../store/keybinds'
import { cn } from '../../lib/cn'

interface SlateRect {
  left: number
  top: number
  width: number
  height: number
}

interface RegisteredFocusSlate {
  maximized: boolean
  toggle: () => void
}

const slateFocusRegistry = new Map<string, RegisteredFocusSlate>()
let lastPointerPos: { x: number; y: number } | null = null
let focusListenersCount = 0

function onFocusPointerMove(e: PointerEvent): void {
  lastPointerPos = { x: e.clientX, y: e.clientY }
}

function findHoveredSlateId(): string | null {
  if (lastPointerPos) {
    const top = document.elementsFromPoint(lastPointerPos.x, lastPointerPos.y)[0]
    const hit = top instanceof Element ? top.closest<HTMLElement>('[data-slate-focus-id]') : null
    if (hit?.dataset.slateFocusId) return hit.dataset.slateFocusId
  }
  const hovered = document.querySelector<HTMLElement>('[data-slate-focus-id]:hover')
  return hovered?.dataset.slateFocusId ?? null
}

/** The slate the focus key acts on: the maximized one, else the one under the pointer; none while a dialog or menu is open. */
function focusKeyTarget(): RegisteredFocusSlate | undefined {
  if (document.querySelector('[role="dialog"], [data-seven-menu]')) return undefined
  const maximized = [...slateFocusRegistry.values()].find((entry) => entry.maximized)
  if (maximized) return maximized
  const id = findHoveredSlateId()
  return id ? slateFocusRegistry.get(id) : undefined
}

const FOCUS_KEYS: KeyAction[] = [
  { id: 'tabletop.focusSlate', state: ANY_STATE, once: true, first: true, when: () => Boolean(focusKeyTarget()), run: () => focusKeyTarget()?.toggle() }
]
let focusKeys: ReturnType<typeof mountKeyActions> | null = null

function retainFocusListeners(): () => void {
  if (focusListenersCount === 0) {
    window.addEventListener('pointermove', onFocusPointerMove, { passive: true })
    focusKeys = mountKeyActions({ actions: FOCUS_KEYS })
  }
  focusListenersCount++
  return () => {
    focusListenersCount = Math.max(0, focusListenersCount - 1)
    if (focusListenersCount === 0) {
      window.removeEventListener('pointermove', onFocusPointerMove)
      focusKeys?.unmount()
      focusKeys = null
    }
  }
}

function focusFlipFromRect(rect: SlateRect | null): { x: number; y: number; scaleX: number; scaleY: number } {
  if (!rect || typeof window === 'undefined') {
    return { x: 0, y: 0, scaleX: 0.92, scaleY: 0.92 }
  }
  const vw = Math.max(320, window.innerWidth - 24)
  const vh = Math.max(240, window.innerHeight - 24)
  return {
    x: rect.left + rect.width / 2 - window.innerWidth / 2,
    y: rect.top + rect.height / 2 - window.innerHeight / 2,
    scaleX: Math.max(0.16, Math.min(1, rect.width / vw)),
    scaleY: Math.max(0.08, Math.min(1, rect.height / vh))
  }
}

const FOCUS_RETICLES = [
  'top-0 left-0 border-t-2 border-l-2',
  'top-0 right-0 border-t-2 border-r-2',
  'bottom-0 left-0 border-b-2 border-l-2',
  'bottom-0 right-0 border-b-2 border-r-2'
] as const

export type SlateResizeEdge = 'l' | 'r' | 'b' | 'bl' | 'br'

const RESIZE_HANDLES: {
  edge: SlateResizeEdge
  title: string
  box: string
  grip: string
}[] = [
  {
    edge: 'l',
    title: 'Drag left edge to resize slate',
    box: 'group/rh absolute top-2 -left-1.5 bottom-3 z-20 flex w-3 cursor-ew-resize touch-none items-center justify-center',
    grip: 'h-8 w-0.5 rounded-full bg-accent/0 transition-colors group-hover/rh:bg-accent/70'
  },
  {
    edge: 'r',
    title: 'Drag right edge to resize slate',
    box: 'group/rh absolute top-2 -right-1.5 bottom-3 z-20 flex w-3 cursor-ew-resize touch-none items-center justify-center',
    grip: 'h-8 w-0.5 rounded-full bg-accent/0 transition-colors group-hover/rh:bg-accent/70'
  },
  {
    edge: 'b',
    title: 'Drag bottom edge to resize slate',
    box: 'group/rh absolute right-3 -bottom-1.5 left-3 z-20 flex h-3 cursor-ns-resize touch-none items-center justify-center',
    grip: 'h-0.5 w-10 rounded-full bg-accent/0 transition-colors group-hover/rh:bg-accent/70'
  },
  {
    edge: 'bl',
    title: 'Drag corner to resize slate',
    box: 'group/rh absolute -bottom-1 -left-1 z-30 flex h-6 w-6 cursor-nesw-resize touch-none items-end justify-start p-1',
    grip: 'h-2 w-2 border-b-2 border-l-2 border-accent/0 transition-colors group-hover/rh:border-accent/80'
  },
  {
    edge: 'br',
    title: 'Drag corner to resize slate',
    box: 'group/rh absolute -right-1 -bottom-1 z-30 flex h-6 w-6 cursor-nwse-resize touch-none items-end justify-end p-1',
    grip: 'h-2.5 w-2.5 border-r-2 border-b-2 border-accent/70 transition-colors group-hover/rh:border-accent'
  }
]

export interface SlateStackTab {
  id: string
  title: string
  active: boolean
}

const SLATE_SIZE_TRANSITION = 'width 200ms cubic-bezier(0.16, 1, 0.3, 1), height 200ms cubic-bezier(0.16, 1, 0.3, 1)'

export function SlateContainer({
  title,
  tag,
  subtitle,
  thumb,
  entryKey,
  expanded = true,
  maximized: controlledMaximized,
  chrome = 'slate',
  minimal = true,
  flush = false,
  stackHighlight = false,
  stackTabs,
  onSelectStackTab,
  width,
  height,
  fillCell = false,
  fitContent = false,
  interacting = false,
  animateSize = false,
  slateRef,
  onToggleExpand,
  onToggleMaximize,
  onHeaderPointerDown,
  onHeaderPointerMove,
  onHeaderPointerUp,
  onHeaderPointerCancel,
  onResizePointerDown,
  onResizePointerMove,
  onResizePointerUp,
  onResizePointerCancel,
  onPin,
  onShowInPanel,
  onOpenData,
  onOpenIn,
  onMenuClick,
  onRemove,
  actions,
  children,
  className
}: {
  title: ReactNode
  tag: string
  subtitle?: ReactNode
  thumb?: ReactNode
  entryKey?: string
  expanded?: boolean
  maximized?: boolean
  chrome?: SlateChromeMode
  /** Compact slim header & hairline border with zero heavy slate chrome. On by default; `false` gives the full frame. */
  minimal?: boolean
  flush?: boolean
  stackHighlight?: boolean
  stackTabs?: SlateStackTab[]
  onSelectStackTab?: (id: string, shiftKey: boolean) => void
  width?: number
  height?: number
  fillCell?: boolean
  /** With no `height`, as tall as its content, which sets its own limit, rather than the usual short cap. */
  fitContent?: boolean
  interacting?: boolean
  /** Smoothly animate width/height on expand, collapse and size changes (fixed collapsed height). */
  animateSize?: boolean
  slateRef?: Ref<HTMLDivElement>
  onToggleExpand?: () => void
  onToggleMaximize?: () => void
  onHeaderPointerDown?: (e: React.PointerEvent) => void
  onHeaderPointerMove?: (e: React.PointerEvent) => void
  onHeaderPointerUp?: (e: React.PointerEvent) => void
  onHeaderPointerCancel?: (e: React.PointerEvent) => void
  onResizePointerDown?: (e: React.PointerEvent, edge: SlateResizeEdge) => void
  onResizePointerMove?: (e: React.PointerEvent) => void
  onResizePointerUp?: (e: React.PointerEvent) => void
  onResizePointerCancel?: (e: React.PointerEvent) => void
  onPin?: () => void
  onShowInPanel?: () => void
  onOpenData?: () => void
  onOpenIn?: (e: React.MouseEvent) => void
  onMenuClick?: (e: React.MouseEvent) => void
  onRemove?: () => void
  actions?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const focusId = useId()
  const focusKey = useKeybindLabel('tabletop.focusSlate')
  const [localMaximized, setLocalMaximized] = useState(false)
  const [justUpdated, setJustUpdated] = useState(false)
  const [returnEcho, setReturnEcho] = useState<SlateRect | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const headerRef = useRef<HTMLDivElement | null>(null)
  const originRectRef = useRef<SlateRect | null>(null)
  const wasMaximizedRef = useRef(false)
  const maximized = controlledMaximized ?? localMaximized

  const stepStackRef = useRef<((delta: 1 | -1) => void) | null>(null)

  useEffect(() => {
    const el = headerRef.current
    if (!el || !stackTabs || stackTabs.length <= 1 || maximized) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 4) return
      e.preventDefault()
      e.stopPropagation()
      stepStackRef.current?.(e.deltaY > 0 ? 1 : -1)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [stackTabs?.length, maximized])

  const captureOriginRect = () => {
    if (!boxRef.current) return
    const r = boxRef.current.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      originRectRef.current = { left: r.left, top: r.top, width: r.width, height: r.height }
    }
  }

  const toggleMaximize = () => {
    if (!maximized) captureOriginRect()
    if (onToggleMaximize) onToggleMaximize()
    else setLocalMaximized((v) => !v)
  }

  const focusEntryRef = useRef<RegisteredFocusSlate>({ maximized: false, toggle: () => {} })
  focusEntryRef.current = { maximized, toggle: toggleMaximize }

  useEffect(() => {
    const release = retainFocusListeners()
    const proxy: RegisteredFocusSlate = {
      get maximized() {
        return focusEntryRef.current.maximized
      },
      toggle: () => focusEntryRef.current.toggle()
    }
    slateFocusRegistry.set(focusId, proxy)
    return () => {
      slateFocusRegistry.delete(focusId)
      release()
    }
  }, [focusId])

  useLayoutEffect(() => {
    const prev = wasMaximizedRef.current
    wasMaximizedRef.current = maximized
    if (prev && !maximized) {
      setReturnEcho(originRectRef.current)
      const timer = setTimeout(() => setReturnEcho(null), 130)
      return () => clearTimeout(timer)
    }
    if (!prev && maximized) {
      setReturnEcho(null)
    }
    return undefined
  }, [maximized])

  const assignBoxRef = (el: HTMLDivElement | null) => {
    boxRef.current = el
    if (typeof slateRef === 'function') slateRef(el)
    else if (slateRef && 'current' in slateRef) {
      ;(slateRef as { current: HTMLDivElement | null }).current = el
    }
  }

  useEffect(() => {
    if (!entryKey) return
    const slash = entryKey.indexOf('/')
    const kind = slash > 0 ? entryKey.slice(0, slash) : ''
    const id = slash > 0 ? entryKey.slice(slash + 1) : entryKey
    let timer: ReturnType<typeof setTimeout> | null = null
    const flash = () => {
      setJustUpdated(true)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setJustUpdated(false), 2600)
    }
    const offs: (() => void)[] = [
      on('page.changed', ({ id: changedId }) => {
        if (
          changedId === id ||
          changedId === `${kind}/${id}` ||
          changedId === `${kind}s/${id}` ||
          changedId.endsWith(`/${id}`)
        ) {
          flash()
        }
      })
    ]
    if (kind === 'file') {
      offs.push(
        on('asset.changed', ({ id: changedId }) => {
          if (changedId === id) flash()
        })
      )
    }
    if (kind === 'sheet') {
      offs.push(on('game.changed', flash))
    }
    return () => {
      if (timer) clearTimeout(timer)
      offs.forEach((off) => off())
    }
  }, [entryKey])

  useEscapeLayer(maximized, () => {
    if (controlledMaximized !== undefined) onToggleMaximize?.()
    else setLocalMaximized(false)
  })

  const showBody = expanded || maximized || fillCell
  const isCollapsed = !showBody
  const hasFixedHeight = maximized || fillCell || (expanded && typeof height === 'number')

  const sizeTransition = animateSize && !interacting ? SLATE_SIZE_TRANSITION : undefined
  const sizeStyle =
    maximized || fillCell
      ? undefined
      : expanded
        ? {
            width: typeof width === 'number' ? width : 420,
            ...(typeof height === 'number' ? { height } : {}),
            transition: sizeTransition
          }
        : {
            width: 288,
            ...(animateSize ? { height: (headerRef.current?.offsetHeight ?? 32) + 2 } : {}),
            transition: sizeTransition
          }

  const isGhost = chrome === 'ghost' && !maximized && !fillCell && showBody
  const isMinimal = minimal && !maximized && !isGhost
  const hasStack = Boolean(stackTabs && stackTabs.length > 1)
  // Only single, unstacked full-bleed media slates in frameless mode overlay their hover header;
  // all stacked slates and normal content slates keep the header in flow so content is never stuck behind the top bar.
  const isOverlayHeader = isGhost && flush && !hasStack
  const activeTabIdx = hasStack && stackTabs ? Math.max(0, stackTabs.findIndex((t) => t.active)) : 0
  const activeTab = hasStack && stackTabs ? stackTabs[activeTabIdx] : null
  const stepStack = (dir: -1 | 1) => {
    if (!hasStack || !stackTabs || !onSelectStackTab) return
    const next = stackTabs[(activeTabIdx + dir + stackTabs.length) % stackTabs.length]
    if (next) onSelectStackTab(next.id, false)
  }
  stepStackRef.current = stepStack

  const handleMoreMenu = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onMenuClick) {
      onMenuClick(e)
      return
    }
    if (onOpenIn) {
      onOpenIn(e)
      return
    }
    const items = [
      ...(onPin ? [{ label: 'Put on tabletop', icon: <Layers />, onSelect: onPin }] : []),
      ...(onShowInPanel ? [{ label: 'Show in chat panel', onSelect: onShowInPanel }] : []),
      ...(onOpenData ? [{ label: 'Open in Data', onSelect: onOpenData }] : [])
    ]
    if (!items.length) return
    const r = e.currentTarget.getBoundingClientRect()
    openMenu(
      { preventDefault() {}, stopPropagation() {}, clientX: r.left, clientY: r.bottom + 4 },
      typeof title === 'string' ? title : tag,
      items
    )
  }

  const hasMoreMenu = Boolean(onMenuClick || onOpenIn || onPin || onShowInPanel || onOpenData)

  const slateBody = (
    <motion.div
      ref={assignBoxRef}
      data-slate-focus-id={focusId}
      onPointerEnter={() => {
        if (!maximized) captureOriginRect()
      }}
      layout={!animateSize && !maximized && !onResizePointerDown && !fillCell}
      initial={
        maximized
          ? { opacity: 0.72, ...focusFlipFromRect(originRectRef.current) }
          : returnEcho
            ? { opacity: 0.85, scale: 1.015 }
            : false
      }
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1 }}
      transition={
        maximized
          ? { duration: 0.155, ease: [0.16, 1, 0.3, 1] }
          : { duration: 0.14, ease: [0.16, 1, 0.3, 1] }
      }
      style={sizeStyle}
      className={cn(
        'group/slate relative flex flex-col',
        maximized
          ? 'h-full w-full'
          : fillCell
            ? 'h-full w-full'
            : expanded
              ? 'max-w-[96vw]'
              : 'w-[288px]',
        className
      )}
    >
      {/* Peeking physical card edges behind a stacked slate — click to leaf forward */}
      {hasStack && stackTabs && !maximized && !fillCell && (
        <>
          {stackTabs.length > 2 && (
            <button
              type="button"
              tabIndex={-1}
              title={`Stacked slates (${stackTabs.length}) · Click to leaf through`}
              onClick={(e) => {
                e.stopPropagation()
                stepStack(1)
              }}
              className={cn(
                'pointer-events-auto absolute -top-[9px] inset-x-5 z-0 h-[4px] border-x border-t border-line/45 tone-panel-60 transition-[border-color,opacity] duration-200 hover:border-accent/70 cursor-pointer',
                isCollapsed && !interacting && !justUpdated && !stackHighlight && 'opacity-50 group-hover/slate:opacity-100'
              )}
            />
          )}
          <button
            type="button"
            tabIndex={-1}
            title={`Stacked slates (${stackTabs.length}) · Click to leaf through · Shift+Click header to pop out`}
            onClick={(e) => {
              e.stopPropagation()
              stepStack(1)
            }}
            className={cn(
              'pointer-events-auto absolute -top-[5px] inset-x-2.5 z-0 h-[5px] border-x border-t border-line/70 border-l-accent/60 tone-panel-85 transition-[border-color,opacity] duration-200 hover:border-accent cursor-pointer',
              isCollapsed && !interacting && !justUpdated && !stackHighlight && 'opacity-50 group-hover/slate:opacity-100'
            )}
          />
        </>
      )}

      <div
        data-skin-surface={isGhost ? undefined : 'slate'}
        className={cn(
          'relative z-10 flex min-h-0 flex-1 flex-col',
          !interacting && 'transition-[border-color,box-shadow,background-color,opacity] duration-200',
          isGhost
            ? cn(
                'border border-transparent bg-transparent hover:border-line/40',
                (interacting || stackHighlight) && 'border-accent/80 tone-surface-40'
              )
            : isMinimal
              ? cn(
                  'border border-line/55 tone-panel-90 shadow-md',
                  justUpdated && 'border-accent'
                )
            : isCollapsed
              ? cn(
                  'notch-sm border border-l-2 backdrop-blur-[calc(var(--panel-blur)*1.2)]',
                  justUpdated
                    ? 'border-accent border-l-accent tone-surface-78 opacity-100 shadow-[0_0_24px_color-mix(in_srgb,var(--color-accent)_calc(35%*var(--glow)),transparent)]'
                    : interacting || stackHighlight
                      ? 'border-line border-l-accent tone-surface-78 opacity-100 shadow-[0_12px_32px_color-mix(in_srgb,var(--color-shade)_80%,transparent)]'
                      : 'border-line/45 border-l-accent/50 tone-surface-45 opacity-55 shadow-none group-hover/slate:border-line group-hover/slate:border-l-accent group-hover/slate:tone-surface-78 group-hover/slate:opacity-100 group-hover/slate:shadow-[0_10px_28px_color-mix(in_srgb,var(--color-shade)_75%,transparent)] focus-within:border-line focus-within:border-l-accent focus-within:tone-surface-78 focus-within:opacity-100'
                )
              : cn(
                  'notch-sm border border-l-2 border-l-accent tone-surface-78 backdrop-blur-[calc(var(--panel-blur)*1.5)]',
                  justUpdated
                    ? 'border-accent shadow-[0_0_28px_color-mix(in_srgb,var(--color-accent)_calc(35%*var(--glow)),transparent)]'
                    : 'border-line shadow-[0_14px_38px_color-mix(in_srgb,var(--color-shade)_85%,transparent)] hover:border-line/90'
                ),
          stackHighlight &&
            'border-accent ring-1 ring-accent/70 shadow-[0_0_28px_color-mix(in_srgb,var(--color-accent)_calc(42%*var(--glow)),transparent)]'
        )}
      >
        {/* Header: clean single title + compact leaf-through stack pager + hover reveal in ghost mode */}
        <div
          ref={headerRef}
          data-slate-header
          onPointerDown={
            !maximized
              ? (e) => {
                  if (hasStack && e.shiftKey && activeTab && !(e.target as HTMLElement).closest('button, [role="button"]')) {
                    e.stopPropagation()
                    e.preventDefault()
                    onSelectStackTab?.(activeTab.id, true)
                    return
                  }
                  onHeaderPointerDown?.(e)
                }
              : undefined
          }
          onPointerMove={!maximized ? onHeaderPointerMove : undefined}
          onPointerUp={!maximized ? onHeaderPointerUp : undefined}
          onPointerCancel={!maximized ? onHeaderPointerCancel : undefined}
          onClick={
            maximized
              ? toggleMaximize
              : !onHeaderPointerDown
                ? onToggleExpand
                : undefined
          }
          title={hasStack ? 'Drag to move stack · Scroll header to leaf through · Shift+Click to pop out' : undefined}
          className={cn(
            '@container slate-drag-handle flex shrink-0 items-center gap-1.5 overflow-hidden px-2 whitespace-nowrap select-none @[160px]:px-2.5',
            isMinimal ? 'h-6' : 'h-7',
            isOverlayHeader
              ? cn(
                  'absolute inset-x-0 top-0 z-30 border-b border-line/40 tone-panel-85 backdrop-blur-[var(--panel-blur)] transition-opacity duration-150',
                  interacting || stackHighlight
                    ? 'opacity-100'
                    : 'opacity-0 pointer-events-none group-hover/slate:opacity-100 group-hover/slate:pointer-events-auto'
                )
              : isGhost
                ? cn(
                    'border-b transition-opacity duration-150',
                    interacting || stackHighlight || hasStack
                      ? 'border-line/40 tone-panel-80 opacity-100'
                      : 'border-transparent opacity-0 group-hover/slate:border-line/40 group-hover/slate:tone-panel-80 group-hover/slate:opacity-100'
                  )
                : cn(showBody && 'border-b border-line/40'),
            (onToggleExpand || onHeaderPointerDown || fillCell || maximized) && 'cursor-pointer hover:bg-ink/[0.03]'
          )}
        >
          {onToggleExpand && !maximized && !fillCell && (
            <span className="hidden shrink-0 text-dim @[130px]:inline-flex">
              {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </span>
          )}
          {thumb && !showBody && <div className="h-4 w-4 shrink-0 overflow-hidden border border-line/60">{thumb}</div>}
          <span
            title={typeof subtitle === 'string' ? subtitle : undefined}
            className={cn(
              'min-w-0 flex-1 truncate font-semibold caps-6 text-ink',
              isMinimal ? 'text-[10.5px]' : 'text-[11.5px]'
            )}
          >
            {title}
          </span>
          {stackHighlight && (
            <span className="shrink-0 border border-accent bg-accent/25 px-1.5 py-px font-label text-[8.5px] font-bold caps-14 leading-none text-accent">
              DROP TO STACK
            </span>
          )}
          {justUpdated && !stackHighlight && (
            <span className="hidden shrink-0 items-center gap-1 border border-accent bg-accent/20 px-1.5 py-px font-label text-[8.5px] font-bold caps-14 leading-none text-accent animate-pulse @[180px]:flex">
              <Sparkles className="h-2.5 w-2.5" />
              UPDATED
            </span>
          )}
          {!hasStack && !stackHighlight && !isMinimal && (
            <span className="hidden shrink-0 border border-secondary/35 px-1 py-px font-label text-[9px] font-semibold caps-12 leading-none text-secondary @[260px]:inline-flex">
              {tag}
            </span>
          )}
          {hasStack && stackTabs && !stackHighlight && (
            <div
              className="slate-actions flex shrink-0 items-center border border-accent/45 bg-accent/10"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title="Previous slate in stack (or scroll header)"
                onClick={() => stepStack(-1)}
                className="flex h-[18px] w-4 items-center justify-center text-accent/80 hover:bg-accent/20 hover:text-ink cursor-pointer"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <Popover
                align="end"
                side="bottom"
                className="w-64 p-1.5"
                triggerClassName="flex h-[18px] items-center gap-1 border-x border-accent/30 px-1.5 font-data text-[10px] font-semibold text-accent hover:bg-accent/20 hover:text-ink cursor-pointer"
                trigger={
                  <>
                    <Layers className="h-2.5 w-2.5" />
                    <span>
                      {activeTabIdx + 1}/{stackTabs.length}
                    </span>
                  </>
                }
              >
                {(close) => (
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between border-b border-line/40 px-2 py-1 font-label text-[9.5px] font-bold caps-12 text-accent-soft">
                      <span>Stack ({stackTabs.length})</span>
                      <span className="font-normal text-faint">Shift+Click to pop out</span>
                    </div>
                    {stackTabs.map((tab, i) => (
                      <div
                        key={tab.id}
                        className={cn(
                          'flex items-center gap-1 px-1 py-0.5 transition-colors',
                          tab.active ? 'bg-accent/15' : 'hover:bg-ink/5'
                        )}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            onSelectStackTab?.(tab.id, e.shiftKey)
                            close()
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-left cursor-pointer"
                        >
                          <span className="w-4 shrink-0 font-data text-[10px] text-faint">{i + 1}</span>
                          <span
                            className={cn(
                              'min-w-0 flex-1 truncate text-[12px]',
                              tab.active ? 'font-semibold text-accent' : 'text-ink/90'
                            )}
                          >
                            {tab.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          title="Pop out of stack"
                          onClick={() => {
                            onSelectStackTab?.(tab.id, true)
                            close()
                          }}
                          className="flex h-6 w-6 shrink-0 items-center justify-center text-faint hover:text-accent cursor-pointer"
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
                title="Next slate in stack (or scroll header)"
                onClick={() => stepStack(1)}
                className="flex h-[18px] w-4 items-center justify-center text-accent/80 hover:bg-accent/20 hover:text-ink cursor-pointer"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          )}
          <div
            className="slate-actions ml-1 flex shrink-0 items-center gap-0.5"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {actions && (
              <span className="hidden items-center gap-0.5 @[180px]:flex">
                {actions}
              </span>
            )}
            {hasMoreMenu && (
              <button
                type="button"
                onClick={handleMoreMenu}
                title="Slate options"
                className="p-0.5 text-dim transition-colors hover:text-ink cursor-pointer"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleMaximize}
              title={maximized ? `Restore slate (${focusKey} / Esc)` : `Maximize slate (${focusKey})`}
              className={cn(
                'p-0.5 transition-colors cursor-pointer',
                maximized ? 'text-accent hover:text-ink' : 'text-dim hover:text-ink'
              )}
            >
              {maximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                title="Close / Remove"
                className="p-0.5 text-dim transition-colors hover:text-alert cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {showBody && (
          <InsideSlateContext.Provider value={true}>
            <div
              key={activeTab?.id ?? 'body'}
              data-slate-body
              className={cn(
                'flex flex-col',
                flush ? 'relative overflow-hidden p-0' : 'gap-2.5 overflow-y-auto px-3.5 py-3',
                hasFixedHeight ? 'min-h-0 flex-1' : !fitContent && 'max-h-[420px]',
                interacting && 'pointer-events-none select-none'
              )}
            >
              {children}
            </div>
          </InsideSlateContext.Provider>
        )}
      </div>

      {/* Direct resize handles for expanded slates in Tabletop mode (outside .notch-sm clip-path) */}
      {expanded && !maximized && !fillCell &&
        onResizePointerDown &&
        RESIZE_HANDLES.map((h) => (
          <div
            key={h.edge}
            title={h.title}
            onPointerDown={(e) => onResizePointerDown(e, h.edge)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
            onPointerCancel={onResizePointerCancel}
            className={cn(
              h.box,
              isGhost && !interacting && 'opacity-0 transition-opacity duration-150 group-hover/slate:opacity-100'
            )}
          >
            <span className={h.grip} />
          </div>
        ))}
    </motion.div>
  )

  if (maximized) {
    return createPortal(
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.12, ease: 'easeOut' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) toggleMaximize()
        }}
        className="pointer-events-auto fixed inset-0 z-[95] flex items-center justify-center bg-scrim/90 p-3 backdrop-blur-[calc(var(--panel-blur)*1.5)]"
      >
        <div className="relative h-full w-full">
          {slateBody}
          <div className="pointer-events-none fixed inset-3 overflow-hidden">
            <div
              className="h-14 w-full bg-gradient-to-b from-transparent via-accent/20 to-transparent"
              style={{ animation: 'seven-focus-scan 170ms cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
            />
            {FOCUS_RETICLES.map((corner, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0.9, scale: 1.35 }}
                animate={{ opacity: 0.45, scale: 1 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={cn('absolute h-3 w-3 border-accent', corner)}
              />
            ))}
          </div>
        </div>
      </motion.div>,
      document.body
    )
  }

  return (
    <>
      {slateBody}
      {returnEcho &&
        createPortal(
          <motion.div
            initial={{ opacity: 0.45, x: 0, y: 0, scaleX: 1, scaleY: 1 }}
            animate={{ opacity: 0, ...focusFlipFromRect(returnEcho) }}
            transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed inset-3 z-[200] border border-accent/60 bg-accent/5 shadow-[0_0_24px_color-mix(in_srgb,var(--color-accent)_calc(22%*var(--glow)),transparent)]"
          />,
          document.body
        )}
    </>
  )
}

export function EntrySlate({
  kind,
  id,
  part,
  mode = 'slate',
  onToggleExpand,
  onRemove,
  onOpenData
}: EntrySlateProps) {
  const [localExpanded, setLocalExpanded] = useState(mode !== 'token')
  const expanded = onToggleExpand ? mode !== 'token' : localExpanded
  const toggle = onToggleExpand ?? (() => setLocalExpanded((v) => !v))

  const link = `@${kind}:${id}${part ? `#${part}` : ''}`
  const preview = useEntryPreview(link)
  const resolvedKind = preview && !('missing' in preview) ? preview.kind : kind
  const resolvedId = preview && !('missing' in preview) ? preview.id : id
  const { Chat, Thumb } = presentOf(resolvedKind)

  const title = preview && !('missing' in preview) ? showName(preview.title) : showName(id)
  const tag = preview && !('missing' in preview) ? preview.label : kind
  const subtitle = preview && !('missing' in preview) ? preview.line : undefined
  const openData = onOpenData ?? (() => showInData({ kind: resolvedKind, id: resolvedId }))
  const inspectInChat = () => void showInPanel(`${resolvedKind}/${resolvedId}`, part || null)

  const thumbNode =
    preview && !('missing' in preview) && preview.image ? (
      <AssetMedia id={preview.image} className="h-full w-full object-cover" />
    ) : Thumb ? (
      <Thumb id={resolvedId} />
    ) : undefined

  const insideSlate = useContext(InsideSlateContext)
  const fields = preview && !('missing' in preview) ? (preview.fields ?? []) : []
  const cardBody = preview && !('missing' in preview) ? preview.card.trim() : ''
  const hasCustomChat = Boolean(Chat && Chat !== EntrySlate)

  const isMissing = Boolean(preview && 'missing' in preview)
  const content = isMissing ? (
    <div className="flex flex-col gap-1.5 py-2 font-ui text-[11.5px] text-dim">
      <span>This {kind} no longer exists.</span>
      {preview && 'missing' in preview && preview.missing && (
        <span className="text-[10.5px] text-faint">{preview.missing}</span>
      )}
    </div>
  ) : hasCustomChat && Chat ? (
    <ErrorBoundary scope="slate" label={title} resetKey={`${resolvedKind}:${resolvedId}:${part ?? ''}`} onRemove={onRemove}>
      <Chat kind={resolvedKind} id={resolvedId} part={part} />
    </ErrorBoundary>
  ) : (
      <>
        {preview && !('missing' in preview) && preview.image && (
          <div className="max-h-64 overflow-hidden border border-line/50 tone-panel-50">
            <AssetMedia id={preview.image} className="h-full w-full object-cover" />
          </div>
        )}
        {subtitle && <div className="font-ui text-[11px] text-dim">{subtitle}</div>}
        {fields.length > 0 && (
          <Facts
            rows={fields.map((f): [string, ReactNode] => [
              f.name,
              <Markdown key={f.name} text={f.text} />
            ])}
          />
        )}
        {cardBody && fields.length === 0 && (
          <div className="text-[12.5px] leading-relaxed text-ink/90">
            <Markdown text={cardBody} />
          </div>
        )}
        {preview && 'missing' in preview && (
          <div className="font-ui text-[11px] text-dim">{preview.missing}</div>
        )}
        {!preview && <div className="font-ui text-[11px] text-dim">Loading…</div>}
      </>
    )

  if (insideSlate) return content

  const openSurfaceMenu = (e: React.MouseEvent) => {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    openMenu(
      { preventDefault() {}, stopPropagation() {}, clientX: r.left, clientY: r.bottom + 4 },
      title,
      slateSurfaceMenuItems({
        entryKind: resolvedKind,
        entryId: resolvedId,
        entryPart: part || null,
        onPin: () => void pinToChatTable(resolvedKind, resolvedId, title)
      })
    )
  }

  return (
    <SlateContainer
      title={title}
      tag={tag}
      subtitle={subtitle}
      thumb={thumbNode}
      entryKey={`${resolvedKind}/${resolvedId}`}
      expanded={expanded}
      onToggleExpand={toggle}
      onPin={() => void pinToChatTable(resolvedKind, resolvedId, title)}
      onShowInPanel={inspectInChat}
      onOpenData={openData}
      onOpenIn={openSurfaceMenu}
      onRemove={onRemove}
    >
      {content}
    </SlateContainer>
  )
}

setDefaultEntrySlate(EntrySlate)
