import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardNodeSpec, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { GRAPH_CONTROL, MAP_REF_CONTROL } from '../../../../mapGen/controls'
import { readMapRef, writeMapRef } from '../../../../mapGen/mapRef'
import type { ExportCodec, ExportFields } from '../../exports'
import { interactivePropPorts } from '../../stageElements'
import type { StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** A map reference exports the Blueprint it names; World maps travel with their World. */
const MAP_REF_CODEC: ExportCodec = {
  read(value) {
    const ref = readMapRef(value)
    return ref?.kind === 'blueprint' ? { kind: 'map', id: ref.map } : null
  },
  write(value, id) {
    const ref = readMapRef(value)
    return ref?.kind === 'blueprint' ? writeMapRef({ ...ref, map: id }) : value
  }
}

export class RunMapGraphNode extends StoryNodeDef {
  readonly id = 'run_map_graph'
  readonly label = 'Run Map Graph'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'RUN MAP GRAP'
  readonly description =
    'Runs a map graph (its Get Map can read any map, the Active Map in Play included) and writes its Map onto a map: a Blueprint, a World’s map, or the map being played.'
  readonly icon = 'Map'
  readonly tone = 'accent'
  readonly order = 6001
  readonly outputs: readonly BoardPortSpec[] = [
    { id: 'next', label: 'Done', tone: 'ok' },
    { id: 'failed', label: 'Failed', tone: 'alert' }
  ]
  readonly defaultData = { graph: '', target: '' }
  readonly params: BoardNodeSpec['params'] = [
    { kind: 'text', id: 'graph', label: 'Graph', control: { id: GRAPH_CONTROL }, default: '', group: 'Map Graph' },
    { kind: 'text', id: 'target', label: 'Write onto', control: { id: MAP_REF_CONTROL }, default: '', group: 'Map Graph' }
  ]
  readonly exports: ExportFields = { graph: 'mapgraph', target: { codec: MAP_REF_CODEC } }

  /** Done and Failed, then the branching stage props. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [...this.outputs, ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))]
  }

  getSubtitle(data: Record<string, unknown>): string | undefined {
    return data.graph ? `→ ${String(data.target || 'nowhere')}` : 'Pick a graph'
  }
}

registerBoardNode(new RunMapGraphNode(), BUILTIN_BOARD_NODE_OWNER)
