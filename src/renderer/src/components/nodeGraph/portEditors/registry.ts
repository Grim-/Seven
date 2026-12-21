import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphValue, MapInputSpec } from '@shared/graphTypes'

export interface PortEditorProps {
  spec: MapInputSpec
  /** The input's inline value as stored (`inlineKey(port)`), or undefined while it holds its default. */
  value: unknown
  /** Stores a new inline value, in the form the type's `inline` reads back. */
  onChange: (raw: unknown) => void
}

/** The control drawn in an unwired input's own port row, chosen by its type's `widget`. */
export interface PortEditorDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<PortEditorProps>
  /** Reads the control's effective default inline value when nothing is stored on the node yet (used by Copy Property). */
  readonly readDefault?: (spec: MapInputSpec) => unknown
}

/** What an input's control shows while it holds nothing of its own: its default, else its placeholder. */
export const shownValue = (spec: MapInputSpec): GraphValue | undefined => spec.default ?? spec.placeholder

export const portEditorRegistry = new ExtensionRegistry<PortEditorDef>('graphPortEditors')
export const registerPortEditor = (def: PortEditorDef) => portEditorRegistry.register(def)
