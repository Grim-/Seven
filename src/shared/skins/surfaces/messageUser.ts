import { registerSurface } from './registry'

registerSurface({
  id: 'message-user',
  label: 'Your messages',
  group: 'Chat',
  colours: ['well', 'surface', 'ink', 'dim', 'accent', 'accent-soft'],
  textRoles: ['label', 'body'],
  contrastPair: ['well', 'ink']
})
