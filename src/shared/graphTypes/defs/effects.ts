import { burstsOf } from '../effects'
import { registerGraphType } from '../types'

registerGraphType({
  id: 'bursts',
  label: 'Bursts',
  domain: 'bursts',
  fieldable: false,
  widget: 'bursts',
  tone: 'amber',
  shape: 'collection',
  family: 'Visuals & Curves',
  order: 73,
  inline: (raw) => {
    const bursts = burstsOf(raw)
    return bursts?.length ? { kind: 'bursts', bursts } : null
  },
  stored: (value) => (value.kind === 'bursts' ? value.bursts : null)
})

registerGraphType({ id: 'trigger', label: 'Flow', domain: 'trigger', fieldable: false, widget: null, tone: 'alert', flow: 'event', shape: 'flow', family: 'Flow', order: 70 })
registerGraphType({ id: 'behavior', label: 'Behaviour', domain: 'behavior', fieldable: false, widget: null, tone: 'purple', family: 'Visuals & Curves', order: 71 })
registerGraphType({ id: 'vfxShape', label: 'Spawn Shape', domain: 'vfxShape', fieldable: false, widget: null, tone: 'teal', family: 'Visuals & Curves', order: 74 })
registerGraphType({ id: 'vfxMotion', label: 'Motion Path', domain: 'vfxMotion', fieldable: false, widget: null, tone: 'purple', family: 'Visuals & Curves', order: 75 })
registerGraphType({
  id: 'vfxColor',
  label: 'Effect Color',
  domain: 'vfxColor',
  fieldable: false,
  widget: 'vfxColor',
  tone: 'pink',
  family: 'Visuals & Curves',
  order: 72,
  inline: (raw) => (typeof raw === 'string' && raw ? { kind: 'vfxColor', color: raw } : null),
  stored: (value) => (value.kind === 'vfxColor' ? value.color : null)
})
