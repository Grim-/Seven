import type { ReactNode } from 'react'

/** Stands in for something with no picture: the start of its text like a page, or its icon. */
export function PictureStandIn({ icon, text }: { icon: ReactNode; text?: string }) {
  if (text?.trim()) {
    return (
      <span className="flex h-full w-full flex-col gap-1.5 bg-accent/[0.05] p-2.5 text-accent">
        <span className="[&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        <span className="line-clamp-6 font-body text-[10.5px] leading-snug text-dim">{text}</span>
      </span>
    )
  }
  return <span className="flex h-full w-full items-center justify-center bg-accent/[0.05] text-accent [&_svg]:h-[34%] [&_svg]:w-[34%] [&_svg]:stroke-1">{icon}</span>
}
