import { useMemo } from 'react'
import { KindShell } from '../ui'
import { useKindEntries } from '../../views/data/useKindEntries'
import type { KindPickerProps } from '../../registries/kinds'
import { ENTRY_LAYOUTS, kindItem } from '../../lib/kindItem'

export function KindPicker({ section, onPick }: KindPickerProps) {
  const list = useKindEntries(section.kind)
  const items = useMemo(() => (list ?? []).map((h) => kindItem(section, h)), [list, section])
  if (list === null) return <div className="p-3 font-ui text-[11px] text-dim">Loading…</div>
  return (
    <KindShell
      id={`choose.${section.kind}`}
      layouts={ENTRY_LAYOUTS}
      items={items}
      onOpen={(item) => {
        const hit = list.find((h) => h.id === item.key)
        if (hit) onPick(hit.kind, hit.id)
      }}
      dragOut
      empty={`No ${section.plural.toLowerCase()} yet.`}
    />
  )
}
