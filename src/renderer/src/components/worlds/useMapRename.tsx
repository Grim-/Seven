import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import type { MenuItem } from '../ui'
import type { ChipRename } from './MapChip'

/** Renaming a world's maps in place on their chips: what each chip is given, and the menu item that starts it. */
export function useMapRename(world: string): { chip: (map: string) => ChipRename; item: (map: string) => MenuItem } {
  const [renaming, setRenaming] = useState<string | null>(null)
  return {
    chip: (map) => ({
      open: renaming === map,
      onOpen: (open) => setRenaming(open ? map : null),
      onName: (name) => void engine('worlds.renameMap', { id: world, map, name }).catch(failed('Could not rename the map'))
    }),
    item: (map) => ({ label: 'Rename', icon: <Pencil />, onSelect: () => setRenaming(map) })
  }
}
