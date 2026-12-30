import { useRef } from 'react'
import { Plus } from 'lucide-react'
import { moveGridFocus } from '../../../lib/gridArrowKeys'
import { useOnScreen } from '../../../lib/useOnScreen'
import { LightCard, openMenu } from '../../ui'
import { launch, type LaunchFamily, type LaunchItem } from './launchItem'

function LaunchCard({ item, fresh = false }: { item: LaunchItem; fresh?: boolean }) {
  const face = useRef<HTMLSpanElement>(null)
  const seen = useOnScreen(face)
  return (
    <LightCard
      data-grid-cell
      tilt
      title={item.title}
      onPress={() => launch(item.open)}
      onContextMenu={(e) => (item.onMenu ? item.onMenu(e) : openMenu(e, item.title, [{ label: 'Open as a slate', onSelect: () => launch(item.open) }]))}
      className={fresh ? 'border-dashed bg-accent/[0.06]' : 'tone-bg-95'}
    >
      <span ref={face} className="block aspect-[4/3] w-full overflow-hidden">
        {seen && item.picture}
      </span>
      <span className="block px-2 py-1.5">
        <span className="block truncate font-ui text-[11.5px] font-semibold text-ink">{item.title}</span>
        {item.detail && <span className="block truncate font-ui text-[10.5px] text-faint">{item.detail}</span>}
      </span>
    </LightCard>
  )
}

/** Everything of one type as picture cards, a new one first; arrow keys move between them. */
export function LaunchGrid({ family }: { family: LaunchFamily }) {
  const { create, items } = family
  return (
    <div onKeyDown={moveGridFocus} className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
      {create && (
        <LaunchCard
          fresh
          item={{
            key: 'new',
            title: create.title,
            picture: (
              <span className="flex h-full w-full items-center justify-center text-accent">
                <Plus className="h-7 w-7" strokeWidth={1.25} />
              </span>
            ),
            open: create.open
          }}
        />
      )}
      {items.map((item) => (
        <LaunchCard key={item.key} item={item} />
      ))}
    </div>
  )
}
