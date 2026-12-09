import { useMemo } from 'react'
import type { EventName } from '@shared/protocol'
import { failed } from './notify'
import { useLive } from './useLive'
import { toast } from '../store/toasts'

interface LibraryItem {
  id: string
  name: string
}

/**
 * A vault-saved library of named presets (one JSON file each) merged with built-ins: lists live from `changed`,
 * saves (renaming via `previousId`) and deletes with toasts. Built-ins come after the user's own.
 */
export function useVaultLibrary<T extends LibraryItem>(lib: {
  noun: string
  changed: EventName
  builtins: readonly T[]
  list: () => Promise<T[]>
  save: (item: T, previousId?: string | null) => Promise<T>
  remove: (id: string) => Promise<boolean>
}) {
  const custom = useLive<T[]>(lib.list, lib.changed) ?? []
  const all = useMemo<T[]>(() => [...custom, ...lib.builtins], [custom, lib.builtins])

  const save = async (item: T, previousId?: string | null): Promise<T | null> => {
    try {
      const saved = await lib.save(item, previousId)
      toast.success(`${lib.noun} Saved`, `Saved "${saved.name}" to the vault`)
      return saved
    } catch (err) {
      failed(`Could not save ${lib.noun.toLowerCase()}`)(err)
      return null
    }
  }

  const remove = async (item: Pick<T, 'id' | 'name'>): Promise<void> => {
    try {
      await lib.remove(item.id)
      toast.info(`${lib.noun} Deleted`, `Removed "${item.name}"`)
    } catch (err) {
      failed(`Could not delete ${lib.noun.toLowerCase()}`)(err)
    }
  }

  return { items: all, custom, save, remove }
}
