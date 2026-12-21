import { ExtensionRegistry } from '@shared/extensions/registry'
import type { MapGraph } from '@shared/mapGen/nodes/graph'
import type { GraphCheckDef, GraphFix, GraphProblem } from '../../../nodeGraph/problems'

export type MapGenGraphFix = GraphFix<MapGraph>
export type MapGenGraphProblem = GraphProblem<MapGraph>
/** A check only map graphs get (checks every graph gets are in `nodeGraph/problems/checks/`). */
export type MapGenGraphCheckDef = GraphCheckDef<MapGraph>

export const mapGenGraphCheckRegistry = new ExtensionRegistry<MapGenGraphCheckDef>('mapGenGraphChecks')

export function registerMapGenGraphCheck(def: MapGenGraphCheckDef, ownerId?: string | null): () => void {
  return mapGenGraphCheckRegistry.register(def, ownerId ?? null)
}
