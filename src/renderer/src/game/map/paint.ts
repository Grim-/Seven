import type { Container, Texture } from 'pixi.js'
import type { MapData, MapLayer, ObjectLayerData, Tileset } from '@shared/maps'
import type { TileChunk } from '@shared/mapLayers/chunk'
import type { LayerReader } from '@shared/mapLayers'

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
  /** Reads the layers' tiles where they are held. */
  reader: LayerReader
}

export type LayerPainter<L extends MapLayer = MapLayer> = (layer: L, ctx: PaintContext) => Container

/** Paints one chunk of a layer, in the layer's own pixels. */
export type ChunkPainter<L extends MapLayer = MapLayer> = (layer: L, ctx: PaintContext, chunk: TileChunk) => Container

/** The tiles a part of a layer shows now, row by row. */
export type PieceTiles<L extends MapLayer = MapLayer> = (layer: L, piece: TileChunk, reader: LayerReader) => Uint32Array

/** What drawing a layer's chunk onto a canvas needs. */
export interface DrawContext {
  tilesets: readonly Tileset[]
  /** The map's tile size, in map pixels. */
  tile: { w: number; h: number }
  /** A stored picture (by asset id), once loaded. */
  image(asset: string): CanvasImageSource | undefined
  /** Where the layer's tiles are read. */
  reader: LayerReader
  /** The same object while the tilesets and their pictures are the same, loaded here yet or not: what a chunk's saved picture is known to be drawn with. */
  look?: object
}

/**
 * Draws one chunk of a layer onto a canvas, its top-left at the origin, in the layer's own pixels: how it is drawn from
 * afar, as one picture. False when a picture it needs wasn't loaded yet.
 */
export type ChunkDrawer<L extends MapLayer = MapLayer> = (g: CanvasRenderingContext2D, layer: L, chunk: TileChunk, ctx: DrawContext) => boolean
