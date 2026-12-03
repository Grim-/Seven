import { registerTreatmentStyle } from '../styles'

const CHANNELS = ['1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']

registerTreatmentStyle('chromatic', (f) => {
  const distance = f.num('distance') * f.drive * f.mix
  if (distance <= 0) return { filter: '' }
  const wobble = Math.sin((f.time / 1000) * f.num('drift') * Math.PI * 2) * 0.6
  const angle = (f.num('angle') * Math.PI) / 180 + wobble
  const dx = Math.cos(angle) * distance
  const dy = Math.sin(angle) * distance
  const parts = CHANNELS.map((m, i) => `<feColorMatrix in="SourceGraphic" type="matrix" values="${m}" result="c${i}"/><feOffset in="c${i}" dx="${(dx * (i - 1)).toFixed(2)}" dy="${(dy * (i - 1)).toFixed(2)}" result="o${i}"/>`).join('')
  return {
    filter: `url(#${f.id})`,
    defs: `<filter id="${f.id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">${parts}<feBlend in="o0" in2="o1" mode="screen" result="m"/><feBlend in="m" in2="o2" mode="screen"/></filter>`
  }
})
