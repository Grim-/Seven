import { registerSurface } from './registry'

registerSurface({
  id: 'top-bar',
  label: 'Title bar',
  group: 'Frames',
  colours: ['bg', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['label'],
  contrastPair: ['bg', 'ink']
})
