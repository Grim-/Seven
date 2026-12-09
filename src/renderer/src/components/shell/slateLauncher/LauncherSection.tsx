import type { ReactNode } from 'react'

/** A titled block in the slate launcher, with an optional count or action on the right. */
export function LauncherSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <header className="flex items-center gap-2 px-0.5">
        <span className="font-label text-[10px] font-bold caps-14 text-accent-soft">{title}</span>
        <span className="h-px flex-1 bg-line/40" />
        {aside}
      </header>
      {children}
    </section>
  )
}
