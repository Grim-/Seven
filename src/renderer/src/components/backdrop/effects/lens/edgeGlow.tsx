import { mix, registerLensRenderer } from '../effectRenderers'

/** Colored rim around the screen edge in the effect's color (frost, crimson, any new edge). */
registerLensRenderer('edge_glow', ({ intensity, color, param }) => {
  const rim = param('rim')
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background: `radial-gradient(ellipse 84% 82% at 50% 50%, transparent ${param('spread')}%, ${mix(color, intensity * 40)} 100%)`,
        ...(rim > 0 ? { boxShadow: `inset 0 0 ${Math.round(rim * (0.5 + intensity))}px ${mix(color, intensity * 30)}` } : {})
      }}
    />
  )
})
