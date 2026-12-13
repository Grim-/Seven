import { registerSurface } from './registry'

registerSurface({
  id: 'sidebar',
  label: 'Side panel',
  group: 'Frames',
  colours: ['sidebar', 'panel', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['title', 'label'],
  usesFrame: true,
  usesBlur: true,
  contrastPair: ['sidebar', 'ink']
})
