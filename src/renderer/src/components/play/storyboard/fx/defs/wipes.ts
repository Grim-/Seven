import { registerStageFx } from '../registry'

const SHEET = 'linear-gradient(90deg, color-mix(in srgb, var(--color-bg) 92%, transparent), var(--color-bg))'

registerStageFx({
  id: 'wipe_right',
  label: 'Wipe Right',
  group: 'wipe',
  description: 'A panel sweeps across the stage left to right.',
  defaultMs: 460,
  easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
  cover: { background: SHEET, open: { transform: 'translateX(-101%)' }, covered: { transform: 'translateX(0%)' } }
})

registerStageFx({
  id: 'wipe_left',
  label: 'Wipe Left',
  group: 'wipe',
  description: 'A panel sweeps across the stage right to left.',
  defaultMs: 460,
  easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
  cover: { background: SHEET, open: { transform: 'translateX(101%)' }, covered: { transform: 'translateX(0%)' } }
})

registerStageFx({
  id: 'wipe_up',
  label: 'Wipe Up',
  group: 'wipe',
  description: 'A panel rises over the stage from below.',
  defaultMs: 460,
  easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
  cover: { background: SHEET, open: { transform: 'translateY(101%)' }, covered: { transform: 'translateY(0%)' } }
})

registerStageFx({
  id: 'page_turn',
  label: 'Page Turn',
  group: 'wipe',
  description: 'A leaf of parchment turns over the scene — storybook pacing.',
  defaultMs: 620,
  easing: 'cubic-bezier(0.45, 0, 0.3, 1)',
  cover: {
    background:
      'linear-gradient(100deg, color-mix(in srgb, var(--color-panel) 96%, transparent), color-mix(in srgb, var(--color-bg) 92%, transparent))',
    open: { transform: 'translateX(-101%) skewX(-6deg)' },
    covered: { transform: 'translateX(0%) skewX(0deg)' }
  }
})
