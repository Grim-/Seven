import { registerSurface } from './registry'

registerSurface({
  id: 'data-rail',
  label: 'Data sidebar',
  group: 'Frames',
  colours: ['sidebar', 'panel', 'ink', 'dim', 'faint', 'accent'],
  textRoles: ['eyebrow', 'label'],
  usesBlur: true,
  contrastPair: ['sidebar', 'ink']
})
