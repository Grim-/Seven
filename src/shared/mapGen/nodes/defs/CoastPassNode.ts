import { octavesNoise } from 'agent_map_gen/Noise.js'
import { LAND, VOID } from 'agent_map_gen/LandShape.js'
import { binaryOf, setLand } from 'agent_map_gen'
import { cloneMap, compOver, cropMap, cutField, grownArea, partOfIo, sharedArea, type AreaInputs, type GraphNodeIO, type GraphNodePasses, type GridArea, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { PassGrid } from '../chunkEdges'
import { ChunkKeep } from '../chunkKeep'
import { COAST_RING_REACH, fieldIn, intIn, intPickIn, numIn, pickIn, rangeIn } from '../io'
import { keptToMap, passChunksOver } from '../passes'
import { labelPieces, Pieces } from 'agent_map_gen'
import { mapOut, mapShape, requiredMap } from '../passKit'
import { MapPort } from '../ports'

/** How the coast is reworked. */
interface CoastSettings {
  seed: number
  roughness: number
  band: number
  octaves: number
  minIsland: number
  rings: number
}

/** What the pass works out over all of the map. */
interface Coast {
  /** The islands of the roughened land, to prune the small ones; null when none are pruned. */
  islands: Pieces | null
  /** The roughened land per chunk (null for a map with no land). */
  land: ChunkKeep<Uint8Array | null>
}

export class CoastPassNode extends MapPassesNodeDef {
  readonly id = 'coast_pass'
  readonly label = 'Coast & Edge Pass'
  readonly group = 'Terrain & Hydrology'
  readonly order = 110
  readonly seeded = true
  readonly description = 'Roughens coastlines with noise, prunes tiny speckles, and rebuilds the beach / shallows rings.'
  readonly inputs: readonly MapInputSpec[] = [
    requiredMap('terrain', 'Map', 'The map whose coast is reworked.'),
    fieldIn('land', 'Land', 'Replaces the map’s land'),
    rangeIn('roughness', 'Coast Roughness', [0.25, 0.5], { min: 0, max: 1, step: 0.05 }, 'Coast'),
    rangeIn('bandWidth', 'Coast Width', [2, 5], { min: 1, max: 10, step: 1 }, 'Coast'),
    intIn('octaves', 'Octaves', 3, { min: 1, max: 5, step: 1 }, undefined, 'Coast'),
    rangeIn('minIsland', 'Min Island Cells', [8, 24], { min: 0, max: 200, step: 4 }, 'Cleanup'),
    intIn('rings', 'Beach / Shallows Rings', 2, { min: 0, max: 2, step: 1 }, undefined, 'Cleanup')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('terrain', 'Map + Coast', { hint: 'Map with coast rings' })]

  private settings(io: GraphNodeIO): CoastSettings {
    return {
      seed: io.seed,
      roughness: pickIn(io, 'roughness', 0.35),
      band: Math.max(1, intPickIn(io, 'bandWidth', 3)),
      octaves: Math.max(1, Math.round(numIn(io, 'octaves', 3))),
      minIsland: Math.max(0, intPickIn(io, 'minIsland', 12)),
      rings: Math.max(0, Math.min(2, Math.round(numIn(io, 'rings', 2))))
    }
  }

  /**
   * The land over an area roughened along the coast: a cell within Coast Width of the other side flips by noise (cells
   * off the map's edge only). It reads Coast Width around the area.
   */
  private async roughened(read: AreaInputs, area: GridArea, extent: { width: number; height: number }, s: CoastSettings): Promise<Uint8Array | null> {
    const around = grownArea(area, s.band, extent.width, extent.height)
    const inputs = await read(around)
    const map = inputs.input('terrain')
    const wired = inputs.input('land')
    const land = wired?.kind === 'number' && wired.lanes[0] !== undefined ? compOver(wired.lanes[0], around.columns, around.rows) : mapShape(map?.kind === 'map' ? map.map : null)
    if (!land) return null
    const before = binaryOf(land)
    const bin = new Uint8Array(before)
    const { columns: w, rows: h } = around
    if (s.roughness > 0) {
      for (let y = area.row - around.row; y < area.row - around.row + area.rows; y++) {
        for (let x = area.column - around.column; x < area.column - around.column + area.columns; x++) {
          const gx = around.column + x
          const gy = around.row + y
          if (gx < 1 || gy < 1 || gx >= extent.width - 1 || gy >= extent.height - 1) continue
          const own = before[y * w + x]
          let nearCoast = false
          for (let dy = -s.band; dy <= s.band && !nearCoast; dy++) {
            for (let dx = -s.band; dx <= s.band && !nearCoast; dx++) {
              const nx = x + dx
              const ny = y + dy
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && before[ny * w + nx] !== own) nearCoast = true
            }
          }
          if (!nearCoast) continue
          const n = octavesNoise(s.seed + 3119, gx, gy, s.octaves, 0.14, 0.55)
          if (own === LAND && n < s.roughness * 0.6) bin[y * w + x] = VOID
          else if (own === VOID && n > 1 - s.roughness * 0.52) bin[y * w + x] = LAND
        }
      }
    }
    return cutField(bin, around, area)
  }

  /** The islands of the roughened land over all of the map (side by side), a chunk at a time. */
  private async islands(read: AreaInputs, grid: PassGrid, s: CoastSettings, land: Coast['land']): Promise<Pieces> {
    const pieces = new Pieces(grid.width, grid.height)
    for (const area of grid.all()) {
      const bin = (await land.of(area, () => this.roughened(read, area, grid, s))) ?? new Uint8Array(area.columns * area.rows)
      const { labels, count } = labelPieces(Float32Array.from(bin), area.columns, area.rows, (v) => v === LAND)
      pieces.add(area, labels, count)
    }
    return pieces
  }

  /** Pruning small islands needs each island whole: they are gathered over all of the map; the coast and rings read a few cells around the part. */
  readonly passes: GraphNodePasses<GraphNodeIO, Coast> = {
    gather: async (io, read) => {
      const s = this.settings(io)
      const land: Coast['land'] = new ChunkKeep()
      return { land, islands: s.minIsland > 0 ? await this.islands(read, new PassGrid(io.extent.width, io.extent.height), s, land) : null }
    },
    give: async (io, { islands, land }, read) => {
      const src = io.input('terrain')
      if (src?.kind !== 'map') return {}
      const s = this.settings(io)
      const part = partOfIo(io)
      const around = grownArea(part, COAST_RING_REACH, io.extent.width, io.extent.height)
      const bin = new Uint8Array(around.columns * around.rows)
      for (const raw of passChunksOver(around)) {
        const chunk = keptToMap(raw, io.extent.width, io.extent.height)
        const both = sharedArea(chunk, around)
        if (!both) continue
        const chunkBin = await land.of(chunk, () => this.roughened(read, chunk, io.extent, s))
        if (!chunkBin) {
          io.issue('The map has no land channel; wire Land')
          return {}
        }
        const labels = islands ? labelPieces(Float32Array.from(chunkBin), chunk.columns, chunk.rows, (v) => v === LAND).labels : null
        for (let r = both.row; r < both.row + both.rows; r++) {
          for (let c = both.column; c < both.column + both.columns; c++) {
            const at = (r - chunk.row) * chunk.columns + c - chunk.column
            const piece = islands && labels ? islands.pieceOf(chunk, labels[at]) : -1
            const pruned = piece >= 0 && islands !== null && islands.size(piece) < s.minIsland
            bin[(r - around.row) * around.columns + c - around.column] = pruned ? VOID : chunkBin[at]
          }
        }
      }
      const wide = around.columns === part.columns && around.rows === part.rows ? src : (await read(around)).input('terrain')
      if (wide?.kind !== 'map') return {}
      const out = setLand(cloneMap(wide.map), bin, s.rings)
      return { terrain: mapOut(cropMap(out, part.column - around.column, part.row - around.row, part.columns, part.rows)) }
    }
  }
}

registerMapNode(new CoastPassNode())
