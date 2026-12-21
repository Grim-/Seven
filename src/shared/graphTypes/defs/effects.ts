import { burstsOf } from '../effects'
import { registerGraphType } from '../types'

registerGraphType({
  id: 'bursts',
  label: 'Bursts',
  domain: 'bursts',
  fieldable: false,
  widget: 'bursts',
  tone: 'cyan',
  order: 73,
  inline: (raw) => {
    const bursts = burstsOf(raw)
    return bursts?.length ? { kind: 'bursts', bursts } : null
  },
  stored: (value) => (value.kind === 'bursts' ? value.bursts : null)
})

registerGraphType({ id: 'trigger', label: 'Event', domain: 'trigger', fieldable: false, widget: null, tone: 'alert', flow: 'event', order: 70 })
registerGraphType({ id: 'behavior', label: 'Behaviour', domain: 'behavior', fieldable: false, widget: null, tone: 'cyan', order: 71 })
registerGraphType({ id: 'vfxShape', label: 'Spawn Shape', domain: 'vfxShape', fieldable: false, widget: null, tone: 'ok', order: 74 })
registerGraphType({ id: 'vfxMotion', label: 'Motion', domain: 'vfxMotion', fieldable: false, widget: null, tone: 'purple', order: 75 })
registerGraphType({
  id: 'vfxColor',
  label: 'VFX Color',
  domain: 'vfxColor',
  fieldable: false,
  widget: 'vfxColor',
  tone: 'purple',
  order: 72,
  inline: (raw) => (typeof raw === 'string' && raw ? { kind: 'vfxColor', color: raw } : null),
  stored: (value) => (value.kind === 'vfxColor' ? value.color : null)
})
