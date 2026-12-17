import type { BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** A composite with `branchCount` numbered branch ports (`<prefix>_1…`), then one exit port. */
export abstract class BranchCountNodeDef extends StoryNodeDef {
  readonly category: StoryNodeCategory = 'composite'
  /** Branch port ids are `<prefix>_<n>`. */
  abstract readonly prefix: string
  abstract readonly maxBranches: number
  abstract readonly addLabel: string
  abstract readonly exit: BoardPortSpec
  abstract branchLabel(n: number): string

  private count(data: StoryNodeData): number {
    return Math.max(1, Math.min(this.maxBranches, data.branchCount ?? 2))
  }

  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [
      ...Array.from({ length: this.count(data) }, (_, i) => ({ id: `${this.prefix}_${i + 1}`, label: this.branchLabel(i + 1), tone: 'cyan' as const })),
      this.exit
    ]
  }

  addOutputLabel(data: StoryNodeData): string | undefined {
    return (data.branchCount ?? 2) < this.maxBranches ? this.addLabel : undefined
  }

  addOutput(data: StoryNodeData): { dataPatch: Record<string, unknown>; newPortId: string } | null {
    const next = Math.min(this.maxBranches, Math.max(1, data.branchCount ?? 2) + 1)
    if (next === (data.branchCount ?? 2)) return null
    return { dataPatch: { branchCount: next }, newPortId: `${this.prefix}_${next}` }
  }

  removeOutput(data: StoryNodeData, portId: string): { dataPatch: Record<string, unknown>; prunedPorts: string[] } | null {
    if (!this.canRemoveOutput(data, portId)) return null
    return { dataPatch: { branchCount: Math.max(1, data.branchCount ?? 2) - 1 }, prunedPorts: [portId] }
  }

  /** Only the last branch, and only while there is more than one. */
  canRemoveOutput(data: StoryNodeData, portId: string): boolean {
    const cur = Math.max(1, data.branchCount ?? 2)
    return cur > 1 && portId === `${this.prefix}_${cur}`
  }
}
