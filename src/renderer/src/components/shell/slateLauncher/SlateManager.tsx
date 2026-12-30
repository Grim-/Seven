import { useEffect } from 'react'
import { Eye, EyeOff, LayoutGrid, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { workspaceRect } from '../../../lib/slateFrame'
import { useScreenSlates } from '../../../store/screenSlates'
import { useSlatePeek } from '../../../store/slatePeek'
import { RowAction, askConfirm, openMenu, type MenuItem } from '../../ui'
import { SlateWindowCard } from './SlateWindowCard'

/** The slates you have, each to bring back, put away or close, and all of them at once. */
export function SlateManager() {
  const slates = useScreenSlates((s) => s.slates)
  const { showAll, tile, close } = useScreenSlates.getState()
  const showing = slates.filter((s) => s.open).length

  useEffect(() => () => useSlatePeek.getState().peek(null), [])

  const arrange = () => {
    const room = workspaceRect()
    tile({ x: room.x, y: room.y, w: room.width, h: room.height })
  }
  const actions: MenuItem[] = [
    { label: 'Lay them out side by side', icon: <LayoutGrid />, disabled: !showing, onSelect: arrange },
    showing
      ? { label: 'Put them all away', icon: <EyeOff />, onSelect: () => showAll(false) }
      : { label: 'Bring them all back', icon: <Eye />, disabled: !slates.length, onSelect: () => showAll(true) },
    {
      label: 'Close them all',
      icon: <Trash2 />,
      danger: true,
      disabled: !slates.length,
      onSelect: () => askConfirm('Close every slate?', `${slates.length} will go, along with any widgets they hold.`, 'Close them all', () => slates.forEach((s) => close(s.id)))
    }
  ]

  return (
    <div
      onContextMenu={(e) => !e.defaultPrevented && openMenu(e, 'Your slates', actions)}
      className="flex min-h-0 w-[21rem] shrink-0 flex-col gap-2.5 border-r border-line/50 p-3 phone:w-full phone:border-b phone:border-r-0"
    >
      <div className="flex items-center">
        <span className="flex-1 font-ui text-[12px] font-semibold text-ink">{slates.length ? `${showing} of ${slates.length} on screen` : 'No slates yet'}</span>
        {actions.map((a) => (
          <RowAction key={a.label} title={a.label} icon={a.icon} danger={a.danger} disabled={a.disabled} onClick={() => a.onSelect?.()} />
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto phone:max-h-52">
        <AnimatePresence initial={false}>
          {slates.map((slate) => (
            <motion.div key={slate.id} layout exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
              <SlateWindowCard slate={slate} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
