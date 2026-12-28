import type { ReactNode } from 'react'
import type { Point } from '@shared/shapes'
import type { MapToolContext } from '../MapTool'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushMixEntry } from './MapBrush'

/** The largest scatter brush, in tiles across. */
export const SCATTER_MAX_SIZE = 32

/** What every scatter brush has: what it places, how wide the brush is and how close two can be. */
export interface ScatterBrushOptions {
  mix: BrushMixEntry[]
  /** Across, in tiles. */
  size: number
  /** The least distance between two placed in one stroke, in tiles. */
  spacing: number
}

/** One thing a stroke places: which of the mix, and where. */
export interface ScatterSpot {
  value: string
  at: Point
}

/** Something on the map a scatter brush can erase: its thing key, where it is and which of its choices it is (null: none). */
export interface ScatterPlaced {
  key: string
  at: Point
  value: string | null
}

/**
 * A brush that places separate things (props, spawners): a click drops one, a drag fills the circle at its spacing,
 * Shift-drag erases what is in the circle, Ctrl+Shift-drag only what the brush holds.
 */
export abstract class ScatterBrush<Opts extends ScatterBrushOptions, Ctx extends MapToolContext = MapToolContext> extends MapBrush<Ctx, Opts> {
  readonly mixes = true

  /** What of its kind is on the map now. */
  abstract placed(ctx: Ctx): ScatterPlaced[]
  /** Places spots as they are painted: the stroke's first ones begin its undo step, `more` join it. Gives what was placed (thing keys). */
  abstract place(ctx: Ctx, opts: Opts, spots: ScatterSpot[], more: boolean): string[]
  /** What the pointer carries for a value, drawn as it will be placed. */
  abstract held(ctx: Ctx, opts: Opts, value: string): ReactNode

  /** The map squares one `value` placed at `at` would block, shown under the pointer (none by default). */
  blocks(_ctx: Ctx, _opts: Opts, _value: string, _at: Point): { col: number; row: number }[] {
    return []
  }

  mix(opts: Opts): readonly BrushMixEntry[] {
    return opts.mix
  }

  withMix(_ctx: Ctx, _opts: Opts, mix: readonly BrushMixEntry[]): Partial<Opts> {
    return { mix: [...mix] } as Partial<Opts>
  }

  adjusts(): readonly BrushAdjust<Opts>[] {
    return [sizeAdjust<Opts>(SCATTER_MAX_SIZE)]
  }
}
