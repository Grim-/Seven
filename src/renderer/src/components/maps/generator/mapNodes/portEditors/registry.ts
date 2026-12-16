import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphInputSpec } from '@shared/graphTypes'

export interface PortEditorProps {
  spec: GraphInputSpec
  /** The input's inline value as stored (`inlineKey(port)`), or undefined while it holds its default. */
  value: unknown
  /** Stores a new inline value, in the form the type's `inline` reads back. */
  onChange: (raw: unknown) => void
}

/** The control drawn in an unwired input's own port row, chosen by its type's `widget`. */
export interface PortEditorDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<PortEditorProps>
}

export const portEditorRegistry = new ExtensionRegistry<PortEditorDef>('mapPortEditors')
export const registerPortEditor = (def: PortEditorDef) => portEditorRegistry.register(def)
