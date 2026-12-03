import { useEffect, useRef } from 'react'
import { useThemes } from '../../store/themes'

const SWEEP_MS = 1000 / 0.6

export function ScanLine({ amount }: { amount: number }) {
  const band = useRef<HTMLDivElement>(null)
  const colour = useThemes((s) => s.palette.secondary)
  useEffect(() => {
    const run = band.current?.animate([{ transform: 'translateY(-100%)' }, { transform: 'translateY(300%)' }], { duration: SWEEP_MS, iterations: Infinity })
    return () => run?.cancel()
  }, [])
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={band} className="h-1/3 w-full" style={{ background: `linear-gradient(transparent, ${colour}, transparent)`, opacity: amount }} />
    </div>
  )
}
