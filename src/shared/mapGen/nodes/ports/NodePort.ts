import type { GraphValue, MapInputSpec, MapOutputSpec, PortType } from '@shared/graphTypes'
import type { PortTone } from '@shared/extensions/nodes/nodeDef'

export type PortSpan = NonNullable<MapInputSpec['span']>

export interface PortOptions {
  hint?: string
  placeholderIn?: MapInputSpec['placeholderIn']
  section?: string
  /** One of the settings people change most (`MapInputSpec.common`). */
  common?: boolean
  optional?: boolean
  wireOnly?: boolean
  /** Takes a thing at its own size, given as it is (`MapInputSpec.ownSize`). */
  ownSize?: boolean
  control?: boolean
  tone?: PortTone
  removable?: boolean
  partLabels?: readonly string[]
}

/**
 * Base class for every map generator node port (implements both `MapInputSpec` and `MapOutputSpec`).
 * Every port type subclasses this so no node inlines `{ type: '...' }` or raw `GraphValue` defaults.
 * Adding a new port type means adding a new `NodePort` subclass.
 */
export abstract class NodePort implements MapInputSpec, MapOutputSpec {
  abstract readonly type: PortType
  readonly id: string
  readonly label: string
  readonly hint?: string
  readonly section?: string
  readonly common?: boolean
  readonly optional?: boolean
  readonly wireOnly?: boolean
  readonly ownSize?: boolean
  readonly control?: boolean
  readonly tone?: PortTone
  readonly removable?: boolean
  readonly partLabels?: readonly string[]
  readonly default?: GraphValue
  readonly placeholder?: GraphValue
  readonly placeholderIn?: MapInputSpec['placeholderIn']
  readonly stored?: unknown
  readonly span?: PortSpan

  constructor(id: string, label: string, opts: PortOptions = {}) {
    this.id = id
    this.label = label
    if (opts.hint !== undefined) this.hint = opts.hint
    if (opts.placeholderIn !== undefined) this.placeholderIn = opts.placeholderIn
    if (opts.section !== undefined) this.section = opts.section
    if (opts.common !== undefined) this.common = opts.common
    if (opts.optional !== undefined) this.optional = opts.optional
    if (opts.wireOnly !== undefined) this.wireOnly = opts.wireOnly
    if (opts.ownSize !== undefined) this.ownSize = opts.ownSize
    if (opts.control !== undefined) this.control = opts.control
    if (opts.tone !== undefined) this.tone = opts.tone
    if (opts.removable !== undefined) this.removable = opts.removable
    if (opts.partLabels !== undefined) this.partLabels = opts.partLabels
  }
}
