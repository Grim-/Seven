import { registerGraphNode } from '../../../extensions/nodes/registry'
import { GRAPH_CONTROL, MAP_REF_CONTROL } from '../../../mapGen/controls'
import { readMapRef, writeMapRef } from '../../../mapGen/mapRef'
import type { ExportCodec } from '../exports'

/** A map reference exports the Blueprint it names; World maps travel with their World. */
const MAP_REF_CODEC: ExportCodec = {
  read(value) {
    const ref = readMapRef(value)
    return ref?.kind === 'blueprint' ? { kind: 'map', id: ref.map } : null
  },
  write(value, id) {
    return readMapRef(value)?.kind === 'blueprint' ? writeMapRef({ kind: 'blueprint', map: id }) : value
  }
}

registerGraphNode({
  id: 'run_map_graph',
  graphScope: 'storyboard',
  label: 'Run Map Graph',
  group: 'World & Triggers',
  subgroup: 'World State',
  description:
    'Runs a map graph (its Get Map can read any map, the Active Map in Play included) and writes its Map onto a map: a Blueprint, a World’s map, or the map being played.',
  icon: 'map',
  tone: 'accent',
  outputs: [
    { id: 'next', label: 'Done', tone: 'ok' },
    { id: 'failed', label: 'Failed', tone: 'alert' }
  ],
  defaultData: { graph: '', target: '' },
  params: [
    { kind: 'text', id: 'graph', label: 'Graph', control: { id: GRAPH_CONTROL }, default: '', group: 'Map Graph' },
    { kind: 'text', id: 'target', label: 'Write onto', control: { id: MAP_REF_CONTROL }, default: '', group: 'Map Graph' }
  ],
  getSubtitle: (data) => (data.graph ? `→ ${String(data.target || 'nowhere')}` : 'Pick a graph'),
  exports: { graph: 'mapgraph', target: { codec: MAP_REF_CODEC } }
})
