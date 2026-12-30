import { dataIn, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import type { MapInputSpec } from '../../../../graphTypes'
import { strOf } from '../read'

/** Whose flag a flag node means: with nothing wired the World's, else that thing's own (a lever's own "open"). */
export const FLAG_OF: MapInputSpec = dataIn('of', 'On', 'entity', { wireOnly: true, optional: true, hint: 'Left out: the World’s flag. Wired: a flag of that one thing' })

/** The Key input naming the flag a node works on. */
export const flagKeyIn = (hint?: string, label = 'Key'): MapInputSpec =>
  dataIn('key', label, 'string', { default: { kind: 'string', value: '' }, flagKey: true, ...(hint ? { hint } : {}) })

/**
 * Something a node remembers between runs, kept as a flag on the World Save. It is the node's own unless its Key input
 * gives it a name, which nodes can share and Get Flag, Set Flag and Clear Flag can reach.
 */
export class NodeMemory {
  /** The Key input to list among the node's inputs. */
  readonly input: MapInputSpec

  /** `what`: the kind of memory, unique per node type; `label`: what its Key input is called. */
  constructor(
    private readonly what: string,
    label: string
  ) {
    this.input = flagKeyIn('Just this node', label)
  }

  private flag(io: LogicNodeIO): string {
    return strOf(io.input(this.input.id)).trim() || `${this.what}:${io.env.boardId}:${io.nodeId}`
  }

  /** What was kept; undefined when nothing was yet. */
  read(io: LogicNodeIO): string | number | boolean | undefined {
    return io.env.services.getFlag(this.flag(io))
  }

  keep(io: LogicNodeIO, value: string | number | boolean): void {
    const kept = io.env.services.setFlag(this.flag(io), value)
    if (!kept.ok) io.issue(kept.summary)
  }
}
