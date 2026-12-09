import { registerImpactRunner } from '../effectRenderers'

/** Screen shake that decays over `wobbles` swings; distance and twist come from the effect's params. */
registerImpactRunner('shake', ({ target, intensity, durationMs, param }) => {
  if (!target) return []
  const px = Math.max(1, param('amplitudePx') * intensity)
  const deg = param('rotateDeg') * intensity
  const swings = Math.max(1, Math.round(param('wobbles')))
  const frames: Keyframe[] = [{ transform: 'translate3d(0, 0, 0) rotate(0deg)' }]
  for (let i = 0; i < swings * 2; i++) {
    const decay = 1 - i / (swings * 2)
    const dir = i % 2 === 0 ? -1 : 1
    frames.push({
      transform: `translate3d(${(dir * px * decay).toFixed(1)}px, ${(-dir * px * 0.5 * decay).toFixed(1)}px, 0) rotate(${(dir * deg * decay).toFixed(2)}deg)`
    })
  }
  frames.push({ transform: 'translate3d(0, 0, 0) rotate(0deg)' })
  return [target.animate(frames, { duration: durationMs, easing: 'ease-out' })]
})
