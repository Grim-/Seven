import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

/** Opens and closes its content smoothly to its natural height. `id` tells one content from the next. */
export function Expand({ open, id, onOpened, children }: { open: boolean; id?: string; onOpened?: () => void; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key={id ?? 'open'}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          onAnimationComplete={onOpened}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
