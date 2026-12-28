import { destinationClass, destinationClasses, type DestinationRecord } from '@shared/game/crossing'
import { cn } from '../../lib/cn'
import { ParamFields } from '../game/ParamFields'
import { NamedIcon } from '../ui'

/** Somewhere in a world people can be sent: what kind of place it is, then which one. Its world is the one it is used in. */
export function DestinationField({ value, onChange, className }: { value: DestinationRecord | null; onChange: (value: DestinationRecord | null) => void; className?: string }) {
  const Class = value ? destinationClass(value.type) : undefined
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="grid grid-cols-3 gap-1">
        {destinationClasses().map((c) => {
          const picked = c === Class
          return (
            <button
              key={c.type}
              type="button"
              title={c.DESCRIPTION}
              aria-pressed={picked}
              onClick={() => onChange(picked ? null : { type: c.type })}
              className={cn(
                'flex min-w-0 cursor-pointer flex-col items-center gap-1 border px-1 py-1.5 text-center font-ui text-[10.5px] leading-tight transition-colors',
                picked ? 'border-accent bg-accent/15 text-ink' : 'border-line/50 tone-well-70 text-dim hover:border-accent hover:text-ink'
              )}
            >
              <NamedIcon name={c.ICON} className="h-4 w-4" />
              {c.LABEL}
            </button>
          )
        })}
      </div>
      {value && Class && Object.keys(Class.PARAMS).length > 0 && (
        <ParamFields dense schema={Class.PARAMS} values={value} onChange={(next) => onChange({ ...next, type: value.type })} />
      )}
    </div>
  )
}
