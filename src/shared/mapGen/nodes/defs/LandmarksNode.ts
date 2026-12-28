import { dungeonAnchorsFrom, isDungeonMap, newOverworldTally, OVERWORLD_RING_REACH, overworldAnchorsFrom, primaryShapes, tallyOverworld } from 'agent_map_gen'
import { grownArea, movedShape, type AreaInputs, type GraphNodeIO, type GraphNodePasses, type GridArea, type MapInputSpec, type MapOutputSpec, type MapValue, type ShapeItem } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { PassGrid } from '../chunkEdges'
import { fieldValue, numIn } from '../io'
import { IntPort, landmarksPort, mapInPort } from '../ports'

/** The map wired in over an area, read with `read`. */
async function mapIn(read: AreaInputs, area: GridArea): Promise<MapValue | null> {
  const value = (await read(area)).input('in')
  return value?.kind === 'map' ? value.map : null
}

type Link = { a: string; b: string; length?: number }

/** A dungeon's rooms and the links between them over all of the map, a chunk at a time (each room once, where it is first met). */
async function dungeonShapes(read: AreaInputs, grid: PassGrid): Promise<{ items: ShapeItem[]; links: Link[] }> {
  const items = new Map<string, ShapeItem>()
  const links = new Map<string, Link>()
  for (const area of grid.all()) {
    const map = await mapIn(read, area)
    const shapes = map ? primaryShapes(map) : null
    for (const item of shapes?.items ?? []) if (!items.has(item.id)) items.set(item.id, movedShape(item, area.column, area.row))
    for (const link of shapes?.links ?? []) links.set(`${link.a}|${link.b}`, link)
  }
  return { items: [...items.values()], links: [...links.values()] }
}

/** An overworld's inland cells and first river cell over all of the map, a chunk at a time (each read wide enough for its coast rings). */
async function overworldTally(read: AreaInputs, grid: PassGrid) {
  const tally = newOverworldTally()
  for (const area of grid.all()) {
    const around = grownArea(area, OVERWORLD_RING_REACH, grid.width, grid.height)
    const map = await mapIn(read, around)
    if (!map) continue
    tallyOverworld(map, tally, {
      origin: { x: around.column, y: around.row },
      width: grid.width,
      core: { x: area.column - around.column, y: area.row - around.row, width: area.columns, height: area.rows }
    })
  }
  return tally
}

export class LandmarksNode extends MapPassesNodeDef {
  readonly id = 'semantic_anchors'
  readonly label = 'Landmarks'
  readonly group = 'Select & Analyze'
  readonly order = 340
  readonly description = 'Finds landmark spots (spawn, boss, shrine, peaks, shores…) on a map and writes their IDs (1..N) onto a grid.'
  readonly inputs: readonly MapInputSpec[] = [
    mapInPort(),
    new IntPort('maxAnchors', 'Max Markers', { default: 12, span: { min: 1, max: 32, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [landmarksPort()]

  /** Picks landmarks from the whole map, gathered a chunk at a time: the cells they sit on. */
  readonly passes: GraphNodePasses<GraphNodeIO, { x: number; y: number }[] | null> = {
    gather: async (io, read) => {
      const src = io.input('in')
      if (src?.kind !== 'map') return null
      const grid = new PassGrid(io.extent.width, io.extent.height)
      const origin = String(src.map.attachments.origin ?? '')
      const anchors = isDungeonMap(src.map)
        ? dungeonAnchorsFrom(await dungeonShapes(read, grid), grid.width, grid.height, origin)
        : overworldAnchorsFrom(await overworldTally(read, grid), grid.width, grid.height, origin)
      return Object.values(anchors.places)
        .slice(0, Math.max(1, Math.round(numIn(io, 'maxAnchors', 12))))
        .map((p) => ({ x: Math.max(0, Math.min(grid.width - 1, Math.round(p.x))), y: Math.max(0, Math.min(grid.height - 1, Math.round(p.y))) }))
    },
    give: (io, places) => {
      if (!places) return {}
      const values = new Float32Array(io.width * io.height)
      places.forEach((p, i) => {
        if (p.x >= io.column && p.y >= io.row && p.x < io.column + io.width && p.y < io.row + io.height) values[(p.y - io.row) * io.width + p.x - io.column] = i + 1
      })
      return { anchors: fieldValue(io.width, io.height, values) }
    }
  }
}

registerMapNode(new LandmarksNode())
