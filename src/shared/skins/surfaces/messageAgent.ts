import { registerSurface } from './registry'

registerSurface({
  id: 'message-agent',
  label: 'Agent messages',
  group: 'Chat',
  colours: ['panel', 'surface', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['label', 'body'],
  contrastPair: ['panel', 'ink']
})
