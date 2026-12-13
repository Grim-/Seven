import { registerSurface } from './registry'

registerSurface({
  id: 'chat-popover',
  label: 'Chat input pop-ups',
  group: 'Chat',
  colours: ['bg', 'panel', 'ink', 'dim', 'line', 'accent'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
