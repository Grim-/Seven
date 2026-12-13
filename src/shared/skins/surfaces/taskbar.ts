import { registerSurface } from './registry'

registerSurface({
  id: 'taskbar',
  label: 'Taskbar (bottom nav)',
  group: 'Frames',
  colours: ['bg', 'ink', 'dim', 'line', 'accent'],
  textRoles: ['label'],
  usesBlur: true,
  contrastPair: ['bg', 'ink']
})
