import { CardFan } from '../../ui'
import type { LaunchFamily } from './launchItem'

/** The front of a type's tile: a few of its own things fanned out, or its icon when there are none to show. */
export function FamilyFace({ family }: { family: LaunchFamily }) {
  const { items, icon, title, browse } = family
  return (
    <span className="flex h-36 flex-col">
      {items.length ? (
        <CardFan className="min-h-0 flex-1">
          {items.slice(0, 3).map((item) => (
            <span key={item.key} className="block h-full w-full">
              {item.picture}
            </span>
          ))}
        </CardFan>
      ) : (
        <span className="shell-dots shell-holo-glyph flex min-h-0 flex-1 items-center justify-center [&_svg]:h-10 [&_svg]:w-10 [&_svg]:stroke-1">{icon}</span>
      )}
      <span className="relative z-[3] flex items-baseline justify-between gap-2 px-2.5 py-2">
        <span className="truncate font-heading text-[13px] font-semibold text-ink">{title}</span>
        <span className="shrink-0 font-data text-[11px] text-accent">{items.length || (browse ? '' : 'New')}</span>
      </span>
    </span>
  )
}
