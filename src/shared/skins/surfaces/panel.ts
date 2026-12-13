import { registerSurface } from './registry'

registerSurface({
  id: 'panel',
  label: 'Panels',
  group: 'Frames',
  colours: ['panel', 'ink', 'dim', 'faint', 'line', 'accent'],
  textRoles: ['title', 'label'],
  usesFrame: true,
  usesBlur: true,
  contrastPair: ['panel', 'ink']
})
