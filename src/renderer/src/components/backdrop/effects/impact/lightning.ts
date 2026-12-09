import { mix, registerImpactRunner } from '../effectRenderers'

/** Bright strike from `originY` that flickers `flickers` times before fading. */
registerImpactRunner('lightning', ({ overlay, intensity, durationMs, color, param }) => {
  if (!overlay) return []
  overlay.style.background = `radial-gradient(ellipse 100% 90% at 50% ${param('originY')}%, var(--color-ink), ${mix(color, 72)} 100%)`
  const peak = Math.min(0.88, 0.32 + intensity * 0.5)
  const flickers = Math.max(1, Math.round(param('flickers')))
  const frames: Keyframe[] = [{ opacity: 0, offset: 0 }]
  const span = 0.6 / flickers
  for (let i = 0; i < flickers; i++) {
    frames.push({ opacity: peak * (1 - i * 0.08), offset: 0.06 + i * span })
    if (i < flickers - 1) frames.push({ opacity: peak * 0.18, offset: 0.06 + i * span + span / 2 })
  }
  frames.push({ opacity: 0, offset: 1 })
  return [overlay.animate(frames, { duration: durationMs, easing: 'ease-out', fill: 'both' })]
})
