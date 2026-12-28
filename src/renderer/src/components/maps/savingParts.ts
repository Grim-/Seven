import type { MapEdit } from '@shared/mapLayers'
import type { MapData } from '@shared/maps'
import { windowWork } from '../../store/work'

/** How many chunks an edit writes. */
const partCount = (edit: MapEdit): number => Object.values(edit.parts).reduce((sum, keys) => sum + Object.keys(keys).length, 0)

/**
 * Writes an edit to `map` (`write`), reported as work on the map, in chunks; `routed` when whoever awaits it routes a
 * failure itself (the work then only shows it failed).
 */
export function savingParts<R>(map: MapData, edit: MapEdit, write: () => Promise<R>, routed: boolean): Promise<R> {
  const total = partCount(edit)
  return windowWork.run(
    { label: `Saving ${map.name}`, area: 'maps', unit: 'chunks', total, subject: map.id },
    async (work) => {
      const saved = await write()
      work.step(total)
      return saved
    },
    routed
  )
}
