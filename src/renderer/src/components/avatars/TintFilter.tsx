import { forwardRef } from 'react'

export const TintFilter = forwardRef<SVGFEFloodElement, { id: string }>(function TintFilter({ id }, ref) {
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feFlood ref={ref} floodOpacity="0" result="tint" />
      <feComposite in="tint" in2="SourceAlpha" operator="in" result="masked" />
      <feBlend in="masked" in2="SourceGraphic" mode="color" result="tinted" />
      <feComposite in="tinted" in2="SourceAlpha" operator="in" />
    </filter>
  )
})

export function setTint(el: SVGFEFloodElement | null, colour: string, amount: number): void {
  if (!el) return
  el.setAttribute('flood-color', colour)
  el.setAttribute('flood-opacity', amount.toFixed(2))
}

const LUMA = [0.2126, 0.7152, 0.0722]
const IDENTITY = '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0'

export const RecolourFilter = forwardRef<SVGFEColorMatrixElement, { id: string }>(function RecolourFilter({ id }, ref) {
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feColorMatrix ref={ref} type="matrix" values={IDENTITY} />
    </filter>
  )
})

export function setRecolour(el: SVGFEColorMatrixElement | null, rgb: readonly number[], strength: number): void {
  if (!el) return
  const rows = [0, 1, 2].map((i) => `${[0, 1, 2].map((j) => (strength * (rgb[i] / 255) * LUMA[j] + (i === j ? 1 - strength : 0)).toFixed(4)).join(' ')} 0 0`)
  el.setAttribute('values', `${rows.join('  ')}  0 0 0 1 0`)
}
