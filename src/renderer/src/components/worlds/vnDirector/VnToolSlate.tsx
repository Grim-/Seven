import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Ungroup } from 'lucide-react'
import { peekViewPlace, setViewPlace } from '../../../lib/viewPlace'
import { SlateContainer, type SlateResizeEdge, type SlateStackTab } from '../../entries/EntrySlate'

export interface ToolSlatePose {
  x: number
  y: number
  w: number
  h: number
  expanded: boolean
  stackId?: string | null
  stackOrder?: number
}

export interface ToolSlateItem {
  id: string
  title: string
  shortTitle: string
  tag: string
  icon?: ReactNode
  defaultWidth: number
  defaultHeight: number
  anchorRect?: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null
  content: ReactNode
}

const POSES_KEY = 'vnDirector.toolSlatePoses'
const MIN_W = 340
const MIN_H = 240
const PAD = 10
const EDGE_SNAP = 14

const RESIZE_AXIS: Record<SlateResizeEdge, { dx: number; dw: number; dh: number }> = {
  l: { dx: 1, dw: -1, dh: 0 },
  r: { dx: 0, dw: 1, dh: 0 },
  b: { dx: 0, dw: 0, dh: 1 },
  bl: { dx: 1, dw: -1, dh: 1 },
  br: { dx: 0, dw: 1, dh: 1 }
}

function viewportBounds(): { vw: number; vh: number } {
  return {
    vw: typeof window === 'undefined' ? 1440 : window.innerWidth,
    vh: typeof window === 'undefined' ? 900 : window.innerHeight
  }
}

function clampPose(p: ToolSlatePose): ToolSlatePose {
  const { vw, vh } = viewportBounds()
  const maxW = Math.max(MIN_W, vw - PAD * 2)
  const maxH = Math.max(MIN_H, vh - PAD * 2)
  const w = Math.min(maxW, Math.max(Math.min(MIN_W, maxW), Math.round(p.w)))
  const h = Math.min(maxH, Math.max(Math.min(MIN_H, maxH), Math.round(p.h)))
  const x = Math.max(PAD, Math.min(Math.max(PAD, vw - w - PAD), Math.round(p.x)))
  const y = Math.max(PAD, Math.min(Math.max(PAD, vh - 48), Math.round(p.y)))
  return { ...p, x, y, w, h }
}

function initialPoseFor(item: ToolSlateItem): ToolSlatePose {
  const { vw, vh } = viewportBounds()
  const w = Math.min(item.defaultWidth, Math.round(vw * 0.44))
  const h = Math.min(item.defaultHeight, Math.round(vh * 0.62))
  if (item.anchorRect) {
    // Anchor directly beneath the clicked HUD button on first open!
    const centeredLeft = item.anchorRect.left + item.anchorRect.width / 2 - w / 2
    const y = item.anchorRect.bottom + 8
    return clampPose({ x: centeredLeft, y, w, h, expanded: true })
  }
  return clampPose({ x: vw - w - 20, y: 84, w, h, expanded: true })
}

function loadSavedPoses(key: string): Record<string, ToolSlatePose> {
  const raw = peekViewPlace<Record<string, ToolSlatePose> | null>(key, null)
  return raw && typeof raw === 'object' ? raw : {}
}

function savePoses(key: string, next: Record<string, ToolSlatePose>): void {
  setViewPlace<Record<string, ToolSlatePose>>(key, next)
}

interface SlateUnit {
  unitKey: string
  stackId: string | null
  members: ToolSlateItem[]
  active: ToolSlateItem
  pose: ToolSlatePose
  tabs?: SlateStackTab[]
}

/**
 * Full Tabletop-grade Floating Slate Deck for VN Director tools.
 * - First open anchors directly beneath the clicked HUD button, then remembers exact position, size,
 *   collapsed state, and stack membership via `useViewPlace`.
 * - Supports collapsing, maximizing, edge snapping, and drag-to-stack into tabbed Slate groups
 *   with 1-click Unstack — identical to Seven's Tabletop Slates.
 */
export function VnToolSlateDeck({
  items,
  zOrder,
  onFocusItem,
  onCloseItem,
  posesKey = POSES_KEY,
  themeStudioScope = false
}: {
  items: readonly ToolSlateItem[]
  zOrder: readonly string[]
  onFocusItem: (id: string) => void
  onCloseItem: (id: string) => void
  posesKey?: string
  themeStudioScope?: boolean
}) {
  const [poses, setPoses] = useState<Record<string, ToolSlatePose>>(() => loadSavedPoses(posesKey))
  const [activeStackTabs, setActiveStackTabs] = useState<Record<string, string>>({})
  const [maximizedUnit, setMaximizedUnit] = useState<string | null>(null)
  const [interactingUnit, setInteractingUnit] = useState<string | null>(null)
  const [stackDropUnit, setStackDropUnit] = useState<string | null>(null)

  const posesRef = useRef(poses)
  posesRef.current = poses

  // Lazily initialize poses for newly opened items directly beneath their HUD button
  useEffect(() => {
    let changed = false
    const next = { ...posesRef.current }
    for (const item of items) {
      if (!next[item.id]) {
        next[item.id] = initialPoseFor(item)
        changed = true
      }
    }
    if (changed) {
      posesRef.current = next
      setPoses(next)
      savePoses(posesKey, next)
    }
  }, [items, posesKey])

  useEffect(() => {
    const onResize = () => {
      const cur = posesRef.current
      const clamped: Record<string, ToolSlatePose> = {}
      for (const [k, p] of Object.entries(cur)) clamped[k] = clampPose(p)
      posesRef.current = clamped
      setPoses(clamped)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const updatePoses = (mutate: (cur: Record<string, ToolSlatePose>) => Record<string, ToolSlatePose>, persist = true) => {
    const next = mutate(posesRef.current)
    posesRef.current = next
    setPoses(next)
    if (persist) savePoses(posesKey, next)
  }

  // Group open items into standalone Slates and stacked Tabbed Slates (exact BoardTabletop pattern)
  const units = useMemo<SlateUnit[]>(() => {
    const stackGroups = new Map<string, ToolSlateItem[]>()
    const standalone: ToolSlateItem[] = []

    for (const item of items) {
      const pose = poses[item.id] ?? initialPoseFor(item)
      if (pose.stackId) {
        const list = stackGroups.get(pose.stackId) ?? []
        list.push(item)
        stackGroups.set(pose.stackId, list)
      } else {
        standalone.push(item)
      }
    }

    const out: SlateUnit[] = []
    for (const item of standalone) {
      out.push({
        unitKey: item.id,
        stackId: null,
        members: [item],
        active: item,
        pose: clampPose(poses[item.id] ?? initialPoseFor(item))
      })
    }

    for (const [sid, members] of stackGroups.entries()) {
      const sorted = [...members].sort((a, b) => (poses[a.id]?.stackOrder ?? 0) - (poses[b.id]?.stackOrder ?? 0))
      const chosenId = activeStackTabs[sid]
      const active = sorted.find((m) => m.id === chosenId) ?? sorted[0]
      const leadPose = clampPose(poses[active.id] ?? poses[sorted[0].id] ?? initialPoseFor(sorted[0]))
      out.push({
        unitKey: sid,
        stackId: sid,
        members: sorted,
        active,
        pose: leadPose,
        tabs:
          sorted.length > 1
            ? sorted.map((m) => ({
                id: m.id,
                title: m.shortTitle,
                active: m.id === active.id
              }))
            : undefined
      })
    }
    return out
  }, [items, poses, activeStackTabs])

  const unitsRef = useRef(units)
  unitsRef.current = units

  if (!units.length) return null

  const zForUnit = (unit: SlateUnit): number => {
    let best = 0
    for (const m of unit.members) {
      const idx = zOrder.indexOf(m.id)
      if (idx > best) best = idx
    }
    return 90 + best
  }

  const findStackTarget = (draggingUnitKey: string, cx: number, cy: number): SlateUnit | null => {
    for (const u of unitsRef.current) {
      if (u.unitKey === draggingUnitKey) continue
      const r = u.pose
      const hitH = r.expanded ? Math.min(r.h, 88) : 44
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + hitH) {
        return u
      }
    }
    return null
  }

  const startDrag = (e: React.PointerEvent, unit: SlateUnit) => {
    if (e.button !== 0 || maximizedUnit === unit.unitKey) return
    if ((e.target as HTMLElement).closest('button, [role="button"], a, input, select')) return
    e.preventDefault()
    onFocusItem(unit.active.id)

    const startX = e.clientX
    const startY = e.clientY
    const origin = unit.pose
    const memberIds = unit.members.map((m) => m.id)
    let moved = false
    let hoveredTarget: SlateUnit | null = null
    setInteractingUnit(unit.unitKey)

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      const { vw, vh } = viewportBounds()
      let nx = origin.x + dx
      let ny = origin.y + dy
      if (Math.abs(nx - PAD) < EDGE_SNAP) nx = PAD
      else if (Math.abs(nx + origin.w - (vw - PAD)) < EDGE_SNAP) nx = vw - PAD - origin.w
      if (Math.abs(ny - PAD) < EDGE_SNAP) ny = PAD
      else if (Math.abs(ny + origin.h - (vh - PAD)) < EDGE_SNAP) ny = vh - PAD - origin.h

      const nextPose = clampPose({ ...origin, x: nx, y: ny })
      updatePoses((cur) => {
        const copy = { ...cur }
        for (const mid of memberIds) copy[mid] = { ...(copy[mid] ?? nextPose), x: nextPose.x, y: nextPose.y }
        return copy
      }, false)

      hoveredTarget = findStackTarget(unit.unitKey, ev.clientX, ev.clientY)
      setStackDropUnit(hoveredTarget?.unitKey ?? null)
    }

    const onUp = () => {
      setInteractingUnit(null)
      setStackDropUnit(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)

      if (hoveredTarget) {
        const target = hoveredTarget
        const sid = target.stackId || `vnstack_${target.active.id}`
        const targetPose = target.pose
        const existingCount = target.members.length
        updatePoses((cur) => {
          const copy = { ...cur }
          target.members.forEach((m, i) => {
            copy[m.id] = {
              ...(copy[m.id] ?? targetPose),
              x: targetPose.x,
              y: targetPose.y,
              w: targetPose.w,
              h: targetPose.h,
              expanded: targetPose.expanded,
              stackId: sid,
              stackOrder: i
            }
          })
          memberIds.forEach((mid, i) => {
            copy[mid] = {
              ...(copy[mid] ?? targetPose),
              x: targetPose.x,
              y: targetPose.y,
              w: targetPose.w,
              h: targetPose.h,
              expanded: targetPose.expanded,
              stackId: sid,
              stackOrder: existingCount + i
            }
          })
          return copy
        }, true)
        setActiveStackTabs((prev) => ({ ...prev, [sid]: unit.active.id }))
        onFocusItem(unit.active.id)
      } else if (moved) {
        savePoses(posesKey, posesRef.current)
      } else {
        toggleExpand(unit)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startResize = (e: React.PointerEvent, edge: SlateResizeEdge, unit: SlateUnit) => {
    if (e.button !== 0 || maximizedUnit === unit.unitKey || !unit.pose.expanded) return
    e.preventDefault()
    e.stopPropagation()
    onFocusItem(unit.active.id)

    const axis = RESIZE_AXIS[edge]
    const startX = e.clientX
    const startY = e.clientY
    const origin = unit.pose
    const memberIds = unit.members.map((m) => m.id)
    setInteractingUnit(unit.unitKey)

    const onMove = (ev: PointerEvent) => {
      const dX = ev.clientX - startX
      const dY = ev.clientY - startY
      const { vw, vh } = viewportBounds()
      const maxW = Math.max(MIN_W, vw - PAD * 2)
      const maxH = Math.max(MIN_H, vh - PAD * 2)
      const rawW = origin.w + axis.dw * dX
      const clampedW = Math.min(maxW, Math.max(MIN_W, rawW))
      const actualDw = clampedW - origin.w
      const nextX = axis.dx ? origin.x - actualDw : origin.x
      const clampedH = Math.min(maxH, Math.max(MIN_H, origin.h + axis.dh * dY))
      const nextPose = clampPose({ ...origin, x: nextX, y: origin.y, w: clampedW, h: clampedH })
      updatePoses((cur) => {
        const copy = { ...cur }
        for (const mid of memberIds) {
          copy[mid] = { ...(copy[mid] ?? nextPose), x: nextPose.x, y: nextPose.y, w: nextPose.w, h: nextPose.h }
        }
        return copy
      }, false)
    }

    const onUp = () => {
      setInteractingUnit(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      savePoses(posesKey, posesRef.current)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const toggleExpand = (unit: SlateUnit) => {
    const nextExp = !unit.pose.expanded
    const memberIds = unit.members.map((m) => m.id)
    updatePoses((cur) => {
      const copy = { ...cur }
      for (const mid of memberIds) copy[mid] = { ...(copy[mid] ?? unit.pose), expanded: nextExp }
      return copy
    }, true)
  }

  const unstackActive = (unit: SlateUnit) => {
    if (!unit.stackId || unit.members.length <= 1) return
    const activeId = unit.active.id
    const remaining = unit.members.filter((m) => m.id !== activeId)
    const offsetPose = clampPose({ ...unit.pose, x: unit.pose.x + 28, y: unit.pose.y + 28, stackId: null, stackOrder: 0 })
    updatePoses((cur) => {
      const copy = { ...cur }
      copy[activeId] = offsetPose
      if (remaining.length === 1) {
        copy[remaining[0].id] = { ...(copy[remaining[0].id] ?? unit.pose), stackId: null, stackOrder: 0 }
      }
      return copy
    }, true)
    if (remaining.length > 1 && unit.stackId) {
      setActiveStackTabs((prev) => ({ ...prev, [unit.stackId!]: remaining[0].id }))
    }
    onFocusItem(activeId)
  }

  return createPortal(
    <>
      {units.map((unit) => {
        const isMax = maximizedUnit === unit.unitKey
        return (
          <div
            key={unit.unitKey}
            data-theme-studio={themeStudioScope ? '' : undefined}
            style={
              isMax
                ? undefined
                : {
                    position: 'fixed',
                    left: unit.pose.x,
                    top: unit.pose.y,
                    zIndex: zForUnit(unit)
                  }
            }
            onPointerDown={() => onFocusItem(unit.active.id)}
            className={isMax ? undefined : 'pointer-events-auto'}
          >
            <SlateContainer
              title={
                <span className="inline-flex items-center gap-1.5">
                  {unit.active.icon}
                  <span className="truncate">{unit.active.title}</span>
                </span>
              }
              tag={unit.active.tag}
              expanded={unit.pose.expanded}
              maximized={isMax}
              flush
              stackHighlight={stackDropUnit === unit.unitKey}
              stackTabs={unit.tabs}
              onSelectStackTab={(tabId) => {
                if (unit.stackId) setActiveStackTabs((prev) => ({ ...prev, [unit.stackId!]: tabId }))
                onFocusItem(tabId)
              }}
              width={unit.pose.w}
              height={unit.pose.h}
              interacting={interactingUnit === unit.unitKey}
              onToggleExpand={() => toggleExpand(unit)}
              onToggleMaximize={() => setMaximizedUnit((cur) => (cur === unit.unitKey ? null : unit.unitKey))}
              onHeaderPointerDown={(e) => startDrag(e, unit)}
              onResizePointerDown={(e, edge) => startResize(e, edge, unit)}
              onRemove={() => {
                if (isMax) setMaximizedUnit(null)
                onCloseItem(unit.active.id)
              }}
              actions={
                unit.tabs && unit.tabs.length > 1 ? (
                  <button
                    type="button"
                    title="Unstack this Slate tab into its own window"
                    onClick={(e) => {
                      e.stopPropagation()
                      unstackActive(unit)
                    }}
                    className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer"
                  >
                    <Ungroup className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
            >
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
                {unit.active.content}
              </div>
            </SlateContainer>
          </div>
        )
      })}
    </>,
    document.body
  )
}
