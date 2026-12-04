import { useEffect, useRef } from 'react'
import { resolveWeatherDef, type WeatherParticleKind } from '@shared/game/weather'
import { useActiveTheme } from '../../../store/themes'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  phase: number
}

function readCssVar(name: string, fallbackVar: string): string {
  const style = getComputedStyle(document.documentElement)
  const val = style.getPropertyValue(name).trim()
  if (val) return val
  return style.getPropertyValue(fallbackVar).trim() || 'currentColor'
}

/**
 * Lightweight, sleeping 2D Canvas weather overlay (`rain`, `storm`, `snow`, `fog`, `ash`, `petals`, `eclipse`).
 * Runs ZERO animation frames when weather is clear/none; uses pure CSS theme tokens for colors.
 */
export function WeatherCanvasLayer({ weatherId }: { weatherId?: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const def = resolveWeatherDef(weatherId)
  const themeId = useActiveTheme().theme.id

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !def || def.particles === 'none') return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let w = 0
    let h = 0
    let lightningAlpha = 0
    let lastTs = performance.now()

    const kind: WeatherParticleKind = def.particles
    const inkColor = readCssVar('--color-ink', '--color-dim')
    const accentColor = readCssVar('--color-accent', '--color-warn')
    const alertColor = readCssVar('--color-alert', '--color-accent')
    const cyanColor = readCssVar('--color-secondary-ink', '--color-ink')

    const countByKind: Record<WeatherParticleKind, number> = {
      none: 0,
      rain: 105,
      storm: 175,
      snow: 82,
      fog: 16,
      ash: 72,
      petals: 48,
      eclipse: 60
    }

    const particles: Particle[] = []
    const spawn = (randomY: boolean): Particle => {
      const y = randomY ? Math.random() * Math.max(1, h) : kind === 'ash' || kind === 'eclipse' ? h + 10 : -15
      if (kind === 'rain' || kind === 'storm') {
        const speed = kind === 'storm' ? 920 : 620
        return {
          x: Math.random() * (w + 180) - 90,
          y,
          vx: kind === 'storm' ? -210 - Math.random() * 90 : -95 - Math.random() * 40,
          vy: speed + Math.random() * 260,
          size: kind === 'storm' ? 18 + Math.random() * 14 : 13 + Math.random() * 10,
          alpha: 0.3 + Math.random() * 0.34,
          phase: Math.random() * Math.PI * 2
        }
      }
      if (kind === 'snow') {
        return {
          x: Math.random() * Math.max(1, w),
          y,
          vx: (Math.random() - 0.5) * 28,
          vy: 28 + Math.random() * 42,
          size: 1.8 + Math.random() * 2.8,
          alpha: 0.45 + Math.random() * 0.42,
          phase: Math.random() * Math.PI * 2
        }
      }
      if (kind === 'fog') {
        return {
          x: Math.random() * Math.max(1, w),
          y: Math.random() * Math.max(1, h),
          vx: 10 + Math.random() * 18,
          vy: (Math.random() - 0.5) * 4,
          size: 150 + Math.random() * 210,
          alpha: 0.065 + Math.random() * 0.075,
          phase: Math.random() * Math.PI * 2
        }
      }
      if (kind === 'ash' || kind === 'eclipse') {
        return {
          x: Math.random() * Math.max(1, w),
          y,
          vx: (Math.random() - 0.5) * 34,
          vy: -(24 + Math.random() * 48),
          size: 1.8 + Math.random() * 2.8,
          alpha: 0.42 + Math.random() * 0.48,
          phase: Math.random() * Math.PI * 2
        }
      }
      // petals
      return {
        x: Math.random() * Math.max(1, w),
        y,
        vx: 22 + Math.random() * 30,
        vy: 26 + Math.random() * 34,
        size: 3.4 + Math.random() * 3.6,
        alpha: 0.5 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2
      }
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      w = Math.max(1, Math.floor(rect.width))
      h = Math.max(1, Math.floor(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!particles.length) {
        const total = Math.round(countByKind[kind] * Math.max(0.25, def.intensity))
        for (let i = 0; i < total; i++) particles.push(spawn(true))
      }
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000))
      lastTs = now
      ctx.clearRect(0, 0, w, h)

      if (kind === 'storm') {
        if (lightningAlpha > 0) {
          lightningAlpha = Math.max(0, lightningAlpha - dt * 2.4)
          ctx.save()
          ctx.globalAlpha = lightningAlpha * 0.22
          ctx.fillStyle = inkColor
          ctx.fillRect(0, 0, w, h)
          ctx.restore()
        } else if (Math.random() < dt * 0.08) {
          lightningAlpha = 1
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.phase += dt * 1.8
        const sway = kind === 'snow' || kind === 'petals' || kind === 'ash' ? Math.sin(p.phase) * 18 : 0
        p.x += (p.vx + sway) * dt
        p.y += p.vy * dt

        if (kind === 'rain' || kind === 'storm') {
          ctx.save()
          ctx.globalAlpha = p.alpha
          ctx.strokeStyle = cyanColor
          ctx.lineWidth = kind === 'storm' ? 1.4 : 1.05
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x + p.vx * 0.025, p.y + p.size)
          ctx.stroke()
          ctx.restore()
          if (p.y > h + 20 || p.x < -120) particles[i] = spawn(false)
        } else if (kind === 'fog') {
          ctx.save()
          ctx.globalAlpha = p.alpha
          ctx.fillStyle = inkColor
          ctx.beginPath()
          ctx.ellipse(p.x, p.y, p.size, p.size * 0.36, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
          if (p.x - p.size > w) p.x = -p.size
        } else {
          ctx.save()
          ctx.globalAlpha = p.alpha
          ctx.fillStyle = kind === 'ash' ? accentColor : kind === 'eclipse' ? alertColor : kind === 'petals' ? accentColor : inkColor
          ctx.beginPath()
          if (kind === 'petals') {
            ctx.ellipse(p.x, p.y, p.size, p.size * 0.55, p.phase, 0, Math.PI * 2)
          } else {
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          }
          ctx.fill()
          ctx.restore()
          if ((p.vy > 0 && p.y > h + 20) || (p.vy < 0 && p.y < -20) || p.x > w + 40 || p.x < -40) {
            particles[i] = spawn(false)
          }
        }
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
    }
  }, [def, themeId])

  if (!def || def.particles === 'none') return null

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[20] h-full w-full" />
}
