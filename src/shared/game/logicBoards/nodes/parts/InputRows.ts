import { execOut } from '../../../../extensions/logicBoards/nodes'
import { ADDED_INPUTS_KEY, addedInputs, inlineKey, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'

const FIRST = ['a', 'b']

/**
 * A list of like inputs on a node ("Path 1, Path 2…"): two to begin with, any number more through the node's own `+` row.
 * With `paths` each row also has an event output of its own. A node uses it as
 * `inputs = [execIn(), ...ROWS.inputs]`, `variadic = ROWS.variadic` and `outputsFor = (params) => ROWS.paths(params)`.
 */
export class InputRows {
  readonly inputs: readonly MapInputSpec[]
  readonly variadic: { port: Omit<MapInputSpec, 'id' | 'label'>; label: (index: number, added: number) => string; addLabel: string }

  /** `name`: what one row is called; `port`: the input each row is. */
  constructor(
    private readonly name: string,
    port: Omit<MapInputSpec, 'id' | 'label'>
  ) {
    this.inputs = FIRST.map((id, i) => ({ ...port, id, label: this.label(i) }))
    this.variadic = { port, label: (_index, added) => this.label(FIRST.length + added), addLabel: name }
  }

  label(row: number): string {
    return `${this.name} ${row + 1}`
  }

  /** The input ids of a node's rows, top to bottom. */
  ids(params: Record<string, unknown>): string[] {
    return [...FIRST, ...addedInputs(params)]
  }

  /** The same for the node running as `io`. */
  idsOf(io: { param(key: string): unknown }): string[] {
    return this.ids({ [ADDED_INPUTS_KEY]: io.param(ADDED_INPUTS_KEY) })
  }

  /** The event output of a row. */
  pathOf(id: string): string {
    return `path:${id}`
  }

  /** An event output per row, named after the text set on the row when it holds one. */
  paths(params: Record<string, unknown>): MapOutputSpec[] {
    return this.ids(params).map((id, i) => {
      const held = params[inlineKey(id)]
      return execOut(this.pathOf(id), typeof held === 'string' && held.trim() ? held.trim() : this.label(i), '')
    })
  }
}
