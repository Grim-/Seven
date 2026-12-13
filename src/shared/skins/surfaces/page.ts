import { registerSurface } from './registry'

registerSurface({
  id: 'page',
  label: 'Page view',
  group: 'Frames',
  colours: ['bg', 'panel', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['heading', 'title', 'eyebrow'],
  contrastPair: ['bg', 'ink']
})
