import { Container, Mesh, MeshGeometry, type DestroyOptions, type Texture, type TextureSource } from 'pixi.js'
import type { TileLayerData } from '@shared/maps'
import type { TileChunk } from '@shared/mapLayers/chunk'
import type { PaintContext } from './paint'

const FLIP_H = 0x80000000
const FLIP_V = 0x40000000
const DIAGONAL = 0x20000000

/** The two triangles of a tile, by its corners: top left, top right, bottom right, bottom left. */
const TRIANGLES = [0, 1, 2, 0, 2, 3]

interface PlacedTile {
  gid: number
  texture: Texture
  /** Its middle, in the layer's pixels. */
  x: number
  y: number
}

/** Tiles from one sheet drawn as one thing on the stage, however many they are. */
class TileMesh extends Mesh<MeshGeometry> {
  constructor(sheet: Texture, tiles: readonly PlacedTile[]) {
    super({ texture: sheet, geometry: tileGeometry(tiles) })
  }

  /** Its corners are its own, so they leave the graphics card with it. */
  override destroy(options?: DestroyOptions): void {
    const { geometry } = this
    super.destroy(options)
    geometry?.destroy(true)
  }
}

function tileGeometry(tiles: readonly PlacedTile[]): MeshGeometry {
  const positions = new Float32Array(tiles.length * 8)
  const uvs = new Float32Array(tiles.length * 8)
  const indices = new Uint32Array(tiles.length * 6)
  tiles.forEach(({ gid, texture, x, y }, i) => {
    const flipH = gid & FLIP_H ? -1 : 1
    const flipV = gid & FLIP_V ? -1 : 1
    const w = texture.width / 2
    const h = texture.height / 2
    const uv = texture.uvs
    uvs.set([uv.x0, uv.y0, uv.x1, uv.y1, uv.x2, uv.y2, uv.x3, uv.y3], i * 8)
    ;[[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([dx, dy], corner) => {
      const at = i * 8 + corner * 2
      // A tile turned on its diagonal has its sides swapped, then flipped.
      positions[at] = x + (gid & DIAGONAL ? flipH * dy : flipH * dx)
      positions[at + 1] = y + (gid & DIAGONAL ? flipV * dx : flipV * dy)
    })
    TRIANGLES.forEach((corner, n) => (indices[i * 6 + n] = i * 4 + corner))
  })
  return new MeshGeometry({ positions, uvs, indices })
}

/** The tiles of a chunk that show something, row by row; `overlap` when any reaches past its own square of the grid. */
function placedTiles(layer: TileLayerData, ctx: PaintContext, chunk: TileChunk): { tiles: PlacedTile[]; overlap: boolean } {
  const { tile } = ctx.map
  const tiles: PlacedTile[] = []
  let overlap = false
  for (let row = chunk.row; row < chunk.row + chunk.rows; row++) {
    for (let col = chunk.column; col < chunk.column + chunk.columns; col++) {
      const gid = ctx.reader.tile(layer, col, row)
      if (!gid) continue
      const texture = ctx.tile(gid)
      if (!texture) continue
      const { width, height } = texture
      overlap ||= width > tile.w || height > tile.h || Boolean(gid & DIAGONAL && width !== height)
      tiles.push({ gid, texture, x: col * tile.w + width / 2, y: row * tile.h + tile.h - height / 2 })
    }
  }
  return { tiles, overlap }
}

/** Tiles gathered by sheet; those that overlap keep their order, so only neighbours from one sheet are gathered. */
function bySheet(tiles: readonly PlacedTile[], overlap: boolean): { sheet: TextureSource; tiles: PlacedTile[] }[] {
  const groups: { sheet: TextureSource; tiles: PlacedTile[] }[] = []
  for (const tile of tiles) {
    const sheet = tile.texture.source
    const group = overlap ? groups.at(-1) : groups.find((g) => g.sheet === sheet)
    if (group?.sheet === sheet) group.tiles.push(tile)
    else groups.push({ sheet, tiles: [tile] })
  }
  return groups
}

/** One chunk of a tile layer, in the layer's own pixels: a mesh for each sheet its tiles come from. */
export function paintTileChunk(layer: TileLayerData, ctx: PaintContext, chunk: TileChunk): Container {
  const root = new Container()
  const { tiles, overlap } = placedTiles(layer, ctx, chunk)
  const sheets = new Map([...ctx.textures.values()].map((t) => [t.source, t]))
  for (const group of bySheet(tiles, overlap)) {
    const sheet = sheets.get(group.sheet)
    if (!sheet) throw new Error(`${layer.name} has tiles from a picture that isn't loaded.`)
    root.addChild(new TileMesh(sheet, group.tiles))
  }
  return root
}
