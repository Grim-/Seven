import { evaluateGraph, MAP_GRAPH_KIND, seedNumber } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '@shared/mapGraphs'
import { freezeReads } from '@shared/mapGen/freeze'
import { activeUse, writeMapRef, type MapRef } from '@shared/mapGen/mapRef'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { mapGraphResult, type MapGraphResult } from '@shared/mapGen/nodes/result'
import { graphResultTiles, terrainTilesetFor, writeGeneratedMap } from '@shared/mapGen/writeMap'
import { generateSubdivision } from '@shared/game/subdivision'
import { ensureDefaultMapTileset } from '../maps/defaultTileset'
import { maps } from '../maps/store'
import { worlds } from '../worlds/store'
import { syncSavedMapGraphs } from './host'

/** Layer names a graph's Map is written under (`Graph Ground` / `Graph Collision`), the same as the Map Editor's. */
const LABEL = 'Graph'

export interface MapGraphRun {
  graph: MapGraph
  out: MapGraphResult | null
  issues: string[]
}

/** Runs a graph from the graph library (built-in, saved, Module) with no window open. */
export async function runMapGraph(
  id: string,
  opts?: { width?: number; height?: number; seed?: string | number; targetMap?: MapRef | null }
): Promise<MapGraphRun> {
  if (!mapGraphLibrary.get(id)) syncSavedMapGraphs()
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const base =
    mapGraphLibrary.get(id)?.graph ??
    mapGraphLibrary
      .list()
      .find((entry) => entry.id === id || entry.id.endsWith(`:${id}`) || norm(entry.id).endsWith(norm(id)) || norm(entry.label) === norm(id))
      ?.graph
  if (!base) throw new Error(`There is no map graph "${id}".`)

  // Resolve target map dimensions and bind any unbound `get_map` nodes to `opts.targetMap` so in-place mutations preserve the map!
  let targetSize: { width: number; height: number } | null = null
  let targetRefStr = ''
  const targetMap = opts?.targetMap
  if (targetMap) {
    targetRefStr = writeMapRef(targetMap)
    const existing =
      targetMap.kind === 'blueprint'
        ? maps.get(targetMap.map)
        : worlds.exists(targetMap.world)
          ? (targetMap.kind === 'world'
              ? worlds.mapUses(targetMap.world).find((u) => u.map === targetMap.map)
              : activeUse(worlds.meta(targetMap.world), worlds.mapUses(targetMap.world)))?.instance ?? null
          : null
    if (existing?.generator) {
      targetSize = { width: existing.generator.width, height: existing.generator.height }
    } else if (existing?.tile?.w && existing?.tile?.h) {
      targetSize = {
        width: Math.max(8, Math.round(existing.size.w / existing.tile.w)),
        height: Math.max(8, Math.round(existing.size.h / existing.tile.h))
      }
    }
  }

  const nodes = targetRefStr
    ? base.nodes.map((n) =>
        n.kind === 'get_map' && (!n.params?.map || String(n.params.map).trim() === '' || String(n.params.map).trim() === '@active')
          ? { ...n, params: { ...n.params, map: targetRefStr } }
          : n
      )
    : base.nodes

  const graph: MapGraph = {
    ...base,
    nodes,
    ...(opts?.width ? { width: opts.width } : targetSize ? { width: targetSize.width } : {}),
    ...(opts?.height ? { height: opts.height } : targetSize ? { height: targetSize.height } : {}),
    ...(opts?.seed !== undefined ? { seed: String(opts.seed) } : {})
  }
  const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: graph.width, height: graph.height, seed: seedNumber(graph.seed) })
  return { graph, out: mapGraphResult(graph, run), issues: [...run.nodes.values()].flatMap((r) => r.issues) }
}

/** Whether a reference names the same stored map as `target`. */
function sameMap(target: MapRef, ref: MapRef): boolean {
  const world = (r: MapRef) => (r.kind === 'blueprint' ? null : r.world)
  const mapOf = (r: MapRef) => (r.kind === 'active' ? (worlds.exists(r.world) ? activeUse(worlds.meta(r.world), worlds.mapUses(r.world))?.map ?? '' : '') : r.map)
  return world(target) === world(ref) && mapOf(target) === mapOf(ref)
}

/** Writes a graph's Map onto a stored map (its Graph Ground / Collision layers), keeping the graph so the map can be made again. */
export function applyMapGraph(target: MapRef, run: MapGraphRun): string {
  const out = run.out
  if (!out) {
    const reason = run.issues.length ? ` (${run.issues.join('; ')})` : ''
    throw new Error(`${run.graph.name} gave no Map${reason}.`)
  }
  const bundled = ensureDefaultMapTileset()
  const write = (draft: Parameters<typeof writeGeneratedMap>[0]) => {
    const written = writeGeneratedMap(draft, {
      label: LABEL,
      map: out.map,
      tiles: graphResultTiles(out),
      tileset: terrainTilesetFor(draft, bundled),
      generator: freezeReads(run.graph, (ref) => sameMap(target, ref), draft.generator),
      replace: true
    }).map
    const withSpawns = !written.spawnPoints?.length
      ? {
          ...written,
          spawnPoints: [
            {
              id: 'spawn_default',
              label: 'Default Spawn',
              at: { x: Math.round(written.size.w / 2), y: Math.round(written.size.h / 2) },
              isDefault: true
            }
          ]
        }
      : written
    return {
      ...withSpawns,
      subdivision: generateSubdivision(withSpawns, withSpawns.subdivision?.parameters.spacing)
    }
  }
  if (target.kind === 'blueprint') {
    const draft = maps.get(target.map)
    if (!draft) throw new Error(`There is no map "${target.map}".`)
    return maps.save(write(draft)).name
  }
  if (!worlds.exists(target.world)) throw new Error(`There is no World "${target.world}".`)
  const uses = worlds.mapUses(target.world)
  const use = target.kind === 'world' ? uses.find((u) => u.map === target.map) : activeUse(worlds.meta(target.world), uses)
  if (!use) throw new Error(target.kind === 'active' ? 'No one stands on a map in that World.' : `That World has no map "${target.map}".`)
  return worlds.saveMapUse(target.world, { ...use, instance: write(use.instance) }).instance.name
}
