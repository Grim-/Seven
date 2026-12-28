import { cutValue, partOfIo, wholeArea, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapInputSpec, type MapOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MapPort } from '../ports'

/** Starts a graph that changes a map: the map it is given, with every value behind its tiles. */
export class MapInNode extends MapNodeDef {
  readonly id = 'map_in'
  readonly label = 'Map In'
  readonly group = 'Inputs & Values'
  readonly order = 2
  readonly isEntry = true
  readonly takes: PortType = { type: 'map' }
  readonly description = 'The map this graph is given to change, with its size, seed and every value behind its tiles. A graph starting here changes a map instead of making one.'
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('out', 'Map', { hint: 'The map given to change' })]
  readonly look: GraphNodeLook = { picture: 'out' }

  async evaluate(io: GraphNodeIO): Promise<GraphNodeResult> {
    // A map too big to give whole is read over the part this run works out from it.
    const reader = io.env.givenReader
    if (reader) return { out: await reader.read(partOfIo(io)) }
    const given = io.env.given?.value
    if (given?.kind !== 'map') {
      io.issue('Give it a map to change: apply it to a map, or wire a map into its Subgraph')
      return {}
    }
    return { out: cutValue(given, wholeArea(given.map.width, given.map.height), partOfIo(io)) }
  }

  /** The map it is given is as big as the map the run is over, even when it is read a part at a time. */
  extent(io: GraphNodeIO): { width: number; height: number } {
    const given = io.env.given?.value
    return io.env.givenReader || given?.kind !== 'map' ? io.extent : { width: given.map.width, height: given.map.height }
  }

  summarize(_params: Record<string, unknown>, outputs: GraphNodeResult | null): string {
    const out = outputs?.out
    return out?.kind === 'map' ? `${out.map.width}×${out.map.height}` : ''
  }
}

registerMapNode(new MapInNode())
