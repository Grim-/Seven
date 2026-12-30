import { registerSurface } from './registry'

registerSurface({
  id: 'chat-field',
  label: 'Chat text box',
  group: 'Chat',
  colours: ['well', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['input'],
  contrastPair: ['well', 'ink']
})
