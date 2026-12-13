import { registerSurface } from './registry'

registerSurface({
  id: 'popover',
  label: 'Pop-up menus',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'accent', 'shade'],
  textRoles: ['label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
