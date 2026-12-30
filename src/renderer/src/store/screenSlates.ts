import { create } from 'zustand'
import { tileFrames, type SlateFrame } from '../lib/slateFrame'
import type { SlateSnapZone } from '../lib/slateSnap'
import { peekViewPlace, setViewPlace } from '../lib/viewPlace'
import { usePlaces } from './places'

/** What a slate is showing. Each kind registers how it draws itself; nothing here knows the kinds. */
export interface SlateBody {
  kind: string
  [field: string]: unknown
}

/** Something kept on top of the workspace while the view beneath it changes. */
export interface ScreenSlate {
  id: string
  body: SlateBody
  title: string
  x: number
  y: number
  w: number
  h: number
  /** A closed slate keeps its place and its contents; it is only out of sight. */
  open: boolean
  expanded: boolean
  maximized: boolean
  /** Slates sharing a stack share one window and show as tabs in its header. */
  stack: string | null
  z: number
  /** The half, quarter or full zone it was dropped into, if it is snapped. */
  snapped?: SlateSnapZone | null
  /** Its size before it snapped, so dragging it out of the zone gives it back. */
  restore?: { w: number; h: number } | null
}

const KEY = 'screenSlates'
const MIN_W = 320
const MIN_H = 220

interface ScreenSlateState {
  slates: ScreenSlate[]
  /** Which slate of each stack is the one on show. */
  fronts: Record<string, string>
  add: (body: SlateBody, title: string) => string
  close: (id: string) => void
  toggle: (id: string) => void
  /** Like a taskbar button: brings it back fully open and in front, or puts it away if it already is. */
  activate: (id: string) => void
  raise: (id: string) => void
  place: (id: string, patch: Partial<ScreenSlate>) => void
  stackOnto: (id: string, onto: string) => void
  unstack: (id: string) => void
  front: (id: string) => void
  /** Brings every slate back, or puts every one away. */
  showAll: (open: boolean) => void
  /** Lays the slates on screen out side by side in this room, each in its own window. */
  tile: (room: SlateFrame) => void
}

/**
 * Enforces stack invariants so a slate can never get trapped in a phantom or 1-member stack:
 * - Closed/hidden slates (`open: false`) are detached from stacks.
 * - Any stack with fewer than 2 open members is dissolved (`stack: null`).
 */
function normalizeStacks(slates: ScreenSlate[]): ScreenSlate[] {
  const counts = new Map<string, number>()
  for (const s of slates) {
    if (s.open && s.stack) counts.set(s.stack, (counts.get(s.stack) ?? 0) + 1)
  }
  let changed = false
  const out = slates.map((s) => {
    if (!s.stack) return s
    if (!s.open || (counts.get(s.stack) ?? 0) < 2) {
      changed = true
      return { ...s, stack: null }
    }
    return s
  })
  return changed ? out : slates
}

function keep(slates: ScreenSlate[]): ScreenSlate[] {
  const clean = normalizeStacks(slates)
  setViewPlace(KEY, clean)
  return clean
}

const topZ = (slates: ScreenSlate[]): number => slates.reduce((z, s) => Math.max(z, s.z), 0)

/** Every open slate sharing a window with this one, in the order they were added. */
export function stackOf(slates: ScreenSlate[], slate: ScreenSlate): ScreenSlate[] {
  if (!slate.stack) return [slate]
  const members = slates.filter((s) => s.open && s.stack === slate.stack)
  return members.length > 1 ? members : [slate]
}

export function frontOf(state: { slates: ScreenSlate[]; fronts: Record<string, string> }, slate: ScreenSlate): ScreenSlate {
  const members = stackOf(state.slates, slate)
  const wanted = slate.stack ? state.fronts[slate.stack] : slate.id
  return members.find((s) => s.id === wanted) ?? members[0]
}

export const useScreenSlates = create<ScreenSlateState>((set, get) => ({
  slates: normalizeStacks(peekViewPlace<ScreenSlate[]>(KEY, [])),
  fronts: {},
  add: (body, title) => {
    const id = `slate-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const count = get().slates.length
    set((s) => ({
      slates: keep([
        ...s.slates,
        {
          id,
          body,
          title,
          x: 72 + (count % 6) * 28,
          y: 72 + (count % 6) * 28,
          w: 460,
          h: 520,
          open: true,
          expanded: true,
          maximized: false,
          stack: null,
          z: topZ(s.slates) + 1
        }
      ])
    }))
    return id
  },
  close: (id) => set((s) => ({ slates: keep(s.slates.filter((v) => v.id !== id)) })),
  toggle: (id) =>
    set((s) => {
      const z = topZ(s.slates) + 1
      return { slates: keep(s.slates.map((v) => (v.id === id ? { ...v, open: !v.open, z: v.open ? v.z : z } : v))) }
    }),
  activate: (id) =>
    set((s) => {
      const slate = s.slates.find((v) => v.id === id)
      if (!slate) return s
      const top = topZ(s.slates)
      const inFront = !slate.stack || frontOf(s, slate).id === id
      if (slate.open && slate.expanded && slate.z === top && inFront) {
        return { slates: keep(s.slates.map((v) => (v.id === id ? { ...v, open: false } : v))) }
      }
      const lift = new Set(stackOf(s.slates, slate).map((v) => v.id))
      return {
        slates: keep(
          s.slates.map((v) => (v.id === id ? { ...v, open: true, expanded: true, z: top + 1 } : lift.has(v.id) ? { ...v, expanded: true, z: top + 1 } : v))
        ),
        fronts: slate.stack ? { ...s.fronts, [slate.stack]: id } : s.fronts
      }
    }),
  raise: (id) =>
    set((s) => {
      const slate = s.slates.find((v) => v.id === id)
      if (!slate || slate.z === topZ(s.slates)) return s
      const z = topZ(s.slates) + 1
      const lift = new Set(stackOf(s.slates, slate).map((v) => v.id))
      return { slates: keep(s.slates.map((v) => (lift.has(v.id) ? { ...v, z } : v))) }
    }),
  place: (id, patch) =>
    set((s) => {
      const slate = s.slates.find((v) => v.id === id)
      if (!slate) return s
      const moved = new Set(stackOf(s.slates, slate).map((v) => v.id))
      const size = {
        ...(patch.w === undefined ? {} : { w: Math.max(MIN_W, patch.w) }),
        ...(patch.h === undefined ? {} : { h: Math.max(MIN_H, patch.h) })
      }
      const shared = { x: patch.x, y: patch.y, expanded: patch.expanded, maximized: patch.maximized, snapped: patch.snapped, restore: patch.restore, ...size }
      return {
        slates: keep(
          s.slates.map((v) => {
            if (v.id === id) return { ...v, ...patch, ...size }
            if (!moved.has(v.id)) return v
            return {
              ...v,
              ...Object.fromEntries(Object.entries(shared).filter(([, value]) => value !== undefined))
            }
          })
        )
      }
    }),
  stackOnto: (id, onto) =>
    set((s) => {
      const target = s.slates.find((v) => v.id === onto)
      const slate = s.slates.find((v) => v.id === id)
      if (!target || !slate || id === onto) return s
      const stack = target.stack ?? `stack-${target.id}`
      const place = { x: target.x, y: target.y, w: target.w, h: target.h, expanded: target.expanded, maximized: target.maximized }
      return {
        slates: keep(
          s.slates.map((v) =>
            v.id === onto ? { ...v, stack } : v.id === id ? { ...v, ...place, stack, open: true, z: target.z } : v
          )
        ),
        fronts: { ...s.fronts, [stack]: id }
      }
    }),
  unstack: (id) =>
    set((s) => {
      const slate = s.slates.find((v) => v.id === id)
      if (!slate?.stack) return s
      const rest = s.slates.filter((v) => v.stack === slate.stack && v.id !== id)
      const lone = rest.length === 1 ? rest[0].id : null
      return {
        slates: keep(
          s.slates.map((v) =>
            v.id === id
              ? { ...v, stack: null, x: slate.x + 24, y: slate.y + 24, z: topZ(s.slates) + 1 }
              : v.id === lone
                ? { ...v, stack: null }
                : v
          )
        )
      }
    }),
  front: (id) =>
    set((s) => {
      const slate = s.slates.find((v) => v.id === id)
      if (!slate?.stack) return s
      return {
        slates: slate.open ? s.slates : keep(s.slates.map((v) => (v.id === id ? { ...v, open: true } : v))),
        fronts: { ...s.fronts, [slate.stack]: id }
      }
    }),
  showAll: (open) => set((s) => ({ slates: keep(s.slates.map((v) => (v.open === open ? v : { ...v, open }))) })),
  tile: (room) =>
    set((s) => {
      const frames = tileFrames(s.slates.filter((v) => v.open).length, room)
      let next = 0
      return {
        slates: keep(
          s.slates.map((v) => {
            if (!v.open) return v
            const at = frames[next++]
            return { ...v, x: at.x, y: at.y, w: Math.max(MIN_W, at.w), h: Math.max(MIN_H, at.h), stack: null, expanded: true, maximized: false, snapped: null, restore: null }
          })
        )
      }
    })
}))

// Places arrive from the engine after the store is made, so take what was remembered then.
usePlaces.subscribe((s, prev) => {
  if (s.loaded === prev.loaded || !s.loaded || useScreenSlates.getState().slates.length) return
  const saved = normalizeStacks(peekViewPlace<ScreenSlate[]>(KEY, []))
  if (saved.length) useScreenSlates.setState({ slates: saved })
})
