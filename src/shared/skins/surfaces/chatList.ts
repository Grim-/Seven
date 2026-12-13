import { registerSurface } from './registry'

registerSurface({
  id: 'chat-list',
  label: 'Chat sidebar (Chats)',
  group: 'Chat',
  colours: ['panel', 'well', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['title', 'label'],
  usesFrame: true,
  usesBlur: true,
  contrastPair: ['panel', 'ink']
})
