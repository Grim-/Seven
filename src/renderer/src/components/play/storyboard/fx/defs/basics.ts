import { registerStageFx } from '../registry'

registerStageFx({
  id: 'none',
  label: 'Cut',
  description: 'Straight cut — the next node is simply there.',
  defaultMs: 0
})

registerStageFx({
  id: 'fade',
  label: 'Fade',
  description: 'The scene itself fades away and the next one fades up.',
  defaultMs: 260,
  easing: 'ease',
  away: { opacity: '0' }
})

registerStageFx({
  id: 'dissolve',
  label: 'Dissolve',
  description: 'Softens out of focus as it fades — a memory or a dream.',
  defaultMs: 520,
  easing: 'ease-in-out',
  away: { opacity: '0', filter: 'blur(14px)', transform: 'scale(1.04)' }
})

registerStageFx({
  id: 'fade_black',
  label: 'Fade to Black',
  description: 'A black card closes over the stage, film-style.',
  defaultMs: 520,
  easing: 'ease-in-out',
  cover: { background: '#000', open: { opacity: '0' }, covered: { opacity: '1' } }
})

registerStageFx({
  id: 'fade_white',
  label: 'Fade to White',
  description: 'Washes out to white — flashbacks, visions, waking up.',
  defaultMs: 520,
  easing: 'ease-in-out',
  cover: { background: '#fff', open: { opacity: '0' }, covered: { opacity: '1' } }
})

registerStageFx({
  id: 'flash',
  label: 'Flash Cut',
  description: 'A hard white snap across the cut — impacts and shocks.',
  defaultMs: 180,
  easing: 'ease-out',
  cover: { background: '#fff', open: { opacity: '0' }, covered: { opacity: '0.92' } }
})

registerStageFx({
  id: 'curtain_red',
  label: 'Theatre Curtain',
  description: 'A heavy stage curtain drops across the scene.',
  defaultMs: 700,
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  cover: {
    background: 'linear-gradient(180deg, #4a0d12 0%, #7c1620 42%, #3d0a0f 100%)',
    open: { transform: 'translateY(-100%)' },
    covered: { transform: 'translateY(0%)' }
  }
})
