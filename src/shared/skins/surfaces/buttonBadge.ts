import { registerSurface } from './registry'

registerSurface({
  id: 'button-badge',
  label: 'Badge buttons',
  group: 'Buttons',
  colours: ['accent', 'accent-soft', 'ink', 'line'],
  textRoles: ['label'],
  contrastPair: ['panel', 'accent']
})
