import { registerImpactRunner } from '../effectRenderers'

registerImpactRunner('zoom_punch', ({ target, intensity, durationMs, param }) => {
  if (!target) return []
  const scale = (1 + (param('zoomPct') / 100) * intensity).toFixed(3)
  return [
    target.animate(
      [{ transform: 'scale(1)' }, { transform: `scale(${scale})`, offset: param('attack') / 100 }, { transform: 'scale(1)' }],
      { duration: durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    )
  ]
})
