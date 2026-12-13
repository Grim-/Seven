import { registerSurface } from './registry'

registerSurface({
  id: 'button-danger',
  label: 'Danger buttons',
  group: 'Buttons',
  colours: ['alert', 'ink'],
  textRoles: ['label'],
  contrastPair: ['alert', 'ink']
})
