import { registerSurface } from './registry'

registerSurface({
  id: 'slate',
  label: 'Slates',
  group: 'Windows',
  colours: ['panel', 'surface', 'ink', 'dim', 'faint', 'line', 'accent'],
  textRoles: ['label', 'title'],
  usesBlur: true,
  contrastPair: ['panel', 'ink']
})
