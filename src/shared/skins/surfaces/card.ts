import { registerSurface } from './registry'

registerSurface({
  id: 'card',
  label: 'Cards & tiles',
  group: 'Frames',
  colours: ['card', 'card-hover', 'surface', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['title', 'label'],
  usesFrame: true,
  contrastPair: ['card', 'ink']
})
