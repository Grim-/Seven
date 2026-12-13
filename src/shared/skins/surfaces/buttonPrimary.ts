import { registerSurface } from './registry'

registerSurface({
  id: 'button-primary',
  label: 'Primary buttons',
  group: 'Buttons',
  colours: ['accent', 'on-accent', 'accent-soft'],
  textRoles: ['label'],
  contrastPair: ['accent', 'on-accent']
})
