import { compOver, partOfIo, type AreaInputs, type GraphNodeIO, type GraphNodeLook, type GraphNodePasses, type GraphNodeResult, type GraphValue, type GridArea, type MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import { MaskCeiling, scaledMask, type ErodedArea } from '../../erosion'
import { fieldValue } from '../io'
import { keptToMap, passChunks } from '../passes'
import { heightOutPort } from '../ports'

/** The ground's span over all of the map, and the ceilings its two masks are scaled against. */
export interface ErosionScale {
  lo: number
  span: number
  taken: number
  laid: number
}

/** The height of input `in` over an area: a Map's height channel, or a Number's first lane. */
export function heightOver(value: GraphValue | null, area: GridArea): Float32Array | null {
  if (value?.kind === 'map') return value.map.channels.height ?? null
  return value?.kind === 'number' && value.lanes[0] !== undefined ? compOver(value.lanes[0], area.columns, area.rows) : null
}

/** The height of input `in` over an area, read with `read`, spread 0..1 over the map's span. */
export async function spreadHeightIn(read: AreaInputs, area: GridArea, scale: ErosionScale): Promise<Float32Array> {
  const height = heightOver((await read(area)).input('in'), area) ?? new Float32Array(area.columns * area.rows)
  return height.map((v) => (v - scale.lo) / scale.span)
}

/**
 * A node eroding a height field (or a Map's height channel): Thermal and Hydraulic Erosion. A subclass says what its
 * second mask is (`laidPort`), and erodes an area of the map (`erode`), reading what it needs around it; `kept` is what
 * one run keeps between areas (`keep`). The ground's span and the masks' ceilings are gathered over all of the map a
 * chunk at a time.
 */
export abstract class ErosionNodeDef<K> extends MapPassesNodeDef {
  readonly group = 'Terrain & Hydrology'
  readonly look: GraphNodeLook = { picture: 'height' }
  /** Its Erosion mask. */
  abstract readonly takenPort: MapOutputSpec
  /** Its second mask (where the ground is laid down). */
  abstract readonly laidPort: MapOutputSpec
  /** What one run keeps between the areas it erodes. */
  abstract keep(): K
  /** Erodes `area`: heights spread 0..1 over the map's span, and raw amounts taken and laid. */
  abstract erode(io: GraphNodeIO, read: AreaInputs, area: GridArea, scale: ErosionScale, kept: K): Promise<ErodedArea>

  get outputs(): readonly MapOutputSpec[] {
    return [heightOutPort(), this.takenPort, this.laidPort]
  }

  readonly passes: GraphNodePasses<GraphNodeIO, ErosionScale | null> = {
    gather: (io, read) => this.gatherScale(io, read),
    give: (io, scale, read) => this.give(io, read, scale)
  }

  private async gatherScale(io: GraphNodeIO, read: AreaInputs): Promise<ErosionScale | null> {
    const src = io.input('in')
    if (src?.kind === 'map' && !src.map.channels.height) return null
    if (src?.kind !== 'map' && src?.kind !== 'number') return null
    const { width, height } = io.extent
    if (width < 3 || height < 3) return null
    let lo = Infinity
    let hi = -Infinity
    for (const area of passChunks(width, height)) {
      for (const v of heightOver((await read(area)).input('in'), area) ?? []) {
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
    }
    if (!(hi - lo > 1e-6)) return null
    const scale: ErosionScale = { lo, span: hi - lo, taken: 0, laid: 0 }
    const taken = new MaskCeiling()
    const laid = new MaskCeiling()
    for (const step of [(c: MaskCeiling, raw: Float32Array) => c.measure(raw), (c: MaskCeiling, raw: Float32Array) => c.count(raw)]) {
      const kept = this.keep()
      for (const area of passChunks(width, height)) {
        const eroded = await this.erode(io, read, keptToMap(area, width, height), scale, kept)
        step(taken, eroded.eroded)
        step(laid, eroded.deposited)
      }
    }
    return { ...scale, taken: taken.ceiling(), laid: laid.ceiling() }
  }

  private async give(io: GraphNodeIO, read: AreaInputs, scale: ErosionScale | null): Promise<GraphNodeResult> {
    const src = io.input('in')
    if (src?.kind === 'map' && !src.map.channels.height) {
      io.issue('The map has no height channel; wire Elevation first or pass a Float height field.')
      return {}
    }
    const part = partOfIo(io)
    const height = heightOver(src, part)
    if (!height) return {}
    const none = new Float32Array(height.length)
    const field = (values: Float32Array) => fieldValue(io.width, io.height, values)
    if (!scale) return { height: field(new Float32Array(height)), [this.takenPort.id]: field(none), [this.laidPort.id]: field(none) }
    const eroded = await this.erode(io, read, part, scale, this.keep())
    return {
      height: field(eroded.height.map((v) => scale.lo + v * scale.span)),
      [this.takenPort.id]: field(scaledMask(eroded.eroded, scale.taken)),
      [this.laidPort.id]: field(scaledMask(eroded.deposited, scale.laid))
    }
  }
}
