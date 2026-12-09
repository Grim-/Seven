import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { InfoTip } from './InfoTip'
import { Roomy, type RoomyMode } from './Roomy'

interface FieldProps {
  label: string
  hint?: ReactNode
  tip?: string
  error?: string | null
  className?: string
  aside?: ReactNode
  group?: boolean
  /**
   * Give this field room to work in: `grow` opens it where it stands, `slate` opens a slate for a
   * field with nowhere to grow. `roomyHeight` / `roomyGrownHeight` set the two sizes.
   */
  roomy?: RoomyMode
  roomyHeight?: string
  roomyGrownHeight?: string
  children: ReactNode
}

export function Field({
  label,
  hint,
  tip,
  error,
  className,
  aside,
  group = false,
  roomy,
  roomyHeight,
  roomyGrownHeight,
  children
}: FieldProps) {
  const Tag = roomy || group ? 'div' : 'label'
  return (
    <Tag className={cn('flex flex-col gap-1.5', className)}>
      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-label text-[10.5px] font-semibold caps-14 text-accent-soft">{label}</span>
          <InfoTip title={label} text={tip} />
        </span>
        {aside}
      </span>
      {roomy ? (
        <Roomy
          label={label}
          mode={roomy}
          height={roomyHeight ?? '6rem'}
          {...(roomyGrownHeight ? { grownHeight: roomyGrownHeight } : {})}
        >
          {() => children}
        </Roomy>
      ) : (
        children
      )}
      {error ? (
        <span className="text-[12px] text-alert">{error}</span>
      ) : hint ? (
        <span className="text-[12px] leading-snug text-dim">{hint}</span>
      ) : null}
    </Tag>
  )
}
