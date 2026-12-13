import { registerSurface } from './registry'

registerSurface({
  id: 'lock-screen',
  label: 'Lock screen',
  group: 'Windows',
  colours: ['bg', 'scrim', 'accent', 'ink'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
