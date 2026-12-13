import { registerSurface } from './registry'

registerSurface({
  id: 'app',
  label: 'The whole window',
  group: 'App',
  colours: ['bg', 'ink', 'dim', 'accent', 'line'],
  contrastPair: ['bg', 'ink']
})
