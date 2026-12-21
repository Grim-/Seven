import { inlineKey, nodeInputs } from '@shared/graphTypes'
import { mapGenBiomeRegistry, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { SUBGRAPH_KIND, SUBGRAPH_PARAM, type MapGraph } from '@shared/mapGraphs'
import { mapGraphLibrary } from './nodes/library'

export interface MapRefIssue {
  key: string
  nodeId: string
  severity: 'error' | 'warning'
  kind: 'node' | 'biome' | 'tile' | 'subgraph' | 'image'
  ref: string
  message: string
}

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

    if (node.kind === SUBGRAPH_KIND) {
      const subId = String(node.params[SUBGRAPH_PARAM] ?? '').trim()
      if (subId && !mapGraphLibrary.get(subId)) {
        issues.push({
          key: `ref:subgraph:${node.id}`,
          nodeId: node.id,
          severity: 'warning',
          kind: 'subgraph',
          ref: subId,
          message: `Subgraph "${subId}" is not installed in this vault.`
        })
      }
    }

    if (node.kind === 'image_field') {
      const img = String(node.params.image ?? '').trim()
      if (!img) {
        issues.push({
          key: `ref:image:${node.id}`,
          nodeId: node.id,
          severity: 'warning',
          kind: 'image',
          ref: '',
          message: 'Pick a picture on this Image node.'
        })
      } else if (hasAsset && !hasAsset(img)) {
        issues.push({
          key: `ref:image:${node.id}`,
          nodeId: node.id,
          severity: 'warning',
          kind: 'image',
          ref: img,
          message: `Picture "${img}" is not in this vault — pick a replacement.`
        })
      }
    }
  }
  return issues
}
