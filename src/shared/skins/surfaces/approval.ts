import { registerSurface } from './registry'

registerSurface({
  id: 'approval',
  label: 'Approval prompts',
  group: 'Windows',
  colours: ['panel', 'ink', 'dim', 'line', 'accent', 'alert'],
  textRoles: ['label'],
  usesBlur: true,
  contrastPair: ['panel', 'ink']
})
