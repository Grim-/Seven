import { useEffect, useRef, useState, type RefObject } from 'react'
import { stepRow } from '../../lib/gridStep'
import type { PickerFacts, PickerState } from './pickerContext'

const SIDEWAYS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 }
const ROWS: Readonly<Record<string, boolean>> = { ArrowUp: false, ArrowDown: true }

const itemsIn = (scroller: HTMLElement) => [...scroller.querySelectorAll<HTMLElement>('[data-shell-item]')]
const keyOf = (el: HTMLElement) => el.dataset.shellItem ?? ''

/**
 * Joins a list to the picker around it: tells the search bar what it has, and lets the arrow keys and
 * Enter work from the search bar. Gives the item Enter would open (the first match while searching).
 */
export function usePickerList(picker: PickerState | null, scroller: RefObject<HTMLElement | null>, shown: string[], facts: PickerFacts, open: (key: string) => void): string | null {
  const [moved, setMoved] = useState<string | null>(null)
  const searching = Boolean(picker && (picker.query.trim() || picker.types.length || picker.tags.length))
  const at = !picker ? null : moved && shown.includes(moved) ? moved : searching ? (shown[0] ?? null) : null
  const { typeOptions, tagOptions, count, total } = facts
  const publish = picker?.publish
  const keys = picker?.keys

  useEffect(() => publish?.({ typeOptions, tagOptions, count, total }), [publish, typeOptions, tagOptions, count, total])
  useEffect(() => setMoved(null), [picker?.query])

  const live = useRef({ at, moved, shown, open })
  live.current = { at, moved, shown, open }

  useEffect(() => {
    if (!keys) return
    const go = (key: string | null | undefined) => {
      if (!key) return
      setMoved(key)
      const el = scroller.current && itemsIn(scroller.current).find((x) => keyOf(x) === key)
      el?.scrollIntoView({ block: 'nearest' })
    }
    const mine = {
      move: (key: string) => {
        const { at, moved, shown } = live.current
        const box = scroller.current
        if (!box) return false
        if (key in SIDEWAYS) {
          if (!moved) return false
          go(shown[shown.indexOf(moved) + SIDEWAYS[key]])
          return true
        }
        if (!(key in ROWS)) return false
        const boxes = itemsIn(box).map((el) => {
          const { left, top, width } = el.getBoundingClientRect()
          return { key: keyOf(el), left, top, width }
        })
        const top = box.getBoundingClientRect().top
        const here = at && boxes.some((b) => b.key === at) ? at : null
        go(here ? stepRow(boxes, here, ROWS[key]) : boxes.find((b) => b.top >= top)?.key)
        return true
      },
      open: () => {
        const { at, open } = live.current
        if (at) open(at)
        return Boolean(at)
      }
    }
    keys.current = mine
    return () => {
      if (keys.current === mine) keys.current = null
    }
  }, [keys, scroller])

  return at
}
