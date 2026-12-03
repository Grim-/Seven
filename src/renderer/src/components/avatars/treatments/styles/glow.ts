import { moodColor } from '../../moodColor'
import { registerTreatmentStyle } from '../styles'
import { treatmentPulse } from '../treatmentMath'

const shade = (colour: string, alpha: number) => `color-mix(in srgb, ${colour} ${Math.round(Math.min(1, Math.max(0, alpha)) * 100)}%, transparent)`

registerTreatmentStyle('glow', (f) => {
  const colour = f.flag('mood') ? moodColor(f.signals) : f.color('color')
  const spread = f.num('spread') * f.size
  const near = spread * (0.2 + 0.4 * (1 - f.num('softness')))
  const strength = f.num('strength') * f.drive * f.mix * treatmentPulse(f.time, false, f.num('pulse') * (0.7 + 0.3 * f.drive), f.num('depth'))
  const passes = [
    { blur: spread, alpha: 0.6 },
    { blur: spread * 0.55, alpha: 0.45 },
    { blur: near, alpha: 0.5 }
  ]
  return { filter: passes.map((p) => `drop-shadow(0 0 ${(p.blur * 2).toFixed(1)}px ${shade(colour, p.alpha * strength)})`).join(' ') }
})
