import { mix, registerLensRenderer } from '../effectRenderers'

/** Color grade over everything beneath: desaturate, contrast, sepia and a tint in the effect's color. */
registerLensRenderer('grade', ({ intensity, color, param }) => {
  const filter = [
    `grayscale(${(param('grayscale') * intensity).toFixed(0)}%)`,
    `contrast(${(100 + (param('contrast') - 100) * intensity).toFixed(0)}%)`,
    `sepia(${(param('sepia') * intensity).toFixed(0)}%)`
  ].join(' ')
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ backdropFilter: filter, WebkitBackdropFilter: filter, background: mix(color, param('tint') * intensity) }}
    />
  )
})
