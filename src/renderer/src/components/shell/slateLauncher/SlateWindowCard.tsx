import { Eye, EyeOff, Layers, X } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { useScreenSlates, type ScreenSlate } from '../../../store/screenSlates'
import { openMenu } from '../../ui'
import { slateBodyUi } from '../slates'

function stateOf(slate: ScreenSlate): { label: string; live: boolean } {
  if (!slate.open) return { label: 'Away', live: false }
  if (!slate.expanded) return { label: 'Folded', live: false }
  return { label: 'Open', live: true }
}

/**
 * One slate in the launcher, like a taskbar window: click brings it back fully open and in front (or
 * puts it away when it already is), the cross closes it, right-click offers the same.
 */
export function SlateWindowCard({ slate }: { slate: ScreenSlate }) {
  const ui = slateBodyUi(slate.body)
  const state = stateOf(slate)
  const { activate, toggle, close } = useScreenSlates.getState()

  return (
    <div
      role="button"
      tabIndex={0}
      title={state.live ? 'Put away · right-click for more' : 'Bring back fully open · right-click for more'}
      onClick={() => activate(slate.id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), activate(slate.id))}
      onContextMenu={(e) =>
        openMenu(e, slate.title, [
          { label: state.live ? 'Put away' : 'Bring back', icon: state.live ? <EyeOff /> : <Eye />, onSelect: () => (state.live ? toggle(slate.id) : activate(slate.id)) },
          { label: 'Close this slate', danger: true, onSelect: () => close(slate.id) }
        ])
      }
      className={cn(
        'group/win relative flex min-w-0 items-center gap-2.5 border p-2 transition-colors cursor-pointer',
        state.live ? 'border-accent/55 bg-accent/[0.07] hover:bg-accent/[0.12]' : 'border-line/50 tone-well-50 hover:border-line-hover'
      )}
    >
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center border [&>svg]:h-4 [&>svg]:w-4', state.live ? 'border-accent/60 text-accent' : 'border-line/60 text-dim')}>
        {ui?.icon ?? <Layers />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-ui text-[12px] font-semibold text-ink">{slate.title}</span>
        <span className="flex items-center gap-1.5 font-label text-[9px] caps-10">
          <span className="text-faint">{ui?.tag ?? 'SLATE'}</span>
          <span className={state.live ? 'text-accent' : 'text-dim'}>· {state.label}</span>
        </span>
      </span>
      <button
        type="button"
        title="Close this slate"
        onClick={(e) => {
          e.stopPropagation()
          close(slate.id)
        }}
        className="flex h-6 w-6 shrink-0 items-center justify-center text-faint opacity-0 transition-opacity hover:text-alert group-hover/win:opacity-100 focus-visible:opacity-100 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
