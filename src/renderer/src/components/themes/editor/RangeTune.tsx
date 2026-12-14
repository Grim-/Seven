import { useEffect, useRef, useState } from 'react'
import type { Bounds } from '@shared/themeLook'
import { ScrubNumber } from '../../ui'
import { PropRow } from './InspectorSection'

export function RangeTune({
  label,
  hint,
  unit,
  value,
  fallback,
  bounds,
  step,
  onChange
}: {
  label: string
  hint?: string
  unit?: string
  value: number | undefined
  fallback: number | undefined
  bounds: Bounds
  step: number
  onChange: (v: number | undefined) => void
}) {
  const [live, setLive] = useState<number>(() => value ?? fallback ?? bounds.min)
  const timerRef = useRef<number | null>(null)
  const latestOnChange = useRef(onChange)
  latestOnChange.current = onChange

  useEffect(() => {
    setLive(value ?? fallback ?? bounds.min)
  }, [value, fallback, bounds.min])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    []
  )

  const handleChange = (next: number) => {
    setLive(next)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      latestOnChange.current(next)
    }, 80)
  }

  const handleReset = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setLive(fallback ?? bounds.min)
    onChange(undefined)
  }

  return (
    <PropRow label={label} hint={hint} changed={value !== undefined} onReset={handleReset}>
      <ScrubNumber
        value={live}
        min={bounds.min}
        max={bounds.max}
        step={step}
        unit={unit}
        defaultValue={fallback}
        onChange={handleChange}
        className="w-28"
      />
    </PropRow>
  )
}
