import { shapeCoverage, shapeNumbers, shapesOfAreas } from '../shapes'
import { domainOf, registerGraphConversion } from '../types'
import { isGrid, numberValue } from '../values'

const RASTER_STEP: Record<string, string> = {
  float: 'all shapes as coverage, 0–1',
  int: "each cell's shape number (0 = none)",
  bool: '1 where any shape covers the cell'
}

registerGraphConversion({
  id: 'shapes_to_field',
  order: 30,
  applies: (from, to) => from.type === 'shapes' && domainOf(to.type) === 'number',
  resolve(_from, to) {
    const step = RASTER_STEP[to.type]
    if (!step) return { reject: 'Shapes give a Float, Int or Bool per cell' }
    if (to.rank === 'value') return { reject: 'Shapes cover cells: wire them into a per-cell port' }
    return { result: { type: to.type, rank: 'field' }, step, spatial: true }
  },
  convert(value, _from, to) {
    if (value.kind !== 'shapes') return value
    return numberValue(to.type, [to.type === 'int' ? shapeNumbers(value.shapes) : shapeCoverage(value.shapes)])
  }
})

registerGraphConversion({
  id: 'field_to_shapes',
  order: 30,
  applies: (from, to) => from.type === 'float' && to.type === 'shapes',
  resolve(from) {
    if (from.rank !== 'field') return { reject: 'One number has no area: wire a per-cell Float' }
    return { result: { type: 'shapes', rank: 'value' }, step: 'one shape per separate area of 0.5 or more', spatial: true }
  },
  convert(value) {
    const lane = value.kind === 'number' ? value.lanes[0] : undefined
    if (lane === undefined || !isGrid(lane)) return value
    return { kind: 'shapes', shapes: shapesOfAreas(lane, lane.width, lane.height) }
  }
})
