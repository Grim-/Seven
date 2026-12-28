import { cleanDestination, destinationClass } from '@shared/game/crossing'
import { ChevronDown } from 'lucide-react'
import { NamedIcon, Popover } from '../../../../ui'
import { DestinationField } from '../../../../worlds/DestinationField'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../registry'

function DestinationPortEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const shown = shownValue(spec)
  const to = cleanDestination(value) ?? (shown?.kind === 'destination' ? shown.to : null)
  const field = <DestinationField value={to} onChange={onChange} />
  if (wide) return field
  const Class = to ? destinationClass(to.type) : undefined
  return (
    <Popover
      align="start"
      className="w-80 p-2.5"
      title={spec.hint ?? spec.label}
      triggerClassName="flex h-6 w-36 min-w-0 cursor-pointer items-center gap-1.5 border border-line/60 tone-well-40 px-1.5 font-ui text-[11px] hover:border-accent/70"
      trigger={
        <>
          {Class && <NamedIcon name={Class.ICON} className="h-3.5 w-3.5 shrink-0 text-accent" />}
          <span className={Class ? 'min-w-0 flex-1 truncate text-left text-ink' : 'min-w-0 flex-1 truncate text-left text-faint'}>{Class?.LABEL ?? 'Choose…'}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-dim" />
        </>
      }
    >
      {field}
    </Popover>
  )
}

registerPortEditor({ id: 'destination', component: DestinationPortEditor })
