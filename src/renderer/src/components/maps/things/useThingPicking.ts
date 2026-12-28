import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { Bounds, Point } from '@shared/shapes'
import { useEscapeLayer } from '../../../lib/escape'
import { spotOver } from '../../space/boxFrame'
import { linkableThing, thingsAt, type MapThing } from './registry'

export interface PickChipState {
  at: Point
  index: number
  count: number
  label: string
}

interface Options {
  /** The map's box, which the element with these handlers covers. */
  area: Bounds
  enabled: boolean
  things: () => MapThing[]
  selection: string[]
  onSelection?: (keys: string[]) => void
  onSelectionMenu?: (e: MouseEvent, keys: string[]) => void
  wireDrag?: (from: string, to: string) => void
  intercept?: (thing: MapThing) => boolean
  /** Dragging one of several picked things moves them all; `done` is true on release. */
  onMoveSelection?: (keys: string[], by: Point, done: boolean) => void
  /** Takes a click at this spot (map pixels) before any thing under it; true when it did. */
  claim?: (at: Point) => boolean
}

const SAME_SPOT = 5
const CLICK_SLOP = 4

export function useThingPicking({ area, enabled, things, selection, onSelection, onSelectionMenu, wireDrag, intercept, onMoveSelection, claim }: Options) {
  const group = useRef<{ from: Point; x: number; y: number; by: Point; moved: boolean } | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const last = useRef<{ x: number; y: number; keys: string; index: number } | null>(null)
  const [chip, setChip] = useState<PickChipState | null>(null)

  useEscapeLayer(Boolean(onSelection && selection.length), () => onSelection?.([]))

  const mapPoint = (e: MouseEvent): Point => spotOver(e.currentTarget, area, e)
  const skip = (e: MouseEvent) => !enabled || Boolean((e.target as Element).closest('[data-keep]'))
  const choose = (e: MouseEvent, list: MapThing[], advance: boolean): number => {
    const keys = list.map((t) => t.key).join('|')
    const l = last.current
    const same = l !== null && l.keys === keys && Math.hypot(e.clientX - l.x, e.clientY - l.y) < SAME_SPOT
    const index = same ? (advance ? (l.index + 1) % list.length : l.index) : 0
    last.current = { x: e.clientX, y: e.clientY, keys, index }
    return index
  }

  const source = useRef<string | null>(null)
  const onPointerMove = (e: PointerEvent) => {
    const g = group.current
    if (!g || !onMoveSelection) return
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= CLICK_SLOP) return
    g.moved = true
    const p = mapPoint(e)
    g.by = { x: p.x - g.from.x, y: p.y - g.from.y }
    onMoveSelection(selection, g.by, false)
  }

  const onPointerUpCapture = (e: PointerEvent) => {
    const g = group.current
    group.current = null
    if (g?.moved) onMoveSelection?.(selection, g.by, true)
    const from = source.current
    source.current = null
    if (!wireDrag || !from || !down.current || Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) <= CLICK_SLOP) return
    const to = thingsAt(things(), mapPoint(e)).find(t => linkableThing(t.key))
    if (to && from !== to.key) wireDrag(from, to.key)
  }

  const onPointerDownCapture = (e: PointerEvent) => {
    source.current = null
    if (wireDrag && !skip(e) && e.button === 0) {
      source.current = thingsAt(things(), mapPoint(e)).find(t => linkableThing(t.key))?.key ?? null
      if (source.current) {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
      }
    }
    group.current = null
    if (!source.current && onMoveSelection && !skip(e) && e.button === 0 && !e.ctrlKey && !e.metaKey && selection.length > 1) {
      const top = thingsAt(things(), mapPoint(e))[0]
      if (top && selection.includes(top.key)) {
        group.current = { from: mapPoint(e), x: e.clientX, y: e.clientY, by: { x: 0, y: 0 }, moved: false }
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
      }
    }
    down.current = { x: e.clientX, y: e.clientY }
  }

  const onClickCapture = (e: MouseEvent) => {
    if (skip(e)) return
    const d = down.current
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_SLOP) return
    if (claim?.(mapPoint(e))) {
      e.stopPropagation()
      last.current = null
      setChip(null)
      return
    }
    const list = thingsAt(things(), mapPoint(e))
    if (!list.length) {
      last.current = null
      setChip(null)
      return
    }
    e.stopPropagation()
    const index = choose(e, list, true)
    const thing = list[index]
    setChip(list.length > 1 ? { at: mapPoint(e), index, count: list.length, label: thing.label } : null)
    if (intercept?.(thing)) return
    if ((e.ctrlKey || e.metaKey) && onSelection) {
      onSelection(selection.includes(thing.key) ? selection.filter((k) => k !== thing.key) : [...selection, thing.key])
      return
    }
    thing.pick(e)
    onSelection?.([thing.key])
  }

  const onContextMenuCapture = (e: MouseEvent) => {
    if (skip(e)) return
    const list = thingsAt(things(), mapPoint(e))
    if (!list.length) return
    e.preventDefault()
    e.stopPropagation()
    const thing = list[choose(e, list, false)]
    if (onSelectionMenu && selection.length > 1 && selection.includes(thing.key)) {
      onSelectionMenu(e, selection)
      return
    }
    thing.menu?.(e)
  }

  const clearChip = () => {
    last.current = null
    setChip(null)
  }

  return { handlers: { onPointerDownCapture, onPointerMove, onPointerUpCapture, onClickCapture, onContextMenuCapture }, chip, clearChip }
}
