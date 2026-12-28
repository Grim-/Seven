import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { componentsFor, pieceName } from '@shared/game/core'
import { CascadingPickerMenu, NamedIcon, Popover, type CascadingPickerItem } from '../../ui'
import { primaryCapabilityOf } from '@shared/game/capabilities'
import { partIcon } from './partInfo'

export function PartPicker({ host, onPick }: { host: string; onPick: (type: string) => void }) {
  const fits = useMemo(() => componentsFor(host).filter((Class) => !Class.AUTHORING), [host])

  const items = useMemo<CascadingPickerItem[]>(
    () =>
      fits.map((Class) => {
        const group = primaryCapabilityOf(Class)
        return {
          id: Class.type,
          value: Class.type,
          label: pieceName(Class.type),
          description: Class.NOT_BUILT ? `${Class.DESCRIPTION} Not built yet: ${Class.NOT_BUILT}` : Class.DESCRIPTION,
          group: group.label,
          groupOrder: group.order,
          tone: group.tone,
          icon: <NamedIcon name={partIcon(Class)} className="h-3.5 w-3.5" />
        }
      }),
    [fits]
  )

  if (!fits.length) return null

  return (
    <Popover
      align="start"
      className="overflow-visible overflow-y-visible border-0 bg-transparent p-0 shadow-none backdrop-blur-none"
      triggerClassName="inline-flex items-center gap-2 self-start border border-dashed border-ink/15 px-2.5 py-1.5 font-label text-[10.5px] font-bold caps-12 text-dim hover:border-accent hover:text-accent"
      trigger={
        <>
          <Plus className="h-3 w-3" />
          Add piece
        </>
      }
    >
      {(close) => (
        <CascadingPickerMenu
          title="Add piece"
          placeholder="Search pieces…"
          emptyText="No matching pieces."
          items={items}
          maxHeight={380}
          onPick={(type) => {
            onPick(type)
            close()
          }}
          onClose={close}
        />
      )}
    </Popover>
  )
}
