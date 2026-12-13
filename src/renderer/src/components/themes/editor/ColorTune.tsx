import { RotateCcw } from 'lucide-react'
import { HexColor } from '../../ui'
import { cn } from '../../../lib/cn'

export function ColorTune({
  label,
  hint,
  value,
  fallback,
  alpha = false,
  onChange
}: {
  label: string
  hint?: string
  value: string | null
  fallback?: string
  alpha?: boolean
  onChange: (v: string | null) => void
}) {
  const changed = value !== null
  return (
    <div
      data-setting={label}
      data-changed={changed}
      title={hint}
      className={cn(
        'grid min-h-7 min-w-0 grid-cols-[7.25rem_minmax(0,1fr)] items-center gap-x-2 py-0.5',
        changed && 'border-l-2 border-l-accent pl-1.5'
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate font-ui text-[11.5px] text-ink/90" title={label}>
          {label}
        </span>
        {changed && (
          <button
            type="button"
            title={`Reset ${label}`}
            onClick={() => onChange(null)}
            className="flex h-4 w-4 shrink-0 items-center justify-center text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </span>
      <HexColor value={value} placeholder={fallback} alpha={alpha} onChange={onChange} />
    </div>
  )
}
