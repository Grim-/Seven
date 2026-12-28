import type { ReactNode } from 'react'
import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { BRUSH_RESIZE_KEY } from './brushKeys'

/** One thing a brush paints with, and its share of a stroke. */
export interface BrushMixEntry {
  value: string
  share: number
}

/** A setting a brush changes on the canvas: hold its key, then turn the wheel or drag. */
export interface BrushAdjust<Opts> {
  /** The held keybind. */
  keybind: string
  /** The options after one notch of the wheel (`up` makes it bigger). */
  step(opts: Opts, up: boolean): Partial<Opts>
  /** The options after a drag `dx` screen pixels from where it began, given the options then. */
  drag(start: Opts, dx: number): Partial<Opts>
  /** The setting as a short readout under the pointer. */
  readout(opts: Opts): string
}

/** Screen pixels of drag per step of an adjustment. */
export const ADJUST_DRAG_PX = 12

/**
 * A brush: what a painting or placing tool lays down and how. Every brush is its own class extending this one. It says
 * what its palette offers, what it paints with now (a mix of several, each with a share, when it `mixes`), its own
 * settings (shown in its palette, at its tool's button or at the pointer on its key) and what it changes on the canvas
 * with a held key.
 */
export abstract class MapBrush<Ctx, Opts extends object> {
  abstract readonly id: string
  /** Paints with several at once, each with a share; otherwise a pick replaces what it held. */
  readonly mixes: boolean = false

  /** What its palette offers, as pictures. */
  abstract choices(ctx: Ctx): LibraryChoice[]
  /** What it paints with now. */
  abstract mix(opts: Opts): readonly BrushMixEntry[]
  /** The options with a new mix. */
  abstract withMix(ctx: Ctx, opts: Opts, mix: readonly BrushMixEntry[]): Partial<Opts>

  /** Its own settings, under its choices in its palette. */
  settings(_props: ToolProps<Ctx, Opts>): ReactNode {
    return null
  }

  /** What it changes on the canvas with a held key. */
  adjusts(): readonly BrushAdjust<Opts>[] {
    return []
  }

  /** What it paints with, named, for its tool's status line; empty when it holds nothing. */
  holding(ctx: Ctx, opts: Opts): string {
    const choices = this.choices(ctx)
    return this.mix(opts)
      .map((m) => choices.find((c) => c.value === m.value)?.label ?? m.value)
      .join(', ')
  }

  /** The mix after picking `value` in the palette: the only one, or with `add` (a Ctrl-pick) toggled in a mix. */
  picked(opts: Opts, value: string, add: boolean): BrushMixEntry[] {
    const mix = this.mix(opts)
    if (!this.mixes || !add) return [{ value, share: 1 }]
    return mix.some((m) => m.value === value) ? mix.filter((m) => m.value !== value) : [...mix, { value, share: 1 }]
  }
}

/** A value from a mix by share, `roll` in [0, 1); null for an empty mix. */
export function rollMix(mix: readonly BrushMixEntry[], roll: number): string | null {
  const total = mix.reduce((sum, m) => sum + Math.max(0, m.share), 0)
  if (total <= 0) return mix[0]?.value ?? null
  let left = roll * total
  for (const m of mix) {
    left -= Math.max(0, m.share)
    if (left < 0) return m.value
  }
  return mix[mix.length - 1]?.value ?? null
}

/** The brush's size (whole tiles, 1 to `max`) held on Ctrl, for a brush whose options have `size`. */
export function sizeAdjust<Opts extends { size: number }>(max: number): BrushAdjust<Opts> {
  const fit = (size: number) => Math.max(1, Math.min(max, Math.round(size)))
  return {
    keybind: BRUSH_RESIZE_KEY,
    step: (opts, up) => ({ size: fit(opts.size + (up ? 1 : -1)) }) as Partial<Opts>,
    drag: (start, dx) => ({ size: fit(start.size + dx / ADJUST_DRAG_PX) }) as Partial<Opts>,
    readout: (opts) => `${opts.size} × ${opts.size}`
  }
}
