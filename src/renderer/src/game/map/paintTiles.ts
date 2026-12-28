import { Container, Sprite } from 'pixi.js'
import type { TileLayerData } from '@shared/maps'
import type { TileChunk } from '@shared/mapLayers/chunk'
import type { PaintContext } from './paint'

const FLIP_H = 0x80000000
const FLIP_V = 0x40000000
const DIAGONAL = 0x20000000

/** One chunk of a tile layer as sprites, in the layer's own pixels. */
export function paintTileChunk(layer: TileLayerData, ctx: PaintContext, chunk: TileChunk): Container {
  const root = new Container()
  const { tile } = ctx.map
  for (let row = chunk.row; row < chunk.row + chunk.rows; row++) {
    for (let col = chunk.column; col < chunk.column + chunk.columns; col++) {
      const gid = ctx.reader.tile(layer, col, row)
      if (!gid) continue
      const texture = ctx.tile(gid)
      if (!texture) continue
      const fh = gid & FLIP_H ? -1 : 1
      const fv = gid & FLIP_V ? -1 : 1
      const sprite = new Sprite(texture)
      sprite.anchor.set(0.5)
      sprite.position.set(col * tile.w + texture.width / 2, row * tile.h + tile.h - texture.height / 2)
      if (gid & DIAGONAL) {
        sprite.rotation = Math.PI / 2
        sprite.scale.set(fv, -fh)
      } else sprite.scale.set(fh, fv)
      root.addChild(sprite)
    }
  }
  return root
}
