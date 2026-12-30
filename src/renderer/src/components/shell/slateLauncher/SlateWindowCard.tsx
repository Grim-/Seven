import { cn } from '../../../lib/cn'
import { useScreenSlates, type ScreenSlate } from '../../../store/screenSlates'
import { useSlatePeek } from '../../../store/slatePeek'
import { LightCard, RowAction, openMenu } from '../../ui'
import { SlatePicture } from '../slates/SlatePicture'
import { slateActions } from './slateActions'

function stateOf(slate: ScreenSlate): string {
  if (!slate.open) return 'Put away'
  return slate.expanded ? 'On screen' : 'Folded'
}

/** One slate you have: its picture and name, with put away, fold and close always in reach. Pointing at it lights the slate itself. */
export function SlateWindowCard({ slate }: { slate: ScreenSlate }) {
  const peeked = useSlatePeek((s) => s.id === slate.id)
  const peek = useSlatePeek((s) => s.peek)
  const actions = slateActions(slate)

  return (
    <LightCard
      on={peeked}
      onPress={() => useScreenSlates.getState().activate(slate.id)}
      onPointerEnter={() => peek(slate.id)}
      onPointerLeave={() => peek(null)}
      onContextMenu={(e) => openMenu(e, slate.title, actions)}
      className="flex h-12 shrink-0 items-center gap-2 tone-well-60 pr-1.5"
    >
      <span className={cn('h-full w-16 shrink-0 overflow-hidden transition-opacity', !slate.open && 'opacity-40')}>
        <SlatePicture slate={slate} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate font-ui text-[12px] font-semibold', slate.open ? 'text-ink' : 'text-dim')}>{slate.title}</span>
        <span className={cn('block font-ui text-[10.5px]', slate.open ? 'text-accent' : 'text-faint')}>{stateOf(slate)}</span>
      </span>
      <span className="relative z-[3] flex" onClick={(e) => e.stopPropagation()}>
        {actions.map((a) => (
          <RowAction key={a.label} title={a.label} icon={a.icon} danger={a.danger} disabled={a.disabled} onClick={() => a.onSelect?.()} />
        ))}
      </span>
    </LightCard>
  )
}
