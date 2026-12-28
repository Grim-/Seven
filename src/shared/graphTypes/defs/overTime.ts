import { colorStopsOf, curveStopsOf, spriteSelectionOf } from '../overTime'
import { registerGraphType } from '../types'

registerGraphType({
  id: 'curve',
  label: 'Curve',
  domain: 'curve',
  fieldable: false,
  widget: 'curve',
  tone: 'teal',
  family: 'Visuals & Curves',
  order: 60,
  inline(raw) {
    const stops = curveStopsOf(raw)
    return stops ? { kind: 'curve', stops } : null
  },
  stored: (value) => (value.kind === 'curve' ? value.stops : null)
})
registerGraphType({
  id: 'gradient',
  label: 'Gradient',
  domain: 'gradient',
  fieldable: false,
  widget: 'gradient',
  tone: 'pink',
  family: 'Visuals & Curves',
  order: 61,
  inline(raw) {
    const stops = colorStopsOf(raw)
    return stops ? { kind: 'gradient', stops } : null
  },
  stored: (value) => (value.kind === 'gradient' ? value.stops : null)
})
registerGraphType({
  id: 'sprite',
  label: 'Sprite',
  domain: 'sprite',
  fieldable: false,
  widget: 'sprite',
  tone: 'sky',
  family: 'Visuals & Curves',
  order: 62,
  inline(raw) {
    const sprite = spriteSelectionOf(raw)
    return sprite ? { kind: 'sprite', sprite } : null
  },
  stored: (value) => (value.kind === 'sprite' ? value.sprite : null)
})
