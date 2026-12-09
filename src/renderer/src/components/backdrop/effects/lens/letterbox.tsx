import { registerLensRenderer } from '../effectRenderers'

registerLensRenderer('letterbox', ({ intensity, param }) => {
  const style = { height: `${param('barPct')}%`, opacity: Math.min(1, 0.4 + intensity * 0.8) }
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-bg" style={style} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-bg" style={style} />
    </>
  )
})
