import { registerSurface } from './registry'

registerSurface({
  id: 'context-menu',
  label: 'Right-click menus',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'accent', 'alert'],
  textRoles: ['label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
