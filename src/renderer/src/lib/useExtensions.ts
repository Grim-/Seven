import { useMemo, useSyncExternalStore } from 'react'
import type { ExtensionRegistry, RegisteredExtension } from '@shared/extensions/registry'

/**
 * React hook subscribing to any `ExtensionRegistry<T>` so toolbars, pickers, and inspectors
 * automatically update whenever built-in or post-build runtime extensions register or reload.
 */
export function useExtensions<T extends RegisteredExtension>(
  registry: ExtensionRegistry<T>,
  predicate?: (item: T) => boolean
): readonly T[] {
  const all = useSyncExternalStore(
    (onChange) => registry.subscribe(onChange),
    () => registry.list(),
    () => registry.list()
  )
  return useMemo(() => (predicate ? all.filter(predicate) : all), [all, predicate])
}
