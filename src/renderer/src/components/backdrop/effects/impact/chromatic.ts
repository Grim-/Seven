import { mix, registerImpactRunner } from '../effectRenderers'

/** Split-spectrum edge bands plus a sideways jolt. */
registerImpactRunner('chromatic', ({ target, overlay, intensity, durationMs, param }) => {
  const out: Animation[] = []
  const band = param('band')
  if (overlay) {
    overlay.style.background = `linear-gradient(90deg, ${mix('var(--color-alert)', 55)} 0%, transparent ${band}%, transparent ${100 - band}%, ${mix('var(--color-tint-cyan)', 55)} 100%)`
    const peak = Math.min(0.88, 0.35 + intensity * 0.5)
    out.push(
      overlay.animate([{ opacity: 0 }, { opacity: peak, offset: 0.18 }, { opacity: 0 }], {
        duration: durationMs,
        easing: 'ease-out',
        fill: 'both'
      })
    )
  }
  const px = param('splitPx') * intensity
  if (target && px > 0) {
    out.push(
      target.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: `translate3d(${-px}px, 0, 0)` },
          { transform: `translate3d(${px}px, 0, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: Math.round(durationMs * 0.75), easing: 'ease-out' }
      )
    )
  }
  return out
})
