import { registerSurface } from './registry'

registerSurface({
  id: 'chat-input',
  label: 'Chat input',
  group: 'Chat',
  colours: ['well', 'panel', 'ink', 'faint', 'line', 'accent'],
  usesBlur: true,
  contrastPair: ['well', 'ink']
})
