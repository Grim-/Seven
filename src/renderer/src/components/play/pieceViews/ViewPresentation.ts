import { ExtensionRegistry } from '@shared/extensions/registry'
import type { OpenedPieceView, RegisteredPieceView } from './registry'

/**
 * Extensible presentation kind for diegetic `PieceView`s (e.g. `window`, `stage`, `overlay`).
 * New presentation ways register as subclasses without touching a closed union.
 */
export abstract class ViewPresentation {
  abstract readonly id: string
  abstract canPresent(entry: RegisteredPieceView): boolean
  abstract present(opened: OpenedPieceView, entry: RegisteredPieceView): void
}

export const viewPresentationRegistry = new ExtensionRegistry<ViewPresentation>('view presentation')

export function registerViewPresentation(presentation: ViewPresentation, owner?: string): () => void {
  return viewPresentationRegistry.register(presentation, owner)
}
