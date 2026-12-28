import type { WorkItem } from '@shared/work'
import { cn } from '../../../lib/cn'
import { openMenu } from '../../ui'
import { itemProgress, workAmount } from '../../work/shownWork'
import { workActions } from '../../work/workActions'
import { InkStroke } from './InkStroke'

/** One line of stage work: what it does as a storybook line, how much, an ink stroke of how far, and its actions (`workActions`) as words and on right-click. */
function StageWorkLine({ item }: { item: WorkItem }) {
  const amount = workAmount(item)
  const actions = workActions(item)
  return (
    <div className="flex w-full flex-col items-center gap-1" onContextMenu={(e) => openMenu(e, item.label, actions)}>
      <div className="flex max-w-full items-baseline gap-2">
        <span className="stage-line-shadow truncate font-body text-[13.5px] italic text-ink phone:text-[12.5px]">{item.label}…</span>
        {amount && <span className="shrink-0 font-data text-[10.5px] text-faint">{amount}</span>}
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            title={`${action.label}: ${item.label.toLowerCase()}`}
            onClick={action.onSelect}
            className="shrink-0 cursor-pointer font-display text-[11px] italic text-dim transition-colors hover:text-accent focus-visible:text-accent touch:px-2 touch:py-1"
          >
            {action.label}
          </button>
        ))}
      </div>
      {item.phase && <span className="font-body text-[11.5px] italic text-dim">{item.phase}</span>}
      <InkStroke value={itemProgress(item)} className="w-40 phone:w-28" />
    </div>
  )
}

/**
 * Play's storybook note of the work behind the stage (`useStageWork`): frameless lines that fade in for work that runs on
 * and are gone when it ends. Nothing when nothing runs.
 */
export function StageWorkNote({ items, className }: { items: readonly WorkItem[]; className?: string }) {
  if (!items.length) return null
  return (
    <div data-canvas-ui className={cn('stage-fade-in pointer-events-auto flex w-full max-w-[34rem] flex-col items-center gap-2.5 px-4 phone:max-w-[92vw]', className)}>
      {items.map((item) => (
        <StageWorkLine key={item.id} item={item} />
      ))}
    </div>
  )
}
