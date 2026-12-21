import type { Container, Texture } from 'pixi.js'
import type { MapData, MapLayer, ObjectLayerData } from '@shared/maps'

export interface PictureSprite {
  texture: Texture
  pivot: { x: number; y: number }
}

export interface PaintContext {
  map: MapData
  textures: Map<string, Texture>
  paint: (layers: MapLayer[]) => Container
  object: (target: Container, object: ObjectLayerData) => void
  tile: (gid: number) => Texture | null
  picture: (ref: string) => PictureSprite | null
}

export type LayerPainter<L extends MapLayer = MapLayer> = (layer: L, ctx: PaintContext) => Container
