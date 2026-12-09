import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Minimize2 } from 'lucide-react'
import { EditorSlate } from './EditorSlate'

/**
 * Every text field in the app gets room to work in, without each one wiring it up. While a field is
 * hovered or has focus an expand button sits in its corner: a text box grows where it stands, a one-line field
 * (or a box with no room to grow, or shift-click) opens in an editor slate.
 *
 * A field chooses for itself with `data-roomy`: `grow`, `slate`, or `off` (also honoured on any
 * ancestor, for a surface that has its own way of making room).
 */
type Field = HTMLTextAreaElement | HTMLInputElement
type RoomMode = 'grow' | 'slate'

const TEXT_TYPES = new Set(['text', 'url', 'email', ''])
/** Narrower than this and the button would cover what is being typed. */
const MIN_WIDTH = 120

function isRoomyField(el: EventTarget | null): el is Field {
  if (el instanceof HTMLInputElement) {
    if (!TEXT_TYPES.has(el.type) || el.getAttribute('role') === 'combobox' || el.hasAttribute('aria-autocomplete')) return false
  } else if (!(el instanceof HTMLTextAreaElement)) {
    return false
  }
  if (el.readOnly || el.disabled) return false
  if (el.closest('[data-roomy="off"]')) return false
  return el.getBoundingClientRect().width >= MIN_WIDTH
}

function modeOf(el: Field, forceSlate: boolean): RoomMode {
  if (forceSlate) return 'slate'
  const own = el.closest('[data-roomy]')?.getAttribute('data-roomy')
  if (own === 'grow' || own === 'slate') return own
  if (!(el instanceof HTMLTextAreaElement)) return 'slate'
  const max = parseFloat(getComputedStyle(el).maxHeight)
  return Number.isFinite(max) && max <= el.clientHeight + 4 ? 'slate' : 'grow'
}

function labelOf(el: Field): string {
  const named = el.getAttribute('aria-label') || el.placeholder || el.closest('label')?.textContent || el.name
  return named?.trim().slice(0, 60) || 'Text'
}

/** Writes through the element's own value setter and fires `input`, so React's onChange sees it. */
function writeBack(el: Field, value: string): void {
  if (!el.isConnected) return
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Text boxes grown in place, with the height they had before. */
const grown = new WeakMap<HTMLTextAreaElement, string>()

function toggleGrow(el: HTMLTextAreaElement): void {
  const before = grown.get(el)
  el.style.transition = 'height 220ms cubic-bezier(0.16, 1, 0.3, 1)'
  if (before !== undefined) {
    el.style.height = before
    grown.delete(el)
    return
  }
  grown.set(el, el.style.height)
  const room = Math.min(window.innerHeight * 0.6, Math.max(el.scrollHeight + 12, el.clientHeight * 2))
  el.style.height = `${Math.round(room)}px`
}

interface Editing {
  el: Field
  label: string
  text: string
}

export function FieldRoomHost() {
  const [focused, setFocused] = useState<Field | null>(null)
  const [hovered, setHovered] = useState<Field | null>(null)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const field = focused ?? hovered
  const setField = (el: Field | null) => {
    setFocused(el)
    setHovered(null)
  }

  useEffect(() => {
    const focusIn = (e: FocusEvent) => setFocused(isRoomyField(e.target) ? e.target : null)
    const focusOut = (e: FocusEvent) => {
      if (e.relatedTarget && e.relatedTarget === button.current) return
      if (e.target instanceof HTMLTextAreaElement && grown.has(e.target)) toggleGrow(e.target)
      setFocused((cur) => (cur === e.target ? null : cur))
    }
    const over = (e: PointerEvent) => {
      if (e.target === button.current) return
      setHovered(isRoomyField(e.target) ? e.target : null)
    }
    document.addEventListener('focusin', focusIn)
    document.addEventListener('focusout', focusOut)
    document.addEventListener('pointerover', over)
    return () => {
      document.removeEventListener('focusin', focusIn)
      document.removeEventListener('focusout', focusOut)
      document.removeEventListener('pointerover', over)
    }
  }, [])

  // Follow the field while it moves (scrolling, a growing box, a resizing pane), redrawing only when it does.
  useEffect(() => {
    if (!field) return setRect(null)
    let frame = 0
    let last = ''
    const loop = () => {
      if (!field.isConnected) return setField(null)
      const at = field.getBoundingClientRect()
      const key = `${at.left}:${at.top}:${at.right}:${at.height}`
      if (key !== last) {
        last = key
        setRect(at)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [field])

  const open = (el: Field, forceSlate: boolean) => {
    if (modeOf(el, forceSlate) === 'grow' && el instanceof HTMLTextAreaElement) {
      toggleGrow(el)
      return
    }
    setEditing({ el, label: labelOf(el), text: el.value })
  }

  const close = () => {
    const el = editing?.el
    setEditing(null)
    if (el?.isConnected) el.focus()
  }

  const multiline = field instanceof HTMLTextAreaElement
  const isGrown = multiline && grown.has(field)

  return (
    <>
      {field &&
        rect &&
        !editing &&
        createPortal(
          <button
            ref={button}
            type="button"
            tabIndex={-1}
            data-roomy="off"
            title={isGrown ? 'Shrink back' : multiline ? 'Give this more room · shift-click to edit in a slate' : 'Edit in a slate with room to work'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => open(field, e.shiftKey)}
            style={{ left: rect.right - 22, top: multiline ? rect.top + 3 : rect.top + rect.height / 2 - 9 }}
            className="fixed z-[97] flex h-[18px] w-[18px] items-center justify-center border border-line/50 tone-panel-80 text-faint opacity-70 transition-opacity hover:border-accent hover:text-accent hover:opacity-100 cursor-pointer"
          >
            {isGrown ? <Minimize2 className="h-2.5 w-2.5" /> : <Maximize2 className="h-2.5 w-2.5" />}
          </button>,
          document.body
        )}
      <EditorSlate
        label={editing?.label ?? 'Text'}
        open={!!editing}
        onClose={close}
        anchor={() => (editing?.el.isConnected ? editing.el.getBoundingClientRect() : null)}
        footer={<span>Saves into the field as you type</span>}
      >
        {editing && (
          <textarea
            autoFocus
            value={editing.text}
            onChange={(e) => {
              const oneLine = !(editing.el instanceof HTMLTextAreaElement)
              const text = oneLine ? e.target.value.replace(/\r?\n/g, ' ') : e.target.value
              setEditing({ ...editing, text })
              writeBack(editing.el, text)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !(editing.el instanceof HTMLTextAreaElement)) {
                e.preventDefault()
                close()
              }
            }}
            className="min-h-0 w-full flex-1 resize-none border border-line/55 tone-well-70 px-3 py-2 font-body text-[13.5px] leading-relaxed text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />
        )}
      </EditorSlate>
    </>
  )
}
