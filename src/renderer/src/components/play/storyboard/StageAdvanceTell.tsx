import { ChevronsDown } from 'lucide-react'
import { motion } from 'motion/react'
import { useAdvanceTell } from './advanceTell'

/** Subtle stage cue: a soft pulsing mark when a click moves on, a hairline progress bar for a timed hold. */
export function StageAdvanceTell() {
  const tell = useAdvanceTell()
  if (!tell) return null
  if (tell.kind === 'click') {
    return (
      <motion.div
        key={tell.token}
        aria-label="Click to continue"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0.25, 0.7, 0.25], y: [0, 2, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: 0.35 }}
        className="pointer-events-none absolute bottom-3 right-4 z-[14] text-accent drop-shadow"
      >
        <ChevronsDown className="h-4 w-4" />
      </motion.div>
    )
  }
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[14] h-[2px] bg-line/25">
      <motion.div
        key={tell.token}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: tell.ms / 1000, ease: 'linear' }}
        className="h-full origin-left bg-accent/60"
      />
    </div>
  )
}
