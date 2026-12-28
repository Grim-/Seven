import type { GraphNodeIO, GraphNodeLook, GraphNodePasses, MapInputSpec, MapOutputSpec, PortType } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'
import { pickedCells } from '../passes'
import { POLY_IN, sameAsIn } from '../polyIn'
import { BoolPort, FloatPort, IntPort, PolyPort, Vec2Port } from '../ports'

const TWO_PI = Math.PI * 2

export class TransformSymmetryNode extends MapPassesNodeDef {
  readonly id = 'transform_symmetry'
  readonly label = 'Transform & Symmetry'
  readonly group = 'Mask & Shape Ops'
  readonly order = 166
  readonly description =
    'Offset, rotate, scale, mirror, or fold any field or whole Map into N-fold radial symmetry. Turns any generator into symmetrical arenas, arcane rings, or spirals.'
  readonly inputs: readonly MapInputSpec[] = [
    POLY_IN,
    new Vec2Port('offset', 'Offset', { default: [0, 0], span: { min: -256, max: 256, step: 1 }, hint: 'Shift in tiles (X, Y).' }),
    new FloatPort('rotate', 'Rotate', { default: 0, span: { min: -180, max: 180, step: 5 }, hint: 'Rotation in degrees.' }),
    new Vec2Port('scale', 'Scale', { default: [1, 1], span: { min: 0.1, max: 8, step: 0.05 }, hint: 'Scale factor (X, Y).' }),
    new IntPort('radialFolds', 'Radial Folds', {
      default: 1,
      span: { min: 1, max: 16, step: 1 },
      section: 'Symmetry',
      hint: '1 = off; 2–16 = N-fold radial symmetry around center.'
    }),
    new BoolPort('kaleidoscope', 'Kaleidoscope', {
      default: true,
      section: 'Symmetry',
      hint: 'Mirror alternating wedges for seamless radial symmetry (off = rotational spiral).'
    })
  ]
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'mirror',
      label: 'Mirror',
      default: 'none',
      group: 'Symmetry',
      options: [
        { value: 'none', label: 'None' },
        { value: 'x', label: 'Mirror X (Left → Right)' },
        { value: 'y', label: 'Mirror Y (Top → Bottom)' },
        { value: 'xy', label: 'Mirror XY (4-Way)' }
      ]
    },
    {
      kind: 'choice',
      id: 'edge',
      label: 'Edge Mode',
      default: 'clamp',
      group: 'Transform',
      options: [
        { value: 'clamp', label: 'Clamp' },
        { value: 'wrap', label: 'Wrap (Tile)' },
        { value: 'empty', label: 'Empty (Zero)' }
      ]
    }
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Transformed', { hint: 'Same type as input, transformed.' })]
  readonly look: GraphNodeLook = { picture: 'out' }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  /** A cell is moved, turned or mirrored from anywhere on the map: each cell of its part is picked from the chunks it comes from. */
  readonly passes: GraphNodePasses<GraphNodeIO, null> = {
    gather: async () => null,
    give: async (io, _gathered, read) => {
      const out = await pickedCells(io, read, 'in', this.samples(io))
      return out ? { out } : {}
    }
  }

  /** Per cell of the part `io` works out, the map cell it is taken from (-1: none). */
  private samples(io: GraphNodeIO): Int32Array {
    const ox = numIn(io, 'offset', 0, 0)
    const oy = numIn(io, 'offset', 0, 1)
    const deg = numIn(io, 'rotate', 0)
    const sx = Math.max(0.01, numIn(io, 'scale', 1, 0))
    const sy = Math.max(0.01, numIn(io, 'scale', 1, 1))
    const folds = Math.max(1, Math.min(16, Math.round(numIn(io, 'radialFolds', 1))))
    const kaleidoscope = numIn(io, 'kaleidoscope', 1) > 0
    const mirror = String(io.param('mirror') ?? 'none')
    const edge = String(io.param('edge') ?? 'clamp')

    const rad = (-deg * Math.PI) / 180
    const cosR = Math.cos(rad)
    const sinR = Math.sin(rad)
    const mirrorX = mirror === 'x' || mirror === 'xy'
    const mirrorY = mirror === 'y' || mirror === 'xy'
    const sector = TWO_PI / folds

    const { width: w, height: h } = io.extent
    const cx = (w - 1) * 0.5
    const cy = (h - 1) * 0.5
    const samples = new Int32Array(io.width * io.height)
    const at = (x: number, y: number) => (y - io.row) * io.width + x - io.column
    for (let y = io.row; y < io.row + io.height; y++) {
      const my = mirrorY && y > cy ? h - 1 - y : y
      for (let x = io.column; x < io.column + io.width; x++) {
        let px = mirrorX && x > cx ? w - 1 - x : x
        let py = my

        if (folds > 1) {
          const rdx = px - cx
          const rdy = py - cy
          const r = Math.hypot(rdx, rdy)
          let theta = Math.atan2(rdy, rdx)
          if (theta < 0) theta += TWO_PI
          const wedge = Math.floor(theta / sector)
          let local = theta - wedge * sector
          if (kaleidoscope && (wedge & 1) === 1) local = sector - local
          px = cx + r * Math.cos(local)
          py = cy + r * Math.sin(local)
        }

        const dx = px - cx - ox
        const dy = py - cy - oy
        const rx = (dx * cosR - dy * sinR) / sx + cx
        const ry = (dx * sinR + dy * cosR) / sy + cy
        let ix = Math.round(rx)
        let iy = Math.round(ry)

        if (edge === 'wrap') {
          ix = ((ix % w) + w) % w
          iy = ((iy % h) + h) % h
          samples[at(x, y)] = iy * w + ix
        } else if (edge === 'empty') {
          samples[at(x, y)] = ix < 0 || ix >= w || iy < 0 || iy >= h ? -1 : iy * w + ix
        } else {
          ix = Math.max(0, Math.min(w - 1, ix))
          iy = Math.max(0, Math.min(h - 1, iy))
          samples[at(x, y)] = iy * w + ix
        }
      }
    }
    return samples
  }
}

registerMapNode(new TransformSymmetryNode())
