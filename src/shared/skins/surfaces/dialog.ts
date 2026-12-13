import { registerSurface } from './registry'

registerSurface({
  id: 'dialog',
  label: 'Dialogs',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'accent', 'shade'],
  textRoles: ['title', 'label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
