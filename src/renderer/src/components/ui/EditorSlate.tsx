import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useEscapeLayer } from '../../lib/escape'
import { useEditorSlates } from '../../store/editorSlates'
import { useScreenSlates } from '../../store/screenSlates'

const GAP = 8
const MIN_W = 380
const MAX_W = 560
const H = 340

/** The workspace between the title bar and the taskbar: a slate opened outside it cannot be grabbed. */
function workspace(): DOMRect {
  return document.getElementById('seven-main-workspace')?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

/** Beside the field that opened it: below it when there is room, otherwise above, always inside the workspace. */
function frameBeside(field: DOMRect | null): { x: number; y: number; w: number; h: number } {
  const room = workspace()
  const w = Math.min(Math.max(field?.width ?? MIN_W, MIN_W), MAX_W, room.width - GAP * 2)
  const h = Math.min(H, room.height - GAP * 2)
  const clampX = (x: number) => Math.min(Math.max(x, room.left + GAP), room.right - w - GAP)
  const clampY = (y: number) => Math.min(Math.max(y, room.top + GAP), room.bottom - h - GAP)
  if (!field) return { x: clampX(room.right - w - GAP), y: clampY(room.top + GAP), w, h }
  const below = field.bottom + GAP
  const y = below + h <= room.bottom - GAP ? below : field.top - GAP - h
  return { x: clampX(field.left), y: clampY(y), w, h }
}

/**
 * Room to edit a field in: a real screen slate (moves, snaps, stacks, resizes and maximizes like every
 * other slate, and blocks nothing behind it), opened right beside the field. The field is drawn into
 * the slate from where it lives, so it keeps its links, hints and saving. Esc or Ctrl+Enter leaves it.
 * The slate only exists while it is open.
 */
export function EditorSlate({
  label,
  open,
  onClose,
  anchor,
  footer,
  children
}: {
  label: string
  open: boolean
  onClose: () => void
  /** Where the field that opened it is, so the slate opens beside it. */
  anchor?: () => DOMRect | null
  footer?: ReactNode
  children: ReactNode
}) {
  const [id, setId] = useState<string | null>(null)
  const mount = useEditorSlates((s) => (id ? s.mounts[id] : undefined))
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const labelRef = useRef(label)
  labelRef.current = label
  const anchorRef = useRef(anchor)
  anchorRef.current = anchor
  useEscapeLayer(open, onClose)

  useEffect(() => {
    if (!open) return
    const slates = useScreenSlates.getState()
    const sid = slates.add({ kind: 'editor' }, labelRef.current)
    useEditorSlates.getState().claim(sid)
    slates.place(sid, frameBeside(anchorRef.current?.() ?? null))
    setId(sid)
    const stop = useScreenSlates.subscribe((s) => {
      if (!s.slates.some((v) => v.id === sid)) onCloseRef.current()
    })
    return () => {
      stop()
      useEditorSlates.getState().release(sid)
      useScreenSlates.getState().close(sid)
      setId(null)
    }
  }, [open])

  useEffect(() => {
    if (id) useScreenSlates.getState().place(id, { title: label })
  }, [id, label])

  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
      e.preventDefault()
      e.stopPropagation()
      onCloseRef.current()
    }
  }

  if (!open || !mount) return null
  return createPortal(
    <div onKeyDown={keys} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1">{children}</div>
      <div className="flex shrink-0 items-center gap-2 border-t border-line/40 px-1 pt-1.5 text-[10.5px] text-dim">
        {footer}
        <span className="ml-auto shrink-0 text-faint">Esc or Ctrl+Enter to leave</span>
      </div>
    </div>,
    mount
  )
}
