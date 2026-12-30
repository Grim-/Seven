import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '../../lib/cn'
import { useEscapeLayer } from '../../lib/escape'
import { skinSurface } from '../skins/skinSurface'
import { closeAllFloatLayers } from './FloatLayer'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  footer?: ReactNode
  wide?: boolean
  width?: number
  bodyClassName?: string
  /** A frosted window with no title bar or margins, always the same height: a picker (`PickerFrame`) fills it. */
  glass?: boolean
  children: ReactNode
}

export function Modal({ open, title, onClose, footer, wide, width, bodyClassName, glass = false, children }: ModalProps) {
  const layer = useEscapeLayer(open, onClose)
  useEffect(() => {
    if (open) closeAllFloatLayers()
  }, [open])

  return createPortal(
    <AnimatePresence>
    {open && (
    <motion.div
      data-layer
      {...skinSurface('dialog-backdrop')}
      className={cn('fixed inset-0 flex items-center justify-center tablet:p-2 phone:p-0', glass ? 'bg-scrim/35 backdrop-blur-[calc(var(--panel-blur)*2)]' : 'bg-scrim/70 backdrop-blur-[var(--panel-blur)]')}
      style={{ zIndex: 100 + layer }}
      onMouseDown={onClose}
      onContextMenu={(e) => {
        e.preventDefault()
        onClose()
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 0.15 }}
    >
      <motion.div
        {...skinSurface(glass ? 'picker' : 'dialog')}
        aria-label={title}
        style={width ? { width: `min(${width}px, 96vw)` } : undefined}
        className={cn('flex max-h-[92vh] flex-col', glass ? 'h-[min(52rem,88vh)] overflow-hidden rounded-[var(--radius-panel)] border border-line/60 tone-bg-70 shadow-[0_24px_80px_color-mix(in_srgb,var(--color-shade)_70%,transparent)] tablet:h-full' : 'record',!(wide || width) && 'w-[min(520px,92vw)]', wide && 'w-[min(1240px,96vw)]', wide || width ? 'tablet:w-full' : 'tablet:w-[520px]', 'tablet:max-h-full tablet:max-w-full phone:h-full phone:max-h-none phone:w-full phone:pt-[env(safe-area-inset-top)]')}
        onMouseDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4 }}
        transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.6 }}
      >
        {!glass && (
          <div className="record-header flex shrink-0 items-center justify-between">
            <span>{title}</span>
            <button className="text-dim hover:text-alert touch:-my-2 touch:flex touch:h-10 touch:w-10 touch:items-center touch:justify-end" onClick={onClose}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className={cn('relative z-[2] min-h-0 flex-1 overflow-y-auto font-body text-[13.5px] text-ink', bodyClassName ?? (glass ? 'flex flex-col overflow-hidden' : 'p-4'))}>{children}</div>
        {footer && <div className="relative z-[2] flex justify-end gap-2 shrink-0 border-t border-line/60 px-4 py-3 tablet:flex-wrap phone:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </motion.div>
    </motion.div>
    )}
    </AnimatePresence>,
    document.body
  )
}
