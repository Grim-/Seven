import { registerSurface } from './registry'

registerSurface({
  id: 'lock-card',
  label: 'Lock screen card',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'accent', 'shade'],
  textRoles: ['title', 'label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
