import type { ReactNode } from 'react'

/** The large picture at the top of a studio card: the kind's own preview, or its icon when it has none. */
export function StudioPreview({ thumb, icon, live, badge, corner }: { thumb?: (live: boolean) => ReactNode; icon?: ReactNode; live: boolean; badge?: string; corner?: ReactNode }) {
  return (
    <div className="relative h-44 w-full shrink-0 overflow-hidden border-b border-line/40 bg-bg tablet:h-40 phone:h-36">
      {thumb ? (
        thumb(live)
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-accent/14 via-transparent to-accent/4 text-accent transition-colors group-hover:from-accent/22 [&_svg]:h-12 [&_svg]:w-12">
          {icon}
        </div>
      )}
      {badge && (
        <span className="pointer-events-none absolute left-2 top-2 border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-data text-[9px] font-bold uppercase text-accent">
          {badge}
        </span>
      )}
      {corner && <div className="absolute right-2 top-2 flex items-center gap-1">{corner}</div>}
    </div>
  )
}
