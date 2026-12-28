import { mapGraphResult, outputNodeOf } from '@shared/mapGen/nodes/result'
import { graphResultTiles } from '@shared/mapGen/writeMap'
import { hasBlendTiles } from '@shared/tilesetBlend'
import { registerMapGenGraphCheck } from '../registry'
import { generatorTilesetPicture } from '../../generatorTileset'

/** Terrains that meet on the finished map where the tileset has no blend for them and no go-between was drawn (a sheet with no blend tiles is `no-blend-data`). */
registerMapGenGraphCheck({
  id: 'unblended-terrain',
  order: 40,
  check: (graph, run) => {
    const result = run && mapGraphResult(graph, run)
    const atlas = generatorTilesetPicture(graph)?.atlas
    if (!result || !atlas?.blend || !hasBlendTiles(atlas.blend)) return []
    const byPair = new Map<string, { a: string; b: string; at: { x: number; y: number }; count: number }>()
    for (const m of graphResultTiles(result, atlas).unblended) {
      const [a, b] = [m.a, m.b].sort()
      const key = `${a}+${b}`
      const seen = byPair.get(key)
      if (seen) seen.count++
      else byPair.set(key, { a, b, at: { x: m.x, y: m.y }, count: 1 })
    }
    const nodeId = outputNodeOf(graph)?.id
    const why = result.goBetween ? 'the tileset blends no terrain with both' : 'Go-between terrain is off on Map Output'
    return [...byPair].map(([key, p]) => ({
      key: `unblended:${key}`,
      severity: 'warning' as const,
      message: `${p.a} meets ${p.b} with no blend in the tileset on ${p.count} tile${p.count === 1 ? '' : 's'} (first at ${p.at.x}, ${p.at.y}): ${why}.`,
      ...(nodeId ? { nodeId } : {})
    }))
  }
})
