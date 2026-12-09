import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Maximize2, Minimize2, PanelRightOpen } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '../../lib/cn'
import { EditorSlate } from './EditorSlate'

/**
 * How a cramped field gets more room:
 * - `grow`: the field itself animates open where it stands, so what you are editing never moves.
 * - `slate`: an editor slate floats in beside it (movable, resizable, never blocking the screen),
 *   for a field with no room to grow into.
 * - `auto`: grows where there is room for it, otherwise opens the slate.
 */
export type RoomyMode = 'grow' | 'slate' | 'auto'

export interface RoomyProps {
  /** What the slate is titled, and what the expand button says it opens. */
  label: string
  mode?: RoomyMode
  /** The field's own height when closed; any CSS length. Leave it out to keep the field's natural height. */
  height?: string
  /** How tall `grow` opens to. */
  grownHeight?: string
  className?: string
  /** Told when the field gains or gives back its room, e.g. to save what was typed when the slate closes. */
  onOpenChange?: (open: boolean) => void
  /** `open` is true while the field has its full room, so a control can show more of itself. */
  children: (open: boolean, room: 'closed' | 'grown' | 'slate') => ReactNode
}

type Room = 'closed' | 'grown' | 'slate'

const GROW_MIN_WIDTH = 280
const GROW_MIN_SPACE = 300

function hasRoomToGrow(el: HTMLElement | null): boolean {
  if (!el || el.closest('[data-roomy="slate"]')) return false
  const at = el.getBoundingClientRect()
  return at.width >= GROW_MIN_WIDTH && window.innerHeight - at.top >= GROW_MIN_SPACE
}

function CornerButton({ title, onClick, children }: { title: string; onClick: (e: MouseEvent) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation()
        onClick(e)
      }}
      className="flex h-5 w-5 items-center justify-center border border-line/50 tone-panel-80 text-faint opacity-60 transition-opacity hover:border-accent hover:text-accent hover:opacity-100 focus-visible:opacity-100 group-hover/roomy:opacity-100 touch:opacity-100 cursor-pointer"
    >
      {children}
    </button>
  )
}

/**
 * Gives any field room to work in. Wrap a control and it gains an expand button: the field either
 * grows where it stands or opens in a slate, whichever suits the space it is in (shift-click always
 * opens the slate, and a grown field can still be popped out into one).
 */
export function Roomy({ label, mode = 'grow', height, grownHeight = '22rem', className, onOpenChange, children }: RoomyProps) {
  const [room, setRoomState] = useState<Room>('closed')
  const id = useId()
  const frame = useRef<HTMLDivElement>(null)
  const setRoom = (next: Room) => {
    setRoomState(next)
    if ((next === 'closed') !== (room === 'closed')) onOpenChange?.(next !== 'closed')
  }

  useEffect(() => {
    if (room !== 'grown') return
    const away = (e: PointerEvent) => {
      const target = e.target as Element | null
      if (frame.current?.contains(target) || target?.closest?.('[data-layer], [data-seven-menu]')) return
      setRoomState('closed')
      onOpenChange?.(false)
    }
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !frame.current?.contains(document.activeElement)) return
      setRoomState('closed')
      onOpenChange?.(false)
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [room, onOpenChange])

  const expand = (e: MouseEvent) => {
    if (room !== 'closed') return setRoom('closed')
    const grow = !e.shiftKey && (mode === 'grow' || (mode === 'auto' && hasRoomToGrow(frame.current)))
    setRoom(grow ? 'grown' : 'slate')
  }

  return (
    <div ref={frame} data-roomy="off" className={cn('group/roomy relative flex min-h-0 flex-col', className)}>
      <div className="absolute right-1 top-1 z-[2] flex gap-0.5">
        {room === 'grown' && (
          <CornerButton title={`Pop ${label} out into a slate`} onClick={() => setRoom('slate')}>
            <PanelRightOpen className="h-3 w-3" />
          </CornerButton>
        )}
        <CornerButton
          title={room === 'closed' ? `Expand ${label}${mode === 'slate' ? '' : ' · shift-click for a slate'}` : `Shrink ${label}`}
          onClick={expand}
        >
          {room === 'closed' ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
        </CornerButton>
      </div>
      <motion.div
        layout
        animate={{ height: room === 'grown' ? grownHeight : (height ?? 'auto') }}
        initial={false}
        transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.6 }}
        className="flex min-h-0 flex-1 flex-col overflow-hidden [&>*]:h-full [&>*]:min-h-0 [&>*]:flex-1"
      >
        {room === 'slate' ? <div className="min-h-9 w-full border border-dashed border-accent/50 tone-well-40" /> : children(room === 'grown', room === 'grown' ? 'grown' : 'closed')}
      </motion.div>
      <EditorSlate
        key={id}
        label={label}
        open={room === 'slate'}
        onClose={() => setRoom('closed')}
        anchor={() => frame.current?.getBoundingClientRect() ?? null}
        footer={<span>Saves into the field as you type</span>}
      >
        <div className="flex min-h-0 flex-1 flex-col [&>*]:h-full [&>*]:min-h-0 [&>*]:flex-1">{children(true, 'slate')}</div>
      </EditorSlate>
    </div>
  )
}
