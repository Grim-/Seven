import { isGrid, type GraphDoc, type GraphRun, type Grid, type MapValue, type OwnGrid } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'

/** What a map graph gives the Map Editor's Generate step. */
export interface MapGraphResult {
  map: MapValue
  /** Its size when a node before Map Output has a Size of its own, so it isn't the size the graph starts at (`GraphNodeRun.own`). */
  own?: OwnGrid
  anchors: Grid | null
  /** Material id → Wang terrain picked on Map Output. */
  terrains: Record<string, string>
  /** Draw a go-between terrain where two terrains meet that the tileset can't blend (Map Output's switch). */
  goBetween: boolean
  name: string
}

/** The graph's output node (Map Output), if it has one. */
export const outputNodeOf = (doc: GraphDoc) => doc.nodes.find((n) => mapNodeRegistry.get(n.kind)?.isOutput) ?? null

/** The finished map from a run, read off its output node; null when it gave none. */
export function mapGraphResult(doc: GraphDoc, run: GraphRun): MapGraphResult | null {
  const node = outputNodeOf(doc)
  const ran = node ? run.nodes.get(node.id) : undefined
  const outputs = ran?.outputs
  if (!node || outputs?.map?.kind !== 'map') return null
  const terrains = node.params.terrains
  const anchorComp = outputs.anchors?.kind === 'number' ? outputs.anchors.lanes[0] : undefined
  return {
    map: outputs.map.map,
    ...(ran?.own ? { own: ran.own } : {}),
    anchors: anchorComp && isGrid(anchorComp) ? anchorComp : null,
    terrains: terrains && typeof terrains === 'object' ? { ...(terrains as Record<string, string>) } : {},
    goBetween: node.params.goBetween === true,
    name: String(node.params.layerName || 'Generated')
  }
}
