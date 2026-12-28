import { useRef } from 'react'
import { cn } from '../../lib/cn'
import { Activity } from 'lucide-react'
import { useHasForm } from '../../lib/form'
import { useSheet } from '../../lib/sheet'
import { FLOAT_PANEL, FloatLayer, SegmentBar, Sheet } from '../ui'
import { NavBadge } from '../shell/NavBadge'
import { NavButton } from '../shell/NavButton'
import { WorkList } from './WorkList'
import { useShownWork, workProgress } from './shownWork'

/** The id of the work list's panel (`useSheet`). */
export const WORK_SHEET = 'work'

/**
 * The work mark in the taskbar: quiet when nothing runs; while work runs, how many and a thin bar of how far along they
 * are together. Click or right-click opens the work list (a panel on desktop, a sheet on phone and tablet).
 */
export function WorkIndicator() {
  const items = useShownWork()
  const sheet = useSheet(WORK_SHEET)
  const box = useRef<HTMLDivElement>(null)
  const sheets = useHasForm()
  const running = items.filter((item) => item.state === 'running')
  const failing = items.some((item) => item.state === 'failed')
  const title = running.length ? `${running.length} working: ${running.map((item) => item.label).join(', ')}` : 'Work'
  return (
    <div
      ref={box}
      className="relative flex items-stretch"
      onContextMenu={(e) => {
        e.preventDefault()
        sheet.show()
      }}
    >
      <NavButton label="Work" title={title} active={sheet.open} lit={running.length > 0 || failing} onClick={sheet.toggle}>
        <Activity />
        {running.length > 0 && <NavBadge count={running.length} />}
        {running.length > 0 && <SegmentBar value={workProgress(running)} thin segments={8} className="absolute inset-x-1.5 bottom-1.5" />}
      </NavButton>
      {sheets ? (
        <Sheet open={sheet.open} onClose={sheet.close} title="Work" bodyClassName="overflow-y-auto pb-2">
          <WorkList items={items} />
        </Sheet>
      ) : (
        sheet.open && (
          <FloatLayer
            anchor={box}
            onClose={sheet.close}
            side="top"
            align="end"
            className={cn(FLOAT_PANEL, 'overflow-y-auto max-h-[70vh] w-[24rem]')}
          >
            <WorkList items={items} />
          </FloatLayer>
        )
      )}
    </div>
  )
}
