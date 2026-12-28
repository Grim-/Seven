import { blurField } from 'agent_map_gen'
import { cutValue, grownArea, partOfIo, type GraphNodeIO, type GraphNodePasses, type MapInputSpec, type MapOutputSpec, type PortType } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { eachField, numIn } from '../io'
import { gatherExtents, type FieldExtent } from '../passes'
import { POLY_IN, sameAsIn } from '../polyIn'
import { FloatPort, PolyPort, Vec2Port, blurPort } from '../ports'

export class SelectRangeNode extends MapPassesNodeDef {
  readonly id = 'select_range'
  readonly label = 'Select Range'
  readonly group = 'Select & Analyze'
  readonly order = 300
  readonly description =
    'Soft selection of where values sit inside a range of their own low..high span (0..1). Falloff fades it over that much of the span outside the range; Blur softens it across tiles.'
  readonly inputs: readonly MapInputSpec[] = [
    POLY_IN,
    new Vec2Port('range', 'Range', { default: [0.45, 0.7], span: { min: 0, max: 1, step: 0.01 } }),
    new FloatPort('falloff', 'Falloff', { default: 0.05, span: { min: 0, max: 0.5, step: 0.01 } }),
    blurPort()
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('mask', 'Selection', { hint: '1 in range, fading to 0' })]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'mask')
  }

  /**
   * Selects by share of each field between its lowest and highest values anywhere on the map, gathered a chunk at a
   * time; its blur reads that many cells past the part it works out.
   */
  readonly passes: GraphNodePasses<GraphNodeIO, Map<string, FieldExtent>> = {
    gather: (io, read) => gatherExtents(io, read, 'in'),
    give: async (io, extents, read) => {
      const a = numIn(io, 'range', 0.45, 0)
      const b = numIn(io, 'range', 0.7, 1)
      const from = Math.min(a, b)
      const to = Math.max(a, b)
      const falloff = numIn(io, 'falloff', 0.05)
      const blur = Math.round(numIn(io, 'blur', 0))
      const part = partOfIo(io)
      const around = grownArea(part, blur, io.extent.width, io.extent.height)
      const wider = blur > 0 ? (await read(around)).input('in') : io.input('in')
      const mask = eachField({ ...io, width: around.columns, height: around.rows }, wider, (values, w, h, key) => {
        const { lo, hi } = extents.get(key) ?? { lo: 0, hi: 1 }
        const sel = values.map((v) => {
          const n = (v - lo) / (hi - lo)
          const outside = n < from ? from - n : n > to ? n - to : 0
          return outside === 0 ? 1 : falloff > 0 ? Math.max(0, 1 - outside / falloff) : 0
        })
        return blurField(sel, w, h, blur)
      })
      return mask ? { mask: blur > 0 ? cutValue(mask, around, part) : mask } : {}
    }
  }
}

registerMapNode(new SelectRangeNode())
