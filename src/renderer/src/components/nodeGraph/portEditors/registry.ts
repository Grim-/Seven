import type { ComponentType } from 'react'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { GraphValue, MapInputSpec } from '@shared/graphTypes'

export interface PortEditorProps {
  spec: MapInputSpec
  /** The input's inline value as stored (`inlineKey(port)`), or undefined while it holds its default. */
  value: unknown
  /** Stores a new inline value, in the form the type's `inline` reads back. */
  onChange: (raw: unknown) => void
  /** Drawn at the full width of a panel (a graph property's default), not sized to a node's port row. */
  wide?: boolean
  /** Drawn inside a dense 2-column property grid cell (label embedded when supported, popovers stay closed). */
  compact?: boolean
}

/** The control drawn in an unwired input's own port row, chosen by its type's `widget`. */
export interface PortEditorDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<PortEditorProps>
  /** Reads the control's effective default inline value when nothing is stored on the node yet (used by Copy Property). */
  readonly readDefault?: (spec: MapInputSpec) => unknown
  /** Its control scrubs over the input's `span`, so a graph property of its type can set that range. */
  readonly ranged?: boolean
  /** Fits comfortably inside a single half-width cell of a 2-column compact property grid. */
  readonly compact?: boolean
}

/** The range an input's control scrubs over: its `span`, else 0 to 1 in hundredths. */
export const portSpan = (spec: MapInputSpec) => ({ min: spec.span?.min ?? 0, max: spec.span?.max ?? 1, step: spec.span?.step ?? 0.01 })

/** What an input's control shows while it holds nothing of its own: its default, else its placeholder. */
export const shownValue = (spec: MapInputSpec): GraphValue | undefined => spec.default ?? spec.placeholder

export const portEditorRegistry = new ExtensionRegistry<PortEditorDef>('graphPortEditors')
export const registerPortEditor = (def: PortEditorDef) => portEditorRegistry.register(def)
