import { registerSurface } from './registry'

registerSurface({
  id: 'field',
  label: 'Text fields',
  group: 'Controls',
  colours: ['well', 'ink', 'dim', 'line', 'line-hover', 'accent'],
  textRoles: ['input'],
  contrastPair: ['well', 'ink']
})
