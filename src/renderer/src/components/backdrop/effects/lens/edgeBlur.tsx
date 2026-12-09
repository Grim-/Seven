import { mix, registerLensRenderer } from '../effectRenderers'

/** Blurs and glows the screen edges, leaving a clear center. */
registerLensRenderer('edge_blur', ({ intensity, color, param }) => {
  const blur = `blur(${(param('blurPx') * intensity).toFixed(1)}px)`
  const mask = `radial-gradient(ellipse 72% 70% at 50% 48%, transparent ${param('spread')}%, black 100%)`
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        backdropFilter: blur,
        WebkitBackdropFilter: blur,
        maskImage: mask,
        WebkitMaskImage: mask,
        background: `radial-gradient(ellipse 80% 80% at 50% 50%, ${mix(color, param('glow') * intensity)}, transparent 72%)`
      }}
    />
  )
})
