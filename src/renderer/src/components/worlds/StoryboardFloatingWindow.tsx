import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { GitBranch } from 'lucide-react'
import type { Storyboard, StoryNodeContext } from '@shared/game/storyboards'
import { useEscapeLayer } from '../../lib/escape'
import { peekViewPlace, setViewPlace } from '../../lib/viewPlace'
import { SlateContainer, type SlateResizeEdge } from '../entries/EntrySlate'
import { Input } from '../ui'
import { StoryboardGraphEditor } from './StoryboardGraphEditor'

interface WindowRect {
  x: number
  y: number
  w: number
  h: number
}

const PLACE_KEY = 'storyboardFloatingWindow.rect'
const MIN_W = 760
const MIN_H = 480
const PAD = 16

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

function clampRect(r: WindowRect): WindowRect {
  const { vw, vh } = viewportBounds()
  const maxW = Math.max(360, vw - PAD * 2)
  const maxH = Math.max(320, vh - PAD * 2)
  const w = Math.min(maxW, Math.max(Math.min(MIN_W, maxW), Math.round(r.w)))
  const h = Math.min(maxH, Math.max(Math.min(MIN_H, maxH), Math.round(r.h)))
  const x = Math.max(8, Math.min(Math.max(8, vw - w - 8), Math.round(r.x)))
  const y = Math.max(8, Math.min(Math.max(8, vh - 48), Math.round(r.y)))
  return { x, y, w, h }
}

function defaultRect(): WindowRect {
  const { vw, vh } = viewportBounds()
  const w = Math.min(1180, Math.round(vw * 0.84))
  const h = Math.min(760, Math.round(vh * 0.8))
  return clampRect({ x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2), w, h })
}

function loadRect(): WindowRect {
  const saved = peekViewPlace<Partial<WindowRect> | null>(PLACE_KEY, null)
  if (
    saved &&
    typeof saved.x === 'number' &&
    typeof saved.y === 'number' &&
    typeof saved.w === 'number' &&
    typeof saved.h === 'number'
  ) {
    return clampRect({ x: saved.x, y: saved.y, w: saved.w, h: saved.h })
  }
  return defaultRect()
}

function saveRect(rect: WindowRect): void {
  setViewPlace<WindowRect>(PLACE_KEY, rect)
}

interface Props {
  open: boolean
  title: string
  tag?: string
  worldId: string
  context?: StoryNodeContext
  board: Storyboard
  initialNodeId?: string | null
  focusSignal?: number
  onChangeBoard: (next: Storyboard) => void
  onClose: () => void
  /** Show an inline title input above the graph canvas (e.g. when creating or renaming an inline/modal board). */
  editableTitle?: boolean
  /** Extra action buttons placed inside the Slate title bar (e.g. Promote). */
  headerActions?: ReactNode
  /** Optional bottom action bar inside the Slate window (e.g. Save & Select). */
  footer?: ReactNode
}

/**
 * First-class floating Slate window for editing any inline, outcome, or linked Storyboard
 * directly over the Atlas, Map Editor, or Event Editor without leaving the active workspace.
 * Supports dragging, edge/corner resizing, collapsing to a compact Slate bar, and maximizing.
 */
export function StoryboardFloatingWindow({
  open,
  title,
  tag = 'STORYBOARD',
  worldId,
  context = 'trigger',
  board,
  initialNodeId = null,
  focusSignal = 0,
  onChangeBoard,
  onClose,
  editableTitle = false,
  headerActions,
  footer
}: Props) {
  const [rect, setRect] = useState<WindowRect>(() => loadRect())
  const [expanded, setExpanded] = useState(true)
  const [maximized, setMaximized] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const rectRef = useRef(rect)
  rectRef.current = rect

  const layer = useEscapeLayer(open && !maximized, onClose)

  useEffect(() => {
    if (!open) return
    setExpanded(true)
    setRect((prev) => clampRect(prev))
    const onResize = () => setRect((prev) => clampRect(prev))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open, focusSignal])

  if (!open) return null

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || maximized) return
    if ((e.target as HTMLElement).closest('button, [role="button"], a, input, select')) return
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const origin = rectRef.current
    let moved = false
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      const next = clampRect({ ...origin, x: origin.x + dx, y: origin.y + dy })
      rectRef.current = next
      setRect(next)
    }

    const onUp = () => {
      setInteracting(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (moved) saveRect(rectRef.current)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startResize = (e: React.PointerEvent, edge: SlateResizeEdge) => {
    if (e.button !== 0 || maximized || !expanded) return
    e.preventDefault()
    e.stopPropagation()
    const axis = RESIZE_AXIS[edge]
    const startX = e.clientX
    const startY = e.clientY
    const origin = rectRef.current
    setInteracting(true)

    const onMove = (ev: PointerEvent) => {
      const dX = ev.clientX - startX
      const dY = ev.clientY - startY
      const { vw, vh } = viewportBounds()
      const maxW = Math.max(360, vw - PAD * 2)
      const maxH = Math.max(320, vh - PAD * 2)
      const minW = Math.min(MIN_W, maxW)
      const minH = Math.min(MIN_H, maxH)

      const rawW = origin.w + axis.dw * dX
      const clampedW = Math.min(maxW, Math.max(minW, rawW))
      const actualDw = clampedW - origin.w
      const nextX = axis.dx ? origin.x - actualDw : origin.x
      const clampedH = Math.min(maxH, Math.max(minH, origin.h + axis.dh * dY))

      const next = clampRect({ x: nextX, y: origin.y, w: clampedW, h: clampedH })
      rectRef.current = next
      setRect(next)
    }

    const onUp = () => {
      setInteracting(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      saveRect(rectRef.current)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return createPortal(
    <div
      style={
        maximized
          ? undefined
          : {
              position: 'fixed',
              left: rect.x,
              top: rect.y,
              zIndex: 100 + layer
            }
      }
      className={maximized ? undefined : 'pointer-events-auto'}
    >
      <SlateContainer
        title={
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3 w-3 shrink-0 text-accent" />
            <span className="truncate">{title || board.title || 'Storyboard'}</span>
          </span>
        }
        tag={tag}
        expanded={expanded}
        maximized={maximized}
        flush
        width={rect.w}
        height={rect.h}
        interacting={interacting}
        onToggleExpand={() => setExpanded((v) => !v)}
        onToggleMaximize={() => setMaximized((v) => !v)}
        onHeaderPointerDown={startDrag}
        onResizePointerDown={startResize}
        onRemove={onClose}
        actions={headerActions}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
          {editableTitle && (
            <div className="flex shrink-0 items-center gap-2 border-b border-line/45 tone-panel-70 px-3 py-1.5">
              <span className="shrink-0 font-label text-[10px] caps-12 text-dim">Title</span>
              <Input
                value={board.title}
                onChange={(e) => onChangeBoard({ ...board, title: e.target.value })}
                placeholder="Storyboard title"
                className="h-7 max-w-sm text-[12px]"
              />
            </div>
          )}
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <StoryboardGraphEditor
              key={board.id}
              worldId={worldId}
              context={context}
              embeddedBoard={board}
              initialNodeId={initialNodeId}
              onChangeEmbeddedBoard={onChangeBoard}
              hideBoardBar
            />
          </div>
          {footer && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line/50 tone-panel-85 px-3 py-2">
              {footer}
            </div>
          )}
        </div>
      </SlateContainer>
    </div>,
    document.body
  )
}
