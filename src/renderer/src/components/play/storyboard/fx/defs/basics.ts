import { registerStageFx } from '../registry'

registerStageFx({
  id: 'none',
  label: 'Cut',
  group: 'fade',
  description: 'Straight cut — the next node is simply there.',
  defaultMs: 0
})

registerStageFx({
  id: 'fade',
  label: 'Fade',
  group: 'fade',
  description: 'The scene itself fades away and the next one fades up.',
  defaultMs: 260,
  easing: 'ease',
  away: { opacity: '0' }
})

registerStageFx({
  id: 'dissolve',
  label: 'Dissolve',
  group: 'fade',
  description: 'Softens out of focus as it fades — a memory or a dream.',
  defaultMs: 520,
  easing: 'ease-in-out',
  away: { opacity: '0', filter: 'blur(14px)', transform: 'scale(1.04)' }
})

registerStageFx({
  id: 'fade_black',
  label: 'Fade to Black',
  group: 'fade',
  description: 'A dark curtain closes over the stage, film-style.',
  defaultMs: 520,
  easing: 'ease-in-out',
  cover: { background: 'var(--color-bg)', open: { opacity: '0' }, covered: { opacity: '1' } }
})

registerStageFx({
  id: 'fade_white',
  label: 'Fade to White',
  group: 'fade',
  description: 'Washes out bright — flashbacks, visions, waking up.',
  defaultMs: 520,
  easing: 'ease-in-out',
  cover: { background: 'var(--color-ink)', open: { opacity: '0' }, covered: { opacity: '1' } }
})

registerStageFx({
  id: 'flash',
  label: 'Flash Cut',
  group: 'fade',
  description: 'A hard bright snap across the cut — impacts and shocks.',
  defaultMs: 180,
  easing: 'ease-out',
  cover: { background: 'var(--color-ink)', open: { opacity: '0' }, covered: { opacity: '0.92' } }
})

registerStageFx({
  id: 'curtain_red',
  label: 'Theatre Curtain',
  group: 'wipe',
  description: 'A heavy stage curtain drops across the scene.',
  defaultMs: 700,
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  cover: {
    background:
      'linear-gradient(180deg, color-mix(in srgb, var(--color-alert) 55%, var(--color-bg)) 0%, color-mix(in srgb, var(--color-alert) 78%, var(--color-bg)) 42%, color-mix(in srgb, var(--color-alert) 42%, var(--color-bg)) 100%)',
    open: { transform: 'translateY(-100%)' },
    covered: { transform: 'translateY(0%)' }
  }
})
