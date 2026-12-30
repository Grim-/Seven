import { inlineKey, nodeInputs, splitPort } from '@shared/graphTypes'
import { mapGenBiomeRegistry, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { mapNodeRegistry, type MapRefIssue } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '@shared/mapGraphs'

export type { MapRefIssue }

/**
 * Checks a `MapGraph` against local registries for missing nodes, biomes, tiles, subgraphs, or unset images.
 * Non-destructive: callers keep the graph intact and show these issues to the user.
 */
export function validateMapGraphReferences(graph: MapGraph, hasAsset?: (id: string) => boolean): MapRefIssue[] {
  const issues: MapRefIssue[] = []
  for (const node of graph.nodes) {
    const def = mapNodeRegistry.get(node.kind)
    if (!def) {
      issues.push({
        key: `ref:node:${node.id}`,
        nodeId: node.id,
        severity: 'error',
        kind: 'node',
        ref: node.kind,
        message: `Unknown node type "${node.kind}" (may come from a Module not installed here).`
      })
      continue
    }

    for (const input of nodeInputs(def, node.params)) {
      const raw = node.params[inlineKey(input.id)]
      if (typeof raw !== 'string' || !raw.trim()) continue
      if (input.type.type === 'tile' && !mapGenMaterialRegistry.has(raw)) {
        issues.push({
          key: `ref:tile:${node.id}:${input.id}`,
          nodeId: node.id,
          severity: 'warning',
          kind: 'tile',
          ref: raw,
          message: `Unknown Tile "${raw}" on ${input.label} — pick a replacement.`
        })
      } else if (input.type.type === 'biome' && !mapGenBiomeRegistry.has(raw) && !mapGenMaterialRegistry.has(raw)) {
        issues.push({
          key: `ref:biome:${node.id}:${input.id}`,
          nodeId: node.id,
          severity: 'warning',
          kind: 'biome',
          ref: raw,
          message: `Unknown Biome or Tile "${raw}" on ${input.label} — pick a replacement.`
        })
      }
    }

    if (def.validateRefs) {
      // A wire that names no input goes to the first.
      const first = nodeInputs(def, node.params)[0]?.id ?? ''
      const wired = (port: string) => graph.edges.some((e) => e.toNodeId === node.id && splitPort(e.toPort ?? first)[0] === port)
      issues.push(...def.validateRefs(node.id, node.params, wired, hasAsset))
    }
  }
  return issues
}
