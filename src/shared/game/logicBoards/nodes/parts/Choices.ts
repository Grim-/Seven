import { dataIn, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import type { MapInputSpec } from '../../../../graphTypes'
import { strOf } from '../read'

export interface Choice {
  readonly value: string
  readonly label: string
  /** Another name recipe text may use for it. */
  readonly word?: string
}

/**
 * An input holding one of a fixed list, where each entry carries what picking it does: the node runs the picked entry
 * instead of branching on its name. The first entry is the default unless `start` names another.
 */
export class Choices<C extends Choice> {
  readonly input: MapInputSpec

  constructor(
    id: string,
    label: string,
    private readonly list: readonly C[],
    start: string = list[0].value,
    more: Pick<MapInputSpec, 'hint' | 'optional'> = {}
  ) {
    this.input = dataIn(id, label, 'string', { ...more, default: { kind: 'string', value: start }, choices: list.map(({ value, label: name }) => ({ value, label: name })) })
  }

  /** The entry picked; null, with an issue on the node, when what is wired in is none of them. */
  picked(io: LogicNodeIO): C | null {
    const value = strOf(io.input(this.input.id)).trim()
    const found = this.list.find((c) => c.value === value || c.word === value)
    if (!found) io.issue(`${this.input.label}: there is no "${value}"`)
    return found ?? null
  }
}
