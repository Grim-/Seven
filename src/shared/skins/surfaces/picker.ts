import { registerSurface } from './registry'

registerSurface({
  id: 'picker',
  label: 'Pickers',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'accent', 'shade'],
  textRoles: ['label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
