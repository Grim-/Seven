import { BrowsePick } from '../ui'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useWorlds } from './Worlds'
import { useSheetWorld } from './useSheetWorld'

export function SheetWorldSelect({ sheet, className }: { sheet: string; className?: string }) {
  const list = useWorlds()
  const current = useSheetWorld(sheet)
  const change = (world: string | null) =>
    void (world ? engine('worlds.addCharacter', { id: world, sheet, map: null }) : engine('worlds.removeCharacter', { sheet })).catch(
      failed('Could not change the world')
    )
  return (
    <div className={className}>
      <BrowsePick
        value={current ?? null}
        placeholder="Not in a world"
        options={list.map((w) => ({ value: w.id, label: w.name, group: 'Worlds' }))}
        onChange={change}
      />
    </div>
  )
}
