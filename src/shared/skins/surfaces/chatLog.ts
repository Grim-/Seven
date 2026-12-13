import { registerSurface } from './registry'

registerSurface({
  id: 'chat-log',
  label: 'Chat log',
  group: 'Chat',
  colours: ['panel', 'bg', 'ink', 'dim', 'line'],
  usesBlur: true,
  contrastPair: ['panel', 'ink']
})
