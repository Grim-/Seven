import type { ReactNode } from 'react'

/** The strip at the top of a map editor's canvas holding something under review (an import, a proposed change). */
export function MapReviewStrip({ children }: { children: ReactNode }) {
  return (
    <div
      data-slate-avoid="top"
      className="pointer-events-auto absolute left-1/2 top-11 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 border border-accent/45 tone-panel-95 px-2 py-1 shadow-panel phone:w-max phone:max-w-[calc(100vw-1rem)]"
    >
      {children}
    </div>
  )
}
