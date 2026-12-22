import type { ExtensionParamField } from '../paramSchema'
import type { RegisteredExtension } from '../registry'

export type PortTone = 'default' | 'accent' | 'ok' | 'alert' | 'cyan' | 'sky' | 'purple' | 'orange' | 'teal' | 'pink'

/** What every port of every node editor has. Editors whose ports carry values extend it (`MapInputSpec`). */
export interface PortSpec {
  id: string
  label: string
  hint?: string
  tone?: PortTone
  /** The port can be removed from the node (a dynamic pin). */
  removable?: boolean
}

/**
 * A kind of node, in any node editor (Map Generator, Storyboards / Logic Boards, VFX Studio). Each
 * editor's own type extends it with how its nodes run: `MapNodeSpec`, `BoardNodeSpec`, `VfxLayerSpec`.
 */
export interface NodeDef<In extends PortSpec = PortSpec, Out extends PortSpec = PortSpec> extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description?: string
  /** Where the node is listed in the node picker. */
  readonly group?: string
  /** Place of its group in the node picker (lower first). */
  readonly groupOrder?: number
  readonly subgroup?: string
  /** Lucide icon name rendered via `NamedIcon`. */
  readonly icon?: string
  readonly tone?: PortTone
  /** Settings shown in the properties panel. */
  readonly params?: readonly ExtensionParamField[]
  readonly inputs?: readonly In[]
  readonly outputs?: readonly Out[]
}
