import { registerSurface } from './registry'

registerSurface({
  id: 'button-secondary',
  label: 'Buttons',
  group: 'Buttons',
  colours: ['panel', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['label'],
  contrastPair: ['panel', 'ink']
})
