import type { MapInputSpec, GraphNodeIO, GraphNodeLook, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { AnyPort } from '../ports'

export class PreviewNode extends MapNodeDef {
  readonly id = 'preview'
  readonly label = 'Preview'
  readonly group = 'Outputs'
  readonly order = 990
  readonly description = 'Shows whatever is wired in as a picture on the node (a Map, a field, a Biome…) and passes it on unchanged, so it can sit anywhere in a chain.'
  readonly inputs: readonly MapInputSpec[] = [new AnyPort('in', 'Value', { hint: 'Anything: shown on the node, passed on as it is.' })]
  readonly outputs: readonly MapOutputSpec[] = [new AnyPort('out', 'Value', { hint: 'The same value, passed on.' })]
  readonly look: GraphNodeLook = { picture: 'out', backdrop: 'out' }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return inputs.in ? { out: inputs.in } : {}
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('in')
    return v ? { out: v } : {}
  }
}

registerMapNode(new PreviewNode())
