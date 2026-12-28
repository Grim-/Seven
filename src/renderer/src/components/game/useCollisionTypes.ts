import { useMemo, useSyncExternalStore } from 'react'
import { collisionTypeRegistry, listCollisionTypes, type CollisionTypeDef } from '@shared/game/collisionTypes'
import type { BrowseOption } from '../ui'

const subscribe = (listener: () => void) => collisionTypeRegistry.subscribe(listener)

/** Registered collision type definitions, live-updated if a Module adds or removes one. */
export function useCollisionTypeDefs(): readonly CollisionTypeDef[] {
  return useSyncExternalStore(subscribe, listCollisionTypes)
}

/** Every collision type as a choice, None ('': walk over it) first: for pickers, menus and chips alike. */
export function useCollisionTypes(): BrowseOption[] {
  const defs = useCollisionTypeDefs()
  return useMemo(
    () => [
      { value: '', label: 'None', group: 'Collision', note: 'Walk over it' },
      ...defs.map((t) => ({ value: t.id, label: t.label, group: 'Collision', note: t.description }))
    ],
    [defs]
  )
}

/** A collision type's name, or the id itself when the game has no such type. */
export const collisionLabel = (types: readonly BrowseOption[], id: string): string => types.find((t) => t.value === id)?.label ?? id
