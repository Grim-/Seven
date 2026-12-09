import { mix, registerLensRenderer } from '../effectRenderers'

registerLensRenderer('vignette', ({ intensity, param }) => (
  <div
    className="pointer-events-none absolute inset-0"
    style={{
      background: `radial-gradient(ellipse ${param('roundness')}% 90% at 50% 48%, transparent ${param('spread')}%, ${mix('var(--color-bg)', 52 + intensity * 42)} 100%)`
    }}
  />
))
