import type { ComponentType } from 'react'
import type { ComponentDef } from '@shared/game/core'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

export interface PartExtraProps {
  def: ComponentDef
  onChange: (next: ComponentDef) => void
}

/** Extra controls a component type's card shows, keyed by that type. */
interface PartExtra extends RegisteredExtension {
  readonly id: string
  readonly Component: ComponentType<PartExtraProps>
}

export const partExtraRegistry = new ExtensionRegistry<PartExtra>('partExtras')

export function registerPartExtra(type: string, Component: ComponentType<PartExtraProps>, ownerId?: string): () => void {
  return partExtraRegistry.register({ id: type, Component }, ownerId)
}

export function partExtra(type: string): ComponentType<PartExtraProps> | undefined {
  return partExtraRegistry.get(type)?.Component
}
