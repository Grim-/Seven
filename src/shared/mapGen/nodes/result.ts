import { isGrid, type GraphDoc, type GraphRun, type Grid, type MapValue } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'

/** What a map graph gives the Map Editor's Generate step. */
export interface MapGraphResult {
  map: MapValue
  anchors: Grid | null
  /** Material id → Wang terrain picked on Map Output. */
  terrains: Record<string, string>
  name: string
}

/** The graph's output node (Map Output), if it has one. */
export const outputNodeOf = (doc: GraphDoc) => doc.nodes.find((n) => mapNodeRegistry.get(n.kind)?.isOutput) ?? null

/** The finished map from a run, read off its output node; null when it gave none. */
export function mapGraphResult(doc: GraphDoc, run: GraphRun): MapGraphResult | null {
  const node = outputNodeOf(doc)
  const outputs = node ? run.nodes.get(node.id)?.outputs : undefined
  if (!node || outputs?.map?.kind !== 'map') return null
  const terrains = node.params.terrains
  const anchorComp = outputs.anchors?.kind === 'number' ? outputs.anchors.lanes[0] : undefined
  return {
    map: outputs.map.map,
    anchors: anchorComp && isGrid(anchorComp) ? anchorComp : null,
    terrains: terrains && typeof terrains === 'object' ? { ...(terrains as Record<string, string>) } : {},
    name: String(node.params.layerName || 'Generated')
  }
}
