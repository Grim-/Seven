import { ExtensionRegistry } from '@shared/extensions/registry'
import type { PaintMode } from './PaintMode'

/** Paint's modes, from `paintModes/defs/` and from Modules. */
export const paintModeRegistry = new ExtensionRegistry<PaintMode>('paintModes')

export function registerPaintMode(mode: PaintMode, ownerId?: string | null): () => void {
  return paintModeRegistry.register(mode, ownerId ?? null)
}

/** The mode with this id, or null when none is installed (a Module's mode that was taken away). */
export function findPaintMode(id: string): PaintMode | null {
  return paintModeRegistry.get(id) ?? null
}
