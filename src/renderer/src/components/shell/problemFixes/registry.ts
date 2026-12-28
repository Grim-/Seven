import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

/** Something the app can do about a problem the engine reported, named by the problem's `fix.id`. */
export interface ProblemFixDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly icon: ComponentType
  /** Does it, with what the problem gave; the problem is dismissed once it is done. */
  run: (args: Record<string, string>) => Promise<unknown>
}

export const problemFixRegistry = new ExtensionRegistry<ProblemFixDef>('problemFixes')

export function registerProblemFix(def: ProblemFixDef, ownerId?: string | null): () => void {
  return problemFixRegistry.register(def, ownerId ?? null)
}
