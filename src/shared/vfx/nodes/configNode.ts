import type { ExtensionParamField } from '../../extensions/paramSchema'
import type { PortTone } from '../../extensions/nodes/nodeDef'
import { VfxNodeDef, type VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult, MapInputSpec, MapOutputSpec } from '../../graphTypes'
import type { VfxPrefab } from '../types'
import { paramsOfConfig, writeChoices, writeFields, type ChoiceField, type ConfigField } from '../graph/fields'

type Config = Record<string, unknown>

/** The undeclared output a VFX node gives its part of the prefab through (read by `vfxPrefabOf`). */
export const CONFIG_OUTPUT = '$config'

/** A node's ports and settings that write into its config. */
export interface ConfigFields {
  fields: readonly ConfigField[]
  choices: readonly ChoiceField[]
}

const NONE: ConfigFields = { fields: [], choices: [] }

/**
 * A VFX node that makes one part of a prefab (its settings, a layer, a sub-emitter) from its ports
 * and settings. Subclasses list `fields` (ports) and `choices` (settings); `fieldsFor` adds those that
 * depend on a choice (the chosen spawn shape's). Unset ports write nothing.
 */
export abstract class VfxConfigNode extends VfxNodeDef {
  readonly group: string = 'VFX'
  readonly tone?: PortTone
  abstract readonly fields: readonly ConfigField[]

  /** Its settings, written into the config as they are. */
  get choices(): readonly ChoiceField[] {
    return []
  }
  /** Inputs that are not written as they are (Start, Behaviours). */
  readonly ownInputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = []

  get inputs(): readonly MapInputSpec[] {
    return [...this.ownInputs, ...this.fields.map((f) => f.input)]
  }

  get params(): readonly ExtensionParamField[] {
    return this.choices.map((c) => c.field)
  }

  /** Ports and settings that depend on the current settings. */
  fieldsFor(_params: Record<string, unknown>): ConfigFields {
    return NONE
  }

  inputsFor(params: Record<string, unknown>): readonly MapInputSpec[] {
    return this.fieldsFor(params).fields.map((f) => f.input)
  }

  paramsFor(params: Record<string, unknown>): readonly ExtensionParamField[] {
    return this.fieldsFor(params).choices.map((c) => c.field)
  }

  /** The node's config from its ports and settings. */
  configOf(io: VfxNodeIO): Config {
    const config: Config = {}
    writeChoices(io, this.choices, config)
    const extra = this.fieldsFor(Object.fromEntries(this.choices.map((c) => [c.field.id, io.param(c.field.id)])))
    writeChoices(io, extra.choices, config)
    writeFields(io, [...this.fields, ...extra.fields], config)
    return config
  }

  /** The node's declared outputs (its events). */
  outputsOf(_io: VfxNodeIO): GraphNodeResult {
    return {}
  }

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { ...this.outputsOf(io), [CONFIG_OUTPUT]: { kind: 'config', config: this.configOf(io) } }
  }

  /** The node settings that give back `config`: what the builder writes for a saved prefab's part. */
  paramsOf(config: Config): Config {
    const base = paramsOfConfig(config, this.fields, this.choices)
    const extra = this.fieldsFor(base)
    return { ...base, ...paramsOfConfig(config, extra.fields, extra.choices) }
  }

  /** Adds the config this node gave to the prefab being made; a node that only feeds others (a behaviour) has none. */
  addTo?(prefab: VfxPrefab, config: Readonly<Config>): void
}
