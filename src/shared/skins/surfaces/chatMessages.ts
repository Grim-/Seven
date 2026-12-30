import { registerSurface } from './registry'

registerSurface({
  id: 'chat-messages',
  label: 'Chat messages',
  group: 'Chat',
  colours: ['panel', 'ink', 'dim'],
  textRoles: ['body'],
  contrastPair: ['panel', 'ink']
})
