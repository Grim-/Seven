import { biomeTileAt, type BiomeCellReader } from './biomes'

/**
 * How a Float picks a Tile or Biome in Ramp mode, set on the port. `stops`: an ordered list, each
 * code at a position. `biome`: the Float is read as one of the Biome's channels and its rules give
 * the Tile (Tile ports only).
 */
export type RampSpec =
  | { stops: readonly { at: number; code: number }[] }
  | { biome: number; channel: string }

/** The code a ramp gives for `v` at cell `i`: the last stop at or below it (the first below every stop); null with no stops. */
export function sampleRamp(spec: RampSpec, v: number, reader: BiomeCellReader, i: number): number | null {
  if ('biome' in spec) return biomeTileAt(spec.biome, 0, { ...reader, overrides: { ...reader.overrides, [spec.channel]: v } }, i)
  if (!spec.stops.length) return null
  const stops = [...spec.stops].sort((a, b) => a.at - b.at)
  let code = stops[0].code
  for (const stop of stops) if (stop.at <= v) code = stop.code
  return code
}
