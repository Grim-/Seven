import type { MouseEvent, ReactNode } from 'react'

export function EntryHeader({ title, kind, onMenu, children }: { title: ReactNode; kind: string; onMenu?: (e: MouseEvent) => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/40 pb-2">
      <span onContextMenu={onMenu} className="text-[16px] font-semibold text-ink">
        {title}
      </span>
      <span className="font-label text-[10.5px] caps-14 text-faint">{kind}</span>
      <div className="ml-auto flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}
