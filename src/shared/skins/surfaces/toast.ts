import { registerSurface } from './registry'

registerSurface({
  id: 'toast',
  label: 'Toasts',
  group: 'Windows',
  colours: ['bg', 'ink', 'dim', 'line', 'ok', 'warn', 'alert'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
