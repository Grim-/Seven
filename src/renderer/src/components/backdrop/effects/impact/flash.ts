import { mix, registerImpactRunner } from '../effectRenderers'

/** Full-screen flash in the effect's color; `core` fills the center, `attack` sets when it peaks. */
registerImpactRunner('flash', ({ overlay, intensity, durationMs, color, param }) => {
  if (!overlay) return []
  overlay.style.background = `radial-gradient(ellipse 95% 95% at 50% 50%, ${mix(color, param('core'))}, ${color} 100%)`
  const peak = Math.min(0.85, 0.27 + intensity * 0.5)
  return [
    overlay.animate([{ opacity: 0 }, { opacity: peak, offset: param('attack') / 100 }, { opacity: 0 }], {
      duration: durationMs,
      easing: 'ease-out',
      fill: 'both'
    })
  ]
})
