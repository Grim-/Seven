import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

export interface ParamControlProps {
  value: string
  label: string
  args?: Record<string, unknown>
  /** The choice field's own options. */
  options?: readonly { value: string; label: string; hint?: string }[]
  onChange: (next: string) => void
}

/** A rich visual picker a schema `choice` field can name through `control.id` instead of the default option list. */
export interface ParamControlDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<ParamControlProps>
}

export const paramControlRegistry = new ExtensionRegistry<ParamControlDef>('paramControls')

export function registerParamControl(def: ParamControlDef, ownerId?: string | null): () => void {
  return paramControlRegistry.register(def, ownerId ?? null)
}
