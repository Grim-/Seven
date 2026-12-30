import { useState, type ReactNode } from 'react'
import { EmptyState, ListRow, PickerFrame } from '../ui'
import { KindRail } from '../../views/data/KindRail'
import { useLibrary } from '../../lib/library'
import { useViewPlace } from '../../lib/viewPlace'
import { kindUi } from '../../registries/kinds'
import { EverythingPicker } from './EverythingPicker'
import { KindPicker } from './KindPicker'

export interface ExplorerTab {
  id: string
  label: string
  icon: ReactNode
  node: ReactNode
}

/**
 * Pick anything from the library: kinds down the side, their entries as pictures, one search over it all.
 * With a kind open the search looks in that kind, and Tab (or the pill in the bar) switches it to everything.
 */
export function KindExplorer({
  id,
  onPick,
  onClose,
  footer,
  tabs = []
}: {
  id: string
  onPick: (kind: string, id: string) => void
  onClose?: () => void
  footer?: ReactNode
  tabs?: ExplorerTab[]
}) {
  const { sections } = useLibrary('', 0)
  const [current, setCurrent] = useViewPlace<string | null>(`${id}.kind`, null)
  const [closed, setClosed] = useViewPlace<string[]>(`${id}.closed`, [])
  const [everywhere, setEverywhere] = useState(false)
  const tab = tabs.find((t) => t.id === current)
  const ui = current ? kindUi(current) : null
  const shown = ui ? (ui.showsAs ?? current) : null
  const section = sections?.find((s) => s.kind === shown) ?? null
  const Picker = (shown ? kindUi(shown).picker : undefined) ?? KindPicker
  const place = tab?.label ?? (section ? (kindUi(section.kind).rail?.label ?? section.plural) : null)
  const shut = new Set(closed)
  const go = (to: string | null) => {
    setEverywhere(false)
    setCurrent(to)
  }

  return (
    <PickerFrame
      label={place && !everywhere ? place : 'Everything'}
      placeholder={place && !everywhere ? `Search ${place.toLowerCase()}, or #tag` : 'Search everything, or #tag'}
      scope={
        place
          ? {
              label: everywhere ? 'Everything' : place,
              active: !everywhere,
              title: everywhere ? `Searching everything. Tab for ${place} only` : `Searching ${place}. Tab for everything`,
              onToggle: () => setEverywhere(!everywhere)
            }
          : undefined
      }
      onClose={onClose}
      footer={footer}
      rail={
        <>
          {tabs.length > 0 && (
            <div className="shrink-0 pt-1.5">
              {tabs.map((t) => (
                <ListRow key={t.id} active={current === t.id && !everywhere} onClick={() => go(t.id)} icon={t.icon} title={t.label} />
              ))}
            </div>
          )}
          <KindRail
            sections={sections ?? []}
            current={tab && !everywhere ? '' : everywhere ? null : current}
            closed={shut}
            onPick={go}
            onPickEntry={onPick}
            onToggle={(g) => setClosed(shut.has(g) ? closed.filter((x) => x !== g) : [...closed, g])}
          />
        </>
      }
    >
      {everywhere || current === null ? (
        <EverythingPicker onPick={onPick} />
      ) : tab ? (
        tab.node
      ) : section ? (
        <Picker key={section.kind} section={section} onPick={onPick} />
      ) : sections === null ? (
        <div className="p-3 font-ui text-[11px] text-dim">Loading…</div>
      ) : (
        <EmptyState title="Pick a kind">Choose where to look from the list.</EmptyState>
      )}
    </PickerFrame>
  )
}
