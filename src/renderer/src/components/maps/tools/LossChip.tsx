import type { ReactNode } from 'react'
import { Popover } from '../../ui'

/** What a proposed change to a map takes with it, in a few words; a click lists it (`children`, a row each) under `note`. */
export function LossChip({ label, title, note, children }: { label: string; title: string; note: string; children: ReactNode }) {
  return (
    <Popover
      align="center"
      side="bottom"
      className="w-72 p-2.5"
      title={title}
      trigger={
        <span className="inline-flex h-7 cursor-pointer items-center border border-alert/60 tone-well-70 px-2 font-data text-[11px] font-semibold text-alert hover:border-alert">{label}</span>
      }
    >
      <div className="flex max-h-64 flex-col gap-1 overflow-auto font-ui text-xs">
        <span className="text-dim">{note}</span>
        {children}
      </div>
    </Popover>
  )
}
