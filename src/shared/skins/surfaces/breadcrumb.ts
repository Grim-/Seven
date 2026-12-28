import { registerSurface } from './registry'

registerSurface({
  id: 'breadcrumb',
  label: 'Breadcrumbs',
  group: 'Frames',
  colours: ['well', 'panel', 'ink', 'dim', 'faint', 'line', 'accent', 'accent-soft'],
  textRoles: ['label'],
  contrastPair: ['well', 'ink']
})
