import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { LayoutGrid, Maximize2, Minimize2, Ungroup } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useEscapeLayer } from '../../lib/escape'
import { noteFailure } from '../../store/problems'
import { Popover } from '../ui'
import { SlateContainer, type SlateResizeEdge, type SlateStackTab } from '../entries/EntrySlate'

interface RegisteredGraphSlate {
  id: string
  title: string
  minWidth: number
  getRect: () => DOMRect | null
  applyLayout: (layout: PersistedLayout, expanded: boolean) => void
  getLayout: () => { layout: PersistedLayout; expanded: boolean }
}

/** A visible docked Slate, as its siblings see it when sharing a dock side. */
interface DockPeer {
  id: string
  dock: Exclude<GraphSlateDock, 'float'>
  dockSize: PersistedLayout['dockSize']
  expanded: boolean
  minWidth: number
}

interface GraphSlateStackContextValue {
  register: (entry: RegisteredGraphSlate) => () => void
  focus: (id: string) => void
  zOffsetOf: (id: string) => number
  stackTabsFor: (id: string) => SlateStackTab[] | undefined
  isHiddenInStack: (id: string) => boolean
  selectStackTab: (id: string, tabId: string, popOut: boolean) => void
  unstack: (id: string) => void
  findStackTarget: (draggingId: string, clientX: number, clientY: number) => string | null
  setDropTarget: (targetId: string | null) => void
  dropTargetId: string | null
  stackOnto: (draggingId: string, targetId: string) => void
  syncStackLayout: (leaderId: string, layout: PersistedLayout, expanded: boolean) => void
  /** Visible docked Slates in opening order, so Slates on one side share it instead of covering each other. */
  dockedPeers: () => DockPeer[]
  /** A Slate's dock, dock size or expansion changed. */
  layoutChanged: () => void
}

const GraphSlateStackContext = createContext<GraphSlateStackContextValue | null>(null)

/**
 * Optional provider that enables Tabletop-grade drag-to-stack tabbed Slate groups
 * and click-to-front focus ordering across sibling `GraphCanvasSlate` windows.
 */
export function GraphSlateStackProvider({ children }: { children: ReactNode }) {
  const existing = useContext(GraphSlateStackContext)
  if (existing) return <>{children}</>
  return <GraphSlateStackProviderRoot>{children}</GraphSlateStackProviderRoot>
}

function GraphSlateStackProviderRoot({ children }: { children: ReactNode }) {
  const regRef = useRef(new Map<string, RegisteredGraphSlate>())
  const [regTick, setRegTick] = useState(0)
  const [stacks, setStacks] = useState<Record<string, { members: string[]; activeId: string }>>({})
  const [zOrder, setZOrder] = useState<string[]>([])
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const stacksRef = useRef(stacks)
  stacksRef.current = stacks

  const register = useCallback((entry: RegisteredGraphSlate) => {
    regRef.current.set(entry.id, entry)
    setRegTick((t) => t + 1)
    return () => {
      regRef.current.delete(entry.id)
      setRegTick((t) => t + 1)
    }
  }, [])

  const focus = useCallback((id: string) => {
    setZOrder((prev) => (prev[prev.length - 1] === id ? prev : [...prev.filter((x) => x !== id), id]))
  }, [])

  const zOffsetOf = useCallback(
    (id: string) => {
      const idx = zOrder.indexOf(id)
      return idx >= 0 ? idx + 1 : 0
    },
    [zOrder]
  )

  const findStackOf = (id: string): [string, { members: string[]; activeId: string }] | null => {
    for (const [sid, st] of Object.entries(stacksRef.current)) {
      if (st.members.includes(id)) return [sid, st]
    }
    return null
  }

  const stackTabsFor = useCallback(
    (id: string): SlateStackTab[] | undefined => {
      void regTick
      const entry = Object.values(stacks).find((st) => st.members.includes(id))
      if (!entry) return undefined
      const openMembers = entry.members.filter((m) => regRef.current.has(m))
      if (openMembers.length <= 1) return undefined
      const effectiveActive = openMembers.includes(entry.activeId) ? entry.activeId : openMembers[0]
      return openMembers.map((m) => ({
        id: m,
        title: regRef.current.get(m)?.title ?? m,
        active: m === effectiveActive
      }))
    },
    [stacks, regTick]
  )

  const isHiddenInStack = useCallback(
    (id: string): boolean => {
      void regTick
      const entry = Object.values(stacks).find((st) => st.members.includes(id))
      if (!entry) return false
      const openMembers = entry.members.filter((m) => regRef.current.has(m))
      if (openMembers.length <= 1) return false
      const effectiveActive = openMembers.includes(entry.activeId) ? entry.activeId : openMembers[0]
      return effectiveActive !== id
    },
    [stacks, regTick]
  )

  const unstack = useCallback((id: string) => {
    const found = findStackOf(id)
    if (!found) return
    const [sid, st] = found
    const remaining = st.members.filter((m) => m !== id)
    setStacks((prev) => {
      const copy = { ...prev }
      if (remaining.length <= 1) delete copy[sid]
      else copy[sid] = { members: remaining, activeId: remaining.includes(st.activeId) ? st.activeId : remaining[0] }
      return copy
    })
    const popped = regRef.current.get(id)
    if (popped) {
      const cur = popped.getLayout()
      popped.applyLayout(
        {
          ...cur.layout,
          dock: 'float',
          rect: { ...cur.layout.rect, x: cur.layout.rect.x + 28, y: cur.layout.rect.y + 28 }
        },
        true
      )
    }
    focus(id)
  }, [focus])

  const selectStackTab = useCallback(
    (id: string, tabId: string, popOut: boolean) => {
      if (popOut) {
        unstack(tabId)
        return
      }
      const found = findStackOf(id)
      if (!found) return
      const [sid, st] = found
      const leader = regRef.current.get(id)
      const nextTab = regRef.current.get(tabId)
      if (leader && nextTab) {
        const cur = leader.getLayout()
        nextTab.applyLayout(cur.layout, cur.expanded)
      }
      setStacks((prev) => ({ ...prev, [sid]: { ...st, activeId: tabId } }))
      focus(tabId)
    },
    [focus, unstack]
  )

  const findStackTarget = useCallback((draggingId: string, clientX: number, clientY: number): string | null => {
    const draggingStack = findStackOf(draggingId)?.[1].members ?? [draggingId]
    for (const [otherId, entry] of regRef.current.entries()) {
      if (draggingStack.includes(otherId)) continue
      const rect = entry.getRect()
      if (!rect || rect.width < 40 || rect.height < 20) continue
      const headerHitBottom = rect.top + Math.min(rect.height, 56)
      if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= headerHitBottom) {
        return otherId
      }
    }
    return null
  }, [])

  const stackOnto = useCallback(
    (draggingId: string, targetId: string) => {
      if (draggingId === targetId) return
      const targetEntry = regRef.current.get(targetId)
      if (!targetEntry) return
      const targetState = targetEntry.getLayout()

      const dragFound = findStackOf(draggingId)
      const targetFound = findStackOf(targetId)
      const dragMembers = dragFound ? dragFound[1].members : [draggingId]
      const targetMembers = targetFound ? targetFound[1].members : [targetId]
      const merged = [...new Set([...targetMembers, ...dragMembers])]
      const nextSid = targetFound ? targetFound[0] : `gstack_${targetId}`

      setStacks((prev) => {
        const copy = { ...prev }
        if (dragFound && dragFound[0] !== nextSid) delete copy[dragFound[0]]
        copy[nextSid] = { members: merged, activeId: draggingId }
        return copy
      })

      for (const m of merged) {
        regRef.current.get(m)?.applyLayout(targetState.layout, targetState.expanded)
      }
      focus(draggingId)
    },
    [focus]
  )

  const syncStackLayout = useCallback((leaderId: string, layout: PersistedLayout, expanded: boolean) => {
    const found = findStackOf(leaderId)
    if (!found) return
    for (const m of found[1].members) {
      if (m !== leaderId) regRef.current.get(m)?.applyLayout(layout, expanded)
    }
  }, [])

  const layoutChanged = useCallback(() => setRegTick((t) => t + 1), [])

  const dockedPeers = useCallback((): DockPeer[] => {
    void regTick
    const out: DockPeer[] = []
    for (const entry of regRef.current.values()) {
      if (isHiddenInStack(entry.id)) continue
      const { layout, expanded } = entry.getLayout()
      if (layout.dock === 'float') continue
      out.push({ id: entry.id, dock: layout.dock, dockSize: layout.dockSize, expanded, minWidth: entry.minWidth })
    }
    return out
  }, [regTick, isHiddenInStack])

  const value = useMemo<GraphSlateStackContextValue>(
    () => ({
      dockedPeers,
      layoutChanged,
      register,
      focus,
      zOffsetOf,
      stackTabsFor,
      isHiddenInStack,
      selectStackTab,
      unstack,
      findStackTarget,
      setDropTarget: setDropTargetId,
      dropTargetId,
      stackOnto,
      syncStackLayout
    }),
    [register, focus, zOffsetOf, stackTabsFor, isHiddenInStack, selectStackTab, unstack, findStackTarget, dropTargetId, stackOnto, syncStackLayout, dockedPeers, layoutChanged]
  )

  return <GraphSlateStackContext.Provider value={value}>{children}</GraphSlateStackContext.Provider>
}

export type GraphSlateDock = 'float' | 'left' | 'right' | 'bottom' | 'top'

interface SlateRect {
  x: number
  y: number
  w: number
  h: number
}

/** Which edges a floating Slate is tucked against; it stays pinned there and grows away from them. */
interface SlateAnchor {
  x: 'left' | 'right' | null
  y: 'top' | 'bottom' | null
}

interface PersistedLayout {
  dock: GraphSlateDock
  rect: SlateRect
  dockSize: { left: number; right: number; bottom: number; top: number }
  anchor?: SlateAnchor
  minimal?: boolean
}

const PAD = 10
const MIN_W = 320
const MIN_H = 220
const COLLAPSED_W = 288
/** Distance at which a Slate's edge clings to the free area's edge. */
const MAGNET_PX = 14
/** Distance from the actual host viewport edge at which the pointer offers to dock. */
const DOCK_EDGE_PX = 22
/** Minimum vertical clearance kept for a floating Slate's header so it always stays clickable. */
const HEADER_KEEP_PX = 48
const NO_ANCHOR: SlateAnchor = { x: null, y: null }

type Inset = { top: number; right: number; bottom: number; left: number }

/** The host's box and the strips its chrome occupies (`data-slate-avoid="top|bottom|left|right"`). */
interface SlateArea {
  left: number
  top: number
  vw: number
  vh: number
  inset: Inset
}

const AVOID_EDGES: Record<string, (r: DOMRect, b: { left: number; top: number; vw: number; vh: number }) => Partial<Inset>> = {
  top: (r, b) => ({ top: r.bottom - b.top }),
  bottom: (r, b) => ({ bottom: b.top + b.vh - r.top }),
  left: (r, b) => ({ left: r.right - b.left }),
  right: (r, b) => ({ right: b.left + b.vw - r.left })
}

function slateArea(host: HTMLElement | null): SlateArea {
  const b = hostBounds(host)
  const inset: Inset = { top: 0, right: 0, bottom: 0, left: 0 }
  if (host) {
    for (const el of host.querySelectorAll<HTMLElement>('[data-slate-avoid]')) {
      const measure = AVOID_EDGES[el.dataset.slateAvoid ?? '']
      if (!measure) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const part = measure(r, b)
      for (const k of Object.keys(part) as (keyof Inset)[]) {
        inset[k] = Math.max(inset[k], Math.min(Math.round(part[k] ?? 0), Math.round((k === 'top' || k === 'bottom' ? b.vh : b.vw) * 0.4)))
      }
    }
  }
  return { ...b, inset }
}

/** Where a box of `w`×`h` may sit (host-relative top-left), keeping the header reachable and never behind top chrome. */
function floatBounds(a: SlateArea, w: number, h: number) {
  const minX = a.inset.left + PAD
  const minY = a.inset.top + PAD
  return {
    minX,
    minY,
    maxX: Math.max(minX, a.vw - a.inset.right - PAD - w),
    maxY: Math.max(minY, a.vh - a.inset.bottom - PAD - Math.min(h, HEADER_KEEP_PX))
  }
}

const clampTo = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

const RESIZE_AXIS: Record<SlateResizeEdge, { dx: number; dw: number; dh: number }> = {
  l: { dx: 1, dw: -1, dh: 0 },
  r: { dx: 0, dw: 1, dh: 0 },
  b: { dx: 0, dw: 0, dh: 1 },
  bl: { dx: 1, dw: -1, dh: 1 },
  br: { dx: 0, dw: 1, dh: 1 }
}

const DOCK_LABEL: Record<Exclude<GraphSlateDock, 'float'>, string> = {
  left: 'DOCK LEFT',
  right: 'DOCK RIGHT',
  bottom: 'DOCK BOTTOM',
  top: 'DOCK TOP'
}

function hostBounds(host: HTMLElement | null): { vw: number; vh: number; left: number; top: number } {
  if (host) {
    const r = host.getBoundingClientRect()
    if (r.width > 120 && r.height > 120) return { vw: r.width, vh: r.height, left: r.left, top: r.top }
  }
  return {
    vw: typeof window === 'undefined' ? 1280 : window.innerWidth,
    vh: typeof window === 'undefined' ? 800 : window.innerHeight,
    left: 0,
    top: 0
  }
}

/** Keeps a floating rect's size within the free area and its top-left where a header can still be grabbed. */
function clampFloat(r: SlateRect, a: SlateArea, minW = MIN_W, minH = MIN_H): SlateRect {
  const freeW = a.vw - a.inset.left - a.inset.right
  const freeH = a.vh - a.inset.top - a.inset.bottom
  const maxW = Math.max(280, freeW - PAD * 2)
  const maxH = Math.max(200, freeH - PAD * 2)
  const w = Math.min(maxW, Math.max(Math.min(minW, maxW), Math.round(r.w)))
  const h = Math.min(maxH, Math.max(Math.min(minH, maxH), Math.round(r.h)))
  const b = floatBounds(a, w, 44)
  return { x: Math.round(clampTo(r.x, b.minX, b.maxX)), y: Math.round(clampTo(r.y, b.minY, b.maxY)), w, h }
}

function defaultDockSizes(defaultWidth: number): { left: number; right: number; bottom: number; top: number } {
  const side = Math.min(620, Math.max(380, defaultWidth))
  return { left: side, right: side, bottom: 340, top: 300 }
}

function initialFloatRect(
  vw: number,
  vh: number,
  defaultWidth: number,
  defaultHeight: number,
  anchor: 'right' | 'center' | 'left'
): SlateRect {
  const w = Math.min(defaultWidth, Math.max(320, vw - PAD * 2))
  const h = Math.min(defaultHeight, Math.max(240, vh - PAD * 2 - 48))
  const x =
    anchor === 'left'
      ? PAD
      : anchor === 'center'
        ? Math.round((vw - w) / 2)
        : Math.max(PAD, vw - w - PAD)
  const y = Math.max(PAD, Math.min(54, Math.round((vh - h) / 2)))
  return clampFloat({ x, y, w, h }, { left: 0, top: 0, vw, vh, inset: { top: 0, right: 0, bottom: 0, left: 0 } })
}

export type GraphSlateCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

const CORNER_ANCHOR: Record<GraphSlateCorner, SlateAnchor> = {
  'top-left': { x: 'left', y: 'top' },
  'top-right': { x: 'right', y: 'top' },
  'bottom-left': { x: 'left', y: 'bottom' },
  'bottom-right': { x: 'right', y: 'bottom' }
}

/** A corner Slate's first size: its default, at most a quarter of the free area so four corners never meet. */
function cornerRect(rect: SlateRect, a: SlateArea, defaultWidth: number, defaultHeight: number): SlateRect {
  const freeW = a.vw - a.inset.left - a.inset.right
  const freeH = a.vh - a.inset.top - a.inset.bottom
  return {
    ...rect,
    w: Math.max(COLLAPSED_W, Math.min(defaultWidth, Math.floor((freeW - PAD * 3) / 2))),
    h: Math.max(MIN_H, Math.min(defaultHeight, Math.floor((freeH - PAD * 3) / 2)))
  }
}

function hasSavedLayout(storageKey: string | undefined): boolean {
  if (!storageKey) return false
  try {
    return localStorage.getItem(storageKey) !== null
  } catch (err) {
    noteFailure('storyboard', 'Could not read graph slate layout')(err)
    return false
  }
}

function loadLayout(
  storageKey: string | undefined,
  defaultDock: GraphSlateDock,
  defaultWidth: number,
  defaultHeight: number,
  anchor: 'right' | 'center' | 'left',
  defaultCorner: GraphSlateCorner | undefined
): PersistedLayout {
  const fallback: PersistedLayout = {
    dock: defaultCorner ? 'float' : defaultDock,
    rect: initialFloatRect(1280, 760, defaultWidth, defaultHeight, anchor),
    dockSize: defaultDockSizes(defaultWidth),
    ...(defaultCorner ? { anchor: CORNER_ANCHOR[defaultCorner] } : {})
  }
  if (!storageKey) return fallback
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedLayout>
    const validDock: GraphSlateDock =
      parsed.dock === 'left' ||
      parsed.dock === 'right' ||
      parsed.dock === 'bottom' ||
      parsed.dock === 'top' ||
      parsed.dock === 'float'
        ? parsed.dock
        : defaultDock
    const rect =
      parsed.rect &&
      typeof parsed.rect.x === 'number' &&
      typeof parsed.rect.y === 'number' &&
      typeof parsed.rect.w === 'number' &&
      typeof parsed.rect.h === 'number'
        ? parsed.rect
        : fallback.rect
    const ds = parsed.dockSize
    const dockSize = {
      left: typeof ds?.left === 'number' ? ds.left : fallback.dockSize.left,
      right: typeof ds?.right === 'number' ? ds.right : fallback.dockSize.right,
      bottom: typeof ds?.bottom === 'number' ? ds.bottom : fallback.dockSize.bottom,
      top: typeof ds?.top === 'number' ? ds.top : fallback.dockSize.top
    }
    const anchor: SlateAnchor = {
      x: parsed.anchor?.x === 'left' || parsed.anchor?.x === 'right' ? parsed.anchor.x : null,
      y: parsed.anchor?.y === 'top' || parsed.anchor?.y === 'bottom' ? parsed.anchor.y : null
    }
    return { dock: validDock, rect, dockSize, anchor }
  } catch (err) {
    noteFailure('storyboard', 'Could not restore graph slate layout')(err)
    return fallback
  }
}

function saveLayout(storageKey: string | undefined, layout: PersistedLayout): void {
  if (!storageKey) return
  try {
    localStorage.setItem(storageKey, JSON.stringify(layout))
  } catch (err) {
    noteFailure('storyboard', 'Could not save graph slate layout')(err)
  }
}

/**
 * Edge behaviour while dragging: the Slate floats freely within the reachable bounds (header always above
 * top chrome and on-screen), softly clings within `MAGNET_PX` of outer edges, and ONLY offers to dock when
 * the pointer itself is pushed into the `DOCK_EDGE_PX` strip at the actual host viewport edge.
 */
function dragPlacement(
  desiredX: number,
  desiredY: number,
  w: number,
  h: number,
  a: SlateArea,
  canDock: boolean,
  clientX: number,
  clientY: number
): { x: number; y: number; anchor: SlateAnchor; dock: Exclude<GraphSlateDock, 'float'> | null } {
  const b = floatBounds(a, w, h)
  const relX = clientX - a.left
  const relY = clientY - a.top
  const dock: Exclude<GraphSlateDock, 'float'> | null = !canDock
    ? null
    : relX <= DOCK_EDGE_PX
      ? 'left'
      : relX >= a.vw - DOCK_EDGE_PX
        ? 'right'
        : relY >= a.vh - DOCK_EDGE_PX
          ? 'bottom'
          : relY <= Math.max(DOCK_EDGE_PX, a.inset.top + 8)
            ? 'top'
            : null
  const x = clampTo(desiredX, b.minX, b.maxX)
  const y = clampTo(desiredY, b.minY, b.maxY)
  const ax = x - b.minX <= MAGNET_PX ? 'left' : b.maxX - x <= MAGNET_PX ? 'right' : null
  const ay = y - b.minY <= MAGNET_PX ? 'top' : b.maxY - y <= MAGNET_PX ? 'bottom' : null
  return {
    x: ax === 'left' ? b.minX : ax === 'right' ? b.maxX : Math.round(x),
    y: ay === 'top' ? b.minY : ay === 'bottom' ? b.maxY : Math.round(y),
    anchor: { x: ax, y: ay },
    dock
  }
}

/** A side-docked Slate's width in the free area. */
function sideDockWidth(size: number, a: SlateArea, minWidth: number): number {
  const freeW = a.vw - a.inset.left - a.inset.right
  const effMinW = Math.min(minWidth, Math.max(220, freeW - PAD * 2))
  const maxSideW = Math.max(effMinW, Math.round(freeW * 0.72))
  return Math.min(maxSideW, Math.max(effMinW, Math.round(size)))
}

/** `count` equal parts of `span` starting at `start`, with `PAD` between them; part `index`. */
function sharePart(start: number, span: number, index: number, count: number): { at: number; size: number } {
  const size = Math.max(MIN_H / 2, Math.round((span - (count - 1) * PAD) / count))
  return { at: Math.round(start + index * (size + PAD)), size }
}

/**
 * A docked Slate's box. Slates docked on the same side share it in opening order (left / right split it
 * top to bottom, top / bottom split it left to right), and top / bottom docks sit between the side docks.
 */
function dockedBoxStyle(
  id: string,
  dock: Exclude<GraphSlateDock, 'float'>,
  dockSize: PersistedLayout['dockSize'],
  a: SlateArea,
  expanded: boolean,
  collapsedH: number,
  minWidth: number,
  peers: readonly DockPeer[]
): React.CSSProperties {
  const t = a.inset.top + PAD
  const r = a.inset.right + PAD
  const bt = a.inset.bottom + PAD
  const l = a.inset.left + PAD
  const same = peers.filter((p) => p.dock === dock)
  const ownIndex = same.findIndex((p) => p.id === id)
  const index = ownIndex < 0 ? 0 : ownIndex
  const count = ownIndex < 0 ? 1 : same.length

  if (dock === 'left' || dock === 'right') {
    const part = sharePart(t, a.vh - t - bt, index, count)
    const edge = dock === 'left' ? { left: l } : { right: r }
    if (!expanded) return { ...edge, top: part.at, width: COLLAPSED_W, height: collapsedH }
    return { ...edge, top: part.at, height: part.size, width: sideDockWidth(dockSize[dock], a, minWidth) }
  }

  const sideWidth = (side: 'left' | 'right') =>
    Math.max(0, ...peers.filter((p) => p.dock === side && p.expanded).map((p) => sideDockWidth(p.dockSize[side], a, p.minWidth) + PAD))
  const from = l + sideWidth('left')
  const span = Math.max(MIN_W, a.vw - r - sideWidth('right') - from)
  const part = sharePart(from, span, index, count)
  const edge = dock === 'bottom' ? { bottom: bt } : { top: t }
  if (!expanded) return { ...edge, left: part.at, width: part.size, height: collapsedH }
  const freeH = a.vh - a.inset.top - a.inset.bottom
  const maxVertH = Math.max(MIN_H, Math.round(freeH * 0.72))
  const h = Math.min(maxVertH, Math.max(MIN_H, Math.round(dockSize[dock])))
  return { ...edge, left: part.at, width: part.size, height: h }
}

/**
 * A floating Slate's box: pinned to the edges it is tucked against (so it grows away from them), otherwise
 * at its saved spot, slid back inside the free area when its current size would poke out.
 */
function floatBoxStyle(layout: PersistedLayout, a: SlateArea, w: number, h: number): React.CSSProperties {
  const anchor = layout.anchor ?? NO_ANCHOR
  const b = floatBounds(a, w, h)
  return {
    ...(anchor.x === 'right' ? { right: a.inset.right + PAD } : { left: anchor.x === 'left' ? b.minX : clampTo(layout.rect.x, b.minX, b.maxX) }),
    ...(anchor.y === 'bottom' ? { bottom: a.inset.bottom + PAD } : { top: anchor.y === 'top' ? b.minY : clampTo(layout.rect.y, b.minY, b.maxY) })
  }
}

/**
 * Full-featured Dockable & Floating `SlateContainer` for `NodeGraphEditor`.
 * - Drag header near Left / Right / Bottom / Top edge to magnetically dock with live snap preview!
 * - 1-click Dock Left / Dock Bottom / Dock Right / Float buttons right in the Slate header!
 * - Drag inner border to resize when docked, or any of 5 edges/corners when floating!
 * - Click header to collapse/expand cleanly, maximize cleanly (`fillCell`), and persist layout in `localStorage`.
 */
export function GraphCanvasSlate({
  open,
  title,
  shortTitle,
  tag = 'NODE',
  storageKey,
  defaultDock = 'right',
  defaultCorner,
  defaultWidth = 480,
  defaultHeight = 600,
  minWidth = MIN_W,
  anchor = 'right',
  zIndex = 40,
  minimal = true,
  padded = false,
  fitHeight = false,
  actions,
  onClose,
  children
}: {
  open: boolean
  title: ReactNode
  shortTitle?: string
  tag?: string
  storageKey?: string
  defaultDock?: GraphSlateDock
  /** Opens floating in this corner (replaces `defaultDock`) until the Slate is moved, docked or resized. */
  defaultCorner?: GraphSlateCorner
  defaultWidth?: number
  defaultHeight?: number
  minWidth?: number
  anchor?: 'right' | 'center' | 'left'
  zIndex?: number
  /** Compact slim header + hairline border with zero heavy slate chrome. On by default; `false` gives the full frame. */
  minimal?: boolean
  /** Adds standard Slate body padding (`p-3`) and vertical scrolling for inspector/form content. */
  padded?: boolean
  /** While floating it is as tall as what it holds (a tool's few controls), never a fixed height with empty room under them. */
  fitHeight?: boolean
  actions?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const autoId = useId()
  const slateId = storageKey || autoId
  const stackCtx = useContext(GraphSlateStackContext)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<PersistedLayout>(() =>
    loadLayout(storageKey, defaultDock, defaultWidth, defaultHeight, anchor, defaultCorner)
  )
  /** Still the unsaved corner default, so it is sized to its corner of the real host. */
  const freshCornerRef = useRef(defaultCorner !== undefined && !hasSavedLayout(storageKey))
  const [area, setArea] = useState<SlateArea>(() => ({
    left: 0,
    top: 0,
    vw: 1280,
    vh: 760,
    inset: { top: 0, right: 0, bottom: 0, left: 0 }
  }))
  const [collapsedH, setCollapsedH] = useState(34)
  const [expanded, setExpanded] = useState(true)
  const [maximized, setMaximized] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const [snapPreview, setSnapPreview] = useState<Exclude<GraphSlateDock, 'float'> | null>(null)
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded

  const tabLabel = shortTitle ?? (typeof title === 'string' ? title : tag)
  const registerSlate = stackCtx?.register
  const hiddenInStack = Boolean(stackCtx?.isHiddenInStack(slateId))
  const stackTabs = stackCtx?.stackTabsFor(slateId)
  const stackHighlight = stackCtx?.dropTargetId === slateId
  const effectiveZ = zIndex + (stackCtx?.zOffsetOf(slateId) ?? 0)

  useEffect(() => {
    if (!open || !registerSlate) return
    return registerSlate({
      id: slateId,
      title: tabLabel,
      minWidth,
      getRect: () => wrapRef.current?.getBoundingClientRect() ?? null,
      applyLayout: (nextLayout, nextExpanded) => {
        layoutRef.current = nextLayout
        setLayout(nextLayout)
        setExpanded(nextExpanded)
        saveLayout(storageKey, nextLayout)
      },
      getLayout: () => ({ layout: layoutRef.current, expanded: expandedRef.current })
    })
  }, [open, registerSlate, slateId, tabLabel, storageKey, minWidth])

  const layoutChanged = stackCtx?.layoutChanged
  const { dock: currentDock, dockSize: currentDockSize } = layout
  useEffect(() => {
    if (open) layoutChanged?.()
  }, [open, layoutChanged, currentDock, currentDockSize, expanded, hiddenInStack])

  useEscapeLayer(open, () => {
    if (maximized) setMaximized(false)
    else onClose()
  })

  useEffect(() => {
    if (!open) {
      setMaximized(false)
      setSnapPreview(null)
      return
    }
    const syncHost = () => {
      const host = wrapRef.current?.parentElement ?? null
      const b = slateArea(host)
      setArea((prev) =>
        prev.vw === b.vw &&
        prev.vh === b.vh &&
        prev.left === b.left &&
        prev.top === b.top &&
        prev.inset.top === b.inset.top &&
        prev.inset.right === b.inset.right &&
        prev.inset.bottom === b.inset.bottom &&
        prev.inset.left === b.inset.left
          ? prev
          : b
      )
      setLayout((prev) => {
        const sized = freshCornerRef.current ? cornerRect(prev.rect, b, defaultWidth, defaultHeight) : prev.rect
        const clamped = { ...clampFloat(sized, b, minWidth), x: prev.rect.x, y: prev.rect.y }
        if (
          clamped.x === prev.rect.x &&
          clamped.y === prev.rect.y &&
          clamped.w === prev.rect.w &&
          clamped.h === prev.rect.h
        ) {
          return prev
        }
        const next = { ...prev, rect: clamped }
        layoutRef.current = next
        return next
      })
    }
    syncHost()
    const host = wrapRef.current?.parentElement ?? null
    if (!host) return
    const ro = new ResizeObserver(syncHost)
    ro.observe(host)
    for (const el of host.querySelectorAll<HTMLElement>('[data-slate-avoid]')) ro.observe(el)
    return () => ro.disconnect()
  }, [open, minWidth, defaultWidth, defaultHeight])

  useLayoutEffect(() => {
    if (!open) return
    const header = wrapRef.current?.querySelector<HTMLElement>('[data-slate-header]')
    if (!header) return
    const h = header.offsetHeight + 2
    setCollapsedH((prev) => (prev === h ? prev : h))
  })

  if (!open || hiddenInStack) return null

  const commitLayout = (next: PersistedLayout, nextExpanded = expandedRef.current) => {
    freshCornerRef.current = false
    layoutRef.current = next
    setLayout(next)
    saveLayout(storageKey, next)
    stackCtx?.syncStackLayout(slateId, next, nextExpanded)
  }

  const setDockMode = (nextDock: GraphSlateDock) => {
    setMaximized(false)
    setExpanded(true)
    const a = slateArea(wrapRef.current?.parentElement ?? null)
    const nextRect = nextDock === 'float' ? clampFloat(layoutRef.current.rect, a, minWidth) : layoutRef.current.rect
    commitLayout({ ...layoutRef.current, dock: nextDock, rect: nextRect, anchor: NO_ANCHOR })
  }

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || maximized) return
    if ((e.target as HTMLElement).closest('button, [role="button"], a, input, select')) return
    e.preventDefault()
    e.stopPropagation()

    const startX = e.clientX
    const startY = e.clientY
    const startArea = slateArea(wrapRef.current?.parentElement ?? null)
    const originLayout = layoutRef.current
    const startBox = wrapRef.current?.getBoundingClientRect()
    const isExpanded = expandedRef.current
    const sized = clampFloat(
      { x: 0, y: 0, w: originLayout.rect.w || defaultWidth, h: originLayout.rect.h || defaultHeight },
      startArea,
      minWidth
    )
    const floatOrigin: SlateRect = {
      x: startBox ? startBox.left - startArea.left : Math.round((startArea.vw - sized.w) / 2),
      y: startBox ? startBox.top - startArea.top : PAD,
      w: sized.w,
      h: sized.h
    }
    const visW = isExpanded ? floatOrigin.w : COLLAPSED_W
    const visH = isExpanded ? floatOrigin.h : collapsedH

    let moved = false
    let latestSnap: Exclude<GraphSlateDock, 'float'> | null = null
    let latestStackTarget: string | null = null
    setInteracting(true)
    stackCtx?.focus(slateId)

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 5) return
      moved = true

      const stackHit = stackCtx?.findStackTarget(slateId, ev.clientX, ev.clientY) ?? null
      latestStackTarget = stackHit
      stackCtx?.setDropTarget(stackHit)

      const a = slateArea(wrapRef.current?.parentElement ?? null)
      const placed = dragPlacement(floatOrigin.x + dx, floatOrigin.y + dy, visW, visH, a, isExpanded && !stackHit, ev.clientX, ev.clientY)
      latestSnap = placed.dock
      setSnapPreview(placed.dock)

      const next: PersistedLayout = {
        ...layoutRef.current,
        dock: 'float',
        rect: { ...floatOrigin, x: placed.x, y: placed.y },
        anchor: placed.anchor
      }
      layoutRef.current = next
      setLayout(next)
    }

    const onUp = () => {
      setInteracting(false)
      setSnapPreview(null)
      stackCtx?.setDropTarget(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (!moved) {
        const nextExp = !expandedRef.current
        setExpanded(nextExp)
        stackCtx?.syncStackLayout(slateId, layoutRef.current, nextExp)
        return
      }
      if (latestStackTarget && stackCtx) {
        stackCtx.stackOnto(slateId, latestStackTarget)
        return
      }
      if (latestSnap) {
        setExpanded(true)
        commitLayout({ ...layoutRef.current, dock: latestSnap }, true)
      } else {
        commitLayout(layoutRef.current)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startFloatResize = (e: React.PointerEvent, edge: SlateResizeEdge) => {
    if (e.button !== 0 || maximized || !expanded || layoutRef.current.dock !== 'float') return
    e.preventDefault()
    e.stopPropagation()
    const axis = RESIZE_AXIS[edge]
    const startX = e.clientX
    const startY = e.clientY
    const startArea = slateArea(wrapRef.current?.parentElement ?? null)
    const box = wrapRef.current?.getBoundingClientRect()
    const origin: SlateRect = box
      ? { ...layoutRef.current.rect, x: box.left - startArea.left, y: box.top - startArea.top }
      : layoutRef.current.rect
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const a = slateArea(wrapRef.current?.parentElement ?? null)
      const maxW = Math.max(280, a.vw - a.inset.left - a.inset.right - PAD * 2)
      const maxH = Math.max(200, a.vh - a.inset.top - a.inset.bottom - PAD * 2)
      const effMinW = Math.min(minWidth, maxW)
      const effMinH = Math.min(MIN_H, maxH)

      const dX = ev.clientX - startX
      const dY = ev.clientY - startY
      const clampedW = Math.min(maxW, Math.max(effMinW, origin.w + axis.dw * dX))
      const actualDw = clampedW - origin.w
      const nextX = axis.dx ? origin.x - actualDw : origin.x
      const clampedH = Math.min(maxH, Math.max(effMinH, origin.h + axis.dh * dY))

      const nextRect = clampFloat({ x: nextX, y: origin.y, w: clampedW, h: clampedH }, a, minWidth)
      const next = { ...layoutRef.current, rect: nextRect, anchor: NO_ANCHOR }
      layoutRef.current = next
      setLayout(next)
    }

    const onUp = () => {
      setInteracting(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      saveLayout(storageKey, layoutRef.current)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startDockResize = (e: React.PointerEvent, dock: Exclude<GraphSlateDock, 'float'>) => {
    if (e.button !== 0 || maximized || !expanded) return
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startY = e.clientY
    const originSize = layoutRef.current.dockSize[dock]
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const h = slateArea(wrapRef.current?.parentElement ?? null)
      const delta =
        dock === 'left'
          ? ev.clientX - startX
          : dock === 'right'
            ? startX - ev.clientX
            : dock === 'top'
              ? ev.clientY - startY
              : startY - ev.clientY
      const limit =
        dock === 'left' || dock === 'right'
          ? { lo: minWidth, hi: Math.max(minWidth, Math.round(h.vw * 0.78)) }
          : { lo: MIN_H, hi: Math.max(MIN_H, Math.round(h.vh * 0.78)) }
      const clamped = Math.max(limit.lo, Math.min(limit.hi, Math.round(originSize + delta)))
      const next: PersistedLayout = {
        ...layoutRef.current,
        dockSize: { ...layoutRef.current.dockSize, [dock]: clamped }
      }
      layoutRef.current = next
      setLayout(next)
    }

    const onUp = () => {
      setInteracting(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      saveLayout(storageKey, layoutRef.current)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const isDocked = layout.dock !== 'float'
  const fillMode = maximized || (isDocked && expanded)

  const moveTransition = interacting
    ? undefined
    : 'left 200ms cubic-bezier(0.16, 1, 0.3, 1), top 200ms cubic-bezier(0.16, 1, 0.3, 1), right 200ms cubic-bezier(0.16, 1, 0.3, 1), bottom 200ms cubic-bezier(0.16, 1, 0.3, 1), width 200ms cubic-bezier(0.16, 1, 0.3, 1), height 200ms cubic-bezier(0.16, 1, 0.3, 1)'
  const wrapperStyle: React.CSSProperties = maximized
    ? {
        position: 'absolute',
        top: area.inset.top + PAD,
        right: area.inset.right + PAD,
        bottom: area.inset.bottom + PAD,
        left: area.inset.left + PAD,
        zIndex: effectiveZ + 20
      }
    : isDocked
      ? {
          position: 'absolute',
          ...dockedBoxStyle(
            slateId,
            layout.dock as Exclude<GraphSlateDock, 'float'>,
            layout.dockSize,
            area,
            expanded,
            collapsedH,
            minWidth,
            stackCtx?.dockedPeers() ?? []
          ),
          zIndex: effectiveZ,
          transition: moveTransition
        }
      : {
          position: 'absolute',
          ...floatBoxStyle(layout, area, expanded ? layout.rect.w : COLLAPSED_W, expanded ? layout.rect.h : collapsedH),
          zIndex: effectiveZ,
          transition: moveTransition
        }

  const isMinimal = layout.minimal ?? minimal
  const toggleMinimal = () => {
    const next: PersistedLayout = { ...layoutRef.current, minimal: !isMinimal }
    layoutRef.current = next
    setLayout(next)
    saveLayout(storageKey, next)
  }

  const snapChoices: Array<{
    id: GraphSlateDock | 'max'
    label: string
    active: boolean
    onPick: () => void
    zoneClass: string
  }> = [
    {
      id: 'left',
      label: 'Left',
      active: layout.dock === 'left' && !maximized,
      onPick: () => setDockMode('left'),
      zoneClass: 'inset-y-0.5 left-0.5 w-[38%]'
    },
    {
      id: 'right',
      label: 'Right',
      active: layout.dock === 'right' && !maximized,
      onPick: () => setDockMode('right'),
      zoneClass: 'inset-y-0.5 right-0.5 w-[38%]'
    },
    {
      id: 'bottom',
      label: 'Bottom',
      active: layout.dock === 'bottom' && !maximized,
      onPick: () => setDockMode('bottom'),
      zoneClass: 'inset-x-0.5 bottom-0.5 h-[40%]'
    },
    {
      id: 'top',
      label: 'Top',
      active: layout.dock === 'top' && !maximized,
      onPick: () => setDockMode('top'),
      zoneClass: 'inset-x-0.5 top-0.5 h-[40%]'
    },
    {
      id: 'float',
      label: 'Float',
      active: layout.dock === 'float' && !maximized,
      onPick: () => setDockMode('float'),
      zoneClass: 'inset-x-2 inset-y-1.5'
    },
    {
      id: 'max',
      label: 'Fill',
      active: maximized,
      onPick: () => {
        setExpanded(true)
        setMaximized(true)
      },
      zoneClass: 'inset-0.5'
    }
  ]

  const dockButtons = (
    <span className="inline-flex items-center gap-0.5">
      {actions}
      {stackTabs && stackTabs.length > 1 && stackCtx && (
        <button
          type="button"
          title="Unstack this Slate into its own window"
          onClick={(e) => {
            e.stopPropagation()
            stackCtx.unstack(slateId)
          }}
          className="p-0.5 text-dim hover:text-accent cursor-pointer"
        >
          <Ungroup className="h-3 w-3" />
        </button>
      )}
      <Popover
        align="end"
        side="bottom"
        className="w-[196px] p-2"
        title="Snap layout & frame"
        triggerClassName="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
        trigger={<LayoutGrid className="h-3 w-3" />}
      >
        {(close) => (
          <div className="flex flex-col gap-2 font-ui">
            <div className="grid grid-cols-3 gap-1.5">
              {snapChoices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => {
                    choice.onPick()
                    close()
                  }}
                  title={`Snap ${choice.label}`}
                  className={cn(
                    'group/snap flex flex-col items-center gap-1 border p-1 transition-colors cursor-pointer',
                    choice.active
                      ? 'border-accent bg-accent/12 text-accent'
                      : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                  )}
                >
                  <span className="relative block h-7 w-10 border border-line/60 bg-bg/80">
                    <span
                      className={cn(
                        'absolute transition-colors',
                        choice.zoneClass,
                        choice.active ? 'bg-accent/80' : 'bg-dim/45 group-hover/snap:bg-accent/65'
                      )}
                    />
                  </span>
                  <span className="text-[9px] font-semibold leading-none">{choice.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                toggleMinimal()
                close()
              }}
              className={cn(
                'flex w-full items-center justify-between border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer',
                isMinimal
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
              )}
            >
              <span>Minimal Frame</span>
              {isMinimal ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          </div>
        )}
      </Popover>
    </span>
  )

  return (
    <>
      {/* Glowing Magnetic Snap Preview Overlay while dragging near Left / Right / Bottom / Top edge */}
      {snapPreview && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            ...dockedBoxStyle(slateId, snapPreview, layout.dockSize, area, true, collapsedH, minWidth, [
              ...(stackCtx?.dockedPeers() ?? []).filter((p) => p.id !== slateId),
              { id: slateId, dock: snapPreview, dockSize: layout.dockSize, expanded: true, minWidth }
            ]),
            zIndex: zIndex - 1
          }}
          className="pointer-events-none flex items-center justify-center border-2 border-dashed border-accent bg-accent/12 backdrop-blur-xs"
        >
          <span className="border border-accent tone-panel-95 px-2.5 py-1 font-label text-[10px] font-bold caps-12 text-accent shadow-lg">
            {DOCK_LABEL[snapPreview]}
          </span>
        </div>
      )}

      <div
        ref={wrapRef}
        data-canvas-ui
        onPointerDown={(e) => {
          e.stopPropagation()
          stackCtx?.focus(slateId)
        }}
        onWheel={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        style={wrapperStyle}
        className="pointer-events-auto"
      >
        <SlateContainer
          title={title}
          tag={tag}
          minimal={isMinimal}
          expanded={expanded}
          maximized={false}
          fillCell={fillMode}
          flush
          stackHighlight={stackHighlight}
          stackTabs={stackTabs}
          onSelectStackTab={
            stackCtx ? (tabId, shiftKey) => stackCtx.selectStackTab(slateId, tabId, shiftKey) : undefined
          }
          width={fillMode ? undefined : layout.rect.w}
          height={fillMode || fitHeight ? undefined : layout.rect.h}
          interacting={interacting}
          animateSize
          onToggleExpand={() => {
            const nextExp = !expandedRef.current
            setExpanded(nextExp)
            stackCtx?.syncStackLayout(slateId, layoutRef.current, nextExp)
          }}
          onToggleMaximize={() => setMaximized((v) => !v)}
          onHeaderPointerDown={startDrag}
          onResizePointerDown={isDocked ? undefined : startFloatResize}
          onRemove={onClose}
          actions={dockButtons}
          className={fillMode ? 'h-full w-full' : undefined}
        >
          <div
            className={cn(
              '@container flex min-h-0 flex-1 flex-col bg-bg',
              fitHeight && !fillMode && 'max-h-[75vh]',
              padded || (fitHeight && !fillMode) ? 'overflow-y-auto' : 'overflow-hidden',
              padded && 'p-3'
            )}
          >
            {children}
          </div>
        </SlateContainer>

        {/* Direct Inner-Edge Resize Handle when Docked (Bottom / Left / Right / Top) */}
        {isDocked && expanded && !maximized && (
          <div
            title="Drag edge to resize docked slate"
            onPointerDown={(e) => startDockResize(e, layout.dock as Exclude<GraphSlateDock, 'float'>)}
            className={cn(
              'group/drh absolute z-30 flex items-center justify-center touch-none',
              layout.dock === 'bottom' && 'inset-x-3 -top-1.5 h-3 cursor-ns-resize',
              layout.dock === 'top' && 'inset-x-3 -bottom-1.5 h-3 cursor-ns-resize',
              layout.dock === 'left' && 'inset-y-3 -right-1.5 w-3 cursor-ew-resize',
              layout.dock === 'right' && 'inset-y-3 -left-1.5 w-3 cursor-ew-resize'
            )}
          >
            <span
              className={cn(
                'rounded-full bg-accent/35 transition-colors group-hover/drh:bg-accent',
                layout.dock === 'bottom' || layout.dock === 'top' ? 'h-1 w-14' : 'h-14 w-1'
              )}
            />
          </div>
        )}
      </div>
    </>
  )
}
