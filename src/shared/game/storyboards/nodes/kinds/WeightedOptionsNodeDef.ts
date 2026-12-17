import type { BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory, StoryNodeData, StoryWeightedOption } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** A composite with one `opt:<id>` port per entry of `options`. */
export abstract class WeightedOptionsNodeDef extends StoryNodeDef {
  readonly category: StoryNodeCategory = 'composite'
  abstract readonly addLabel: string
  /** A new option is named `<newOptionName> <n>`. */
  abstract readonly newOptionName: string
  abstract readonly newOptionWeight: number
  abstract optionLabel(option: StoryWeightedOption, index: number): string

  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const opts = data.options ?? []
    if (!opts.length) return [{ id: 'next', label: 'Next', tone: 'default' }]
    return opts.map((o, idx) => ({ id: `opt:${o.id}`, label: this.optionLabel(o, idx), tone: 'cyan' as const }))
  }

  addOutputLabel(): string | undefined {
    return this.addLabel
  }

  addOutput(data: StoryNodeData): { dataPatch: Record<string, unknown>; newPortId: string } | null {
    const opts = data.options ?? []
    const id = `o_${Date.now().toString(36)}`
    return {
      dataPatch: { options: [...opts, { id, label: `${this.newOptionName} ${opts.length + 1}`, weight: this.newOptionWeight }] },
      newPortId: `opt:${id}`
    }
  }

  removeOutput(data: StoryNodeData, portId: string): { dataPatch: Record<string, unknown>; prunedPorts: string[] } | null {
    if (!portId.startsWith('opt:')) return null
    const optId = portId.slice(4)
    return { dataPatch: { options: (data.options ?? []).filter((o) => o.id !== optId) }, prunedPorts: [portId] }
  }

  canRemoveOutput(_data: StoryNodeData, portId: string): boolean {
    return portId.startsWith('opt:')
  }
}
