import type { TileArea } from '@shared/mapLayers'
import type { BrushShape } from '../../wangAutoTile'

/** The brush settings every painting tool shares: how it paints (its mode) and the brush's footprint. */
export interface PaintBrushOptions {
  /** Its paint mode's id (`paintModeRegistry`). */
  mode: string
  size: number
  shape: BrushShape
  falloff: number
  density: number
}

/** A tile of a paint preview and how to draw what it will become, in canvas pixels. */
export interface GhostTile {
  column: number
  row: number
  draw: (draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void
}

/** A map made in the generator, held to stamp its shape. */
export interface PaintStamp {
  width: number
  height: number
  mask: Uint8Array
  label?: string
}

/** Capabilities a paint mode inspects on its target without requiring the full live canvas target. */
export interface PaintModeHost {
  /** The stamp it holds, for targets that take stamps; left out by targets that don't. */
  readonly stamp?: PaintStamp | null
  /** Opens where stamps are made (the generator). */
  openStamps?(): void
}

/**
 * What a painting tool paints onto: a grid of tiles and what goes in them (terrain tiles, collision types…). Paint
 * modes only ever reach a target through this, so every mode works on every target that offers what it needs. Lists of
 * tiles are `tileNumber`s.
 */
export interface PaintTarget extends PaintModeHost {
  /** The tiles that can be painted (all a map can reach, for one that grows to hold what is painted). */
  readonly area: TileArea
  /** It has something to paint with (an erasing stroke needs nothing). */
  holding(): boolean
  /** Paints (or erases) `tiles`: one undo step, or part of the stroke under way when `live`. */
  paint(tiles: number[], erase: boolean, live: boolean, seed?: number): void | Promise<void>
  /** Settles a finished live stroke (`tiles`: every tile touched during the stroke), flushing deferred work once. */
  settle?(tiles: readonly number[]): void | Promise<void>
  /** The touching tiles that hold the same as this one, among those loaded (Fill's preview). */
  sameArea(col: number, row: number): number[]
  /** Captures a matcher for whatever `(col, row)` currently holds so Replace strokes only paint over matching tiles. */
  matcherAt(col: number, row: number): (tile: number) => boolean
  /** Fills (or erases) the touching tiles that hold the same as this one, loading chunks as it reaches them (`fillHolding`); settles once filled. */
  fill(col: number, row: number, erase: boolean): Promise<void>
  /** Takes what is at a tile into the brush (Pick, Alt+click). */
  pick(col: number, row: number): void
  /** Whether a tile holds what the brush holds (Ctrl+Shift erases only those). */
  holds(tile: number): boolean
  /** What painting `tiles` would change, each tile drawn as it would end up (it may reach past `tiles`). */
  ghost(tiles: number[], erase: boolean, seed?: number): GhostTile[]
}
