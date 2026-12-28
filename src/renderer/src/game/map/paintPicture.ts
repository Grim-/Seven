import { Container, Sprite } from 'pixi.js'
import type { LayerBase, PictureLayer } from '@shared/maps'
import type { PaintContext } from './paint'

export function paintPicture(layer: LayerBase & PictureLayer, ctx: PaintContext): Container {
  const root = new Container()
  const resolved = ctx.picture(layer.image)
  if (!resolved) return root
  const w = layer.size.w * layer.scale
  const h = layer.size.h * layer.scale
  const sprite = new Sprite(resolved.texture)
  sprite.anchor.set(resolved.pivot.x, resolved.pivot.y)
  sprite.width = w
  sprite.height = h
  sprite.position.set(w * resolved.pivot.x, h * resolved.pivot.y)
  if (layer.flip) sprite.scale.x = -sprite.scale.x
  sprite.angle = layer.rotation
  sprite.cullable = true
  root.addChild(sprite)
  return root
}
