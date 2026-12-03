import { useEffect, useRef } from 'react'
import type { StageImpactCue } from './BattleStageTypes'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  life: number
  maxLife: number
  color: string
  gravity: number
  drag: number
  shape: 'orb' | 'spark' | 'shard'
}

interface ShockRing {
  x: number
  y: number
  radius: number
  maxRadius: number
  lineWidth: number
  life: number
  maxLife: number
  color: string
}

interface ProjectileTrail {
  x0: number
  y0: number
  x1: number
  y1: number
  t: number
  duration: number
  color: string
  arcHeight: number
  jagged: boolean
  onImpact: () => void
  impacted: boolean
}

interface ThemeColors {
  accent: string
  alert: string
  ok: string
  cyan: string
  purple: string
  ink: string
}

function readThemeColors(): ThemeColors {
  const s = getComputedStyle(document.documentElement)
  const pick = (name: string, fallbackVar: string) =>
    s.getPropertyValue(name).trim() || s.getPropertyValue(fallbackVar).trim() || 'currentColor'
  return {
    accent: pick('--color-accent', '--color-ink'),
    alert: pick('--color-alert', '--color-accent'),
    ok: pick('--color-ok', '--color-accent'),
    cyan: pick('--color-tint-cyan', '--color-cyan'),
    purple: pick('--color-tint-purple', '--color-purple'),
    ink: pick('--color-ink', '--color-accent')
  }
}

type VfxElement = 'fire' | 'frost' | 'lightning' | 'radiant' | 'arcane' | 'heal' | 'steel' | 'death'

function detectElement(cue: StageImpactCue): VfxElement {
  if (cue.kind === 'death') return 'death'
  if (cue.kind === 'heal') return 'heal'
  const text = `${cue.abilityName} ${cue.label ?? ''}`.toLowerCase()
  if (text.includes('fire') || text.includes('flame') || text.includes('pyro') || text.includes('burn') || text.includes('scorch') || text.includes('ember')) return 'fire'
  if (text.includes('ice') || text.includes('frost') || text.includes('cold') || text.includes('chill') || text.includes('freeze')) return 'frost'
  if (text.includes('light') || text.includes('bolt') || text.includes('thunder') || text.includes('storm') || text.includes('shock')) return 'lightning'
  if (text.includes('radiant') || text.includes('holy') || text.includes('sun') || text.includes('guiding') || text.includes('smite')) return 'radiant'
  if (text.includes('arcane') || text.includes('shadow') || text.includes('hex') || text.includes('curse') || text.includes('void') || cue.kind === 'buff') return 'arcane'
  return 'steel'
}

function colorForElement(el: VfxElement, theme: ThemeColors): string {
  if (el === 'fire' || el === 'radiant') return theme.accent
  if (el === 'frost' || el === 'lightning') return theme.cyan
  if (el === 'arcane') return theme.purple
  if (el === 'heal') return theme.ok
  if (el === 'death') return theme.alert
  return theme.alert
}

/**
 * Pure 2D Canvas Particle VFX Overlay for BattleStage2D.
 * Spawns projectiles, elemental bursts, shockwaves, healing motes, and critical hit
 * sparks directly from live `StageImpactCue` coordinates using Seven's theme palette.
 * Sleeps automatically (0% CPU) whenever no particles are active.
 */
export function BattleVfxLayer({
  cues
}: {
  cues: readonly StageImpactCue[]
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const seenIdsRef = useRef<Set<string>>(new Set())
  const particlesRef = useRef<Particle[]>([])
  const ringsRef = useRef<ShockRing[]>([])
  const trailsRef = useRef<ProjectileTrail[]>([])
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number>(0)

  const wakeLoop = () => {
    if (rafRef.current !== null) return
    lastTsRef.current = performance.now()
    const tick = (now: number) => {
      const canvas = canvasRef.current
      if (!canvas) {
        rafRef.current = null
        return
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        rafRef.current = null
        return
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.max(1, Math.round(w * dpr))
        canvas.height = Math.max(1, Math.round(h * dpr))
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTsRef.current) / 1000))
      lastTsRef.current = now

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      // 1. Update & draw projectiles / arcs
      const nextTrails: ProjectileTrail[] = []
      for (const tr of trailsRef.current) {
        tr.t += dt / tr.duration
        const clamped = Math.min(1, tr.t)
        const px = tr.x0 + (tr.x1 - tr.x0) * clamped
        const py = tr.y0 + (tr.y1 - tr.y0) * clamped - Math.sin(clamped * Math.PI) * tr.arcHeight

        ctx.save()
        ctx.strokeStyle = tr.color
        ctx.fillStyle = tr.color
        ctx.shadowColor = tr.color
        ctx.shadowBlur = 14

        if (tr.jagged) {
          ctx.lineWidth = 2.6
          ctx.globalAlpha = Math.max(0, 1 - Math.max(0, clamped - 0.6) * 2.4)
          ctx.beginPath()
          const segs = 9
          for (let i = 0; i <= segs; i++) {
            const frac = (i / segs) * clamped
            const bx = tr.x0 + (tr.x1 - tr.x0) * frac
            const by = tr.y0 + (tr.y1 - tr.y0) * frac
            const jitter = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 22
            if (i === 0) ctx.moveTo(bx, by)
            else ctx.lineTo(bx, by + jitter)
          }
          ctx.stroke()
        } else {
          // Glowing comet head + tail
          const tail = Math.max(0, clamped - 0.24)
          const tx = tr.x0 + (tr.x1 - tr.x0) * tail
          const ty = tr.y0 + (tr.y1 - tr.y0) * tail - Math.sin(tail * Math.PI) * tr.arcHeight
          ctx.lineWidth = 4
          ctx.lineCap = 'round'
          ctx.globalAlpha = 0.85
          ctx.beginPath()
          ctx.moveTo(tx, ty)
          ctx.lineTo(px, py)
          ctx.stroke()

          ctx.globalAlpha = 1
          ctx.beginPath()
          ctx.arc(px, py, 5.5, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()

        if (tr.t >= 1 && !tr.impacted) {
          tr.impacted = true
          tr.onImpact()
        } else if (tr.t < 1.15) {
          nextTrails.push(tr)
        }
      }
      trailsRef.current = nextTrails

      // 2. Update & draw expanding shockwave rings
      const nextRings: ShockRing[] = []
      for (const ring of ringsRef.current) {
        ring.life += dt
        if (ring.life >= ring.maxLife) continue
        const p = ring.life / ring.maxLife
        const ease = 1 - Math.pow(1 - p, 3)
        ring.radius = ring.maxRadius * ease
        ctx.save()
        ctx.strokeStyle = ring.color
        ctx.shadowColor = ring.color
        ctx.shadowBlur = 10
        ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - p))
        ctx.globalAlpha = Math.max(0, (1 - p) * 0.85)
        ctx.beginPath()
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
        nextRings.push(ring)
      }
      ringsRef.current = nextRings

      // 3. Update & draw particles
      const nextParticles: Particle[] = []
      for (const pt of particlesRef.current) {
        pt.life += dt
        if (pt.life >= pt.maxLife) continue
        pt.vx *= pt.drag
        pt.vy = pt.vy * pt.drag + pt.gravity * dt
        pt.x += pt.vx * dt
        pt.y += pt.vy * dt
        const p = pt.life / pt.maxLife
        const alpha = pt.alpha * (1 - p)

        ctx.save()
        ctx.globalAlpha = Math.max(0, alpha)
        ctx.fillStyle = pt.color
        ctx.strokeStyle = pt.color
        ctx.shadowColor = pt.color
        ctx.shadowBlur = pt.shape === 'orb' ? 10 : 6

        if (pt.shape === 'spark') {
          ctx.lineWidth = Math.max(1.2, pt.size * 0.5)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(pt.x, pt.y)
          ctx.lineTo(pt.x - pt.vx * 0.045, pt.y - pt.vy * 0.045)
          ctx.stroke()
        } else if (pt.shape === 'shard') {
          ctx.translate(pt.x, pt.y)
          ctx.rotate(Math.atan2(pt.vy, pt.vx))
          ctx.beginPath()
          ctx.moveTo(pt.size * 1.8, 0)
          ctx.lineTo(-pt.size, pt.size * 0.65)
          ctx.lineTo(-pt.size, -pt.size * 0.65)
          ctx.closePath()
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.arc(pt.x, pt.y, pt.size * (1 - p * 0.45), 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
        nextParticles.push(pt)
      }
      particlesRef.current = nextParticles

      if (particlesRef.current.length || ringsRef.current.length || trailsRef.current.length) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !cues.length) return
    const host = canvas.parentElement
    if (!host) return

    const hostRect = host.getBoundingClientRect()
    const theme = readThemeColors()

    const centerOf = (combatantId: string): { x: number; y: number } | null => {
      const el = host.querySelector<HTMLElement>(`[data-combatant-id="${CSS.escape(combatantId)}"]`)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return {
        x: r.left - hostRect.left + r.width / 2,
        y: r.top - hostRect.top + r.height * 0.45
      }
    }

    const spawnBurst = (x: number, y: number, el: VfxElement, crit: boolean, kind: StageImpactCue['kind']) => {
      const color = colorForElement(el, theme)
      const count = crit ? 42 : kind === 'death' ? 38 : kind === 'miss' ? 10 : 24

      ringsRef.current.push({
        x,
        y,
        radius: 6,
        maxRadius: crit ? 110 : kind === 'death' ? 105 : 72,
        lineWidth: crit ? 4.5 : 3,
        life: 0,
        maxLife: crit ? 0.55 : 0.42,
        color
      })

      if (crit) {
        ringsRef.current.push({
          x,
          y,
          radius: 4,
          maxRadius: 150,
          lineWidth: 2.5,
          life: 0,
          maxLife: 0.7,
          color: theme.ink
        })
      }

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
        const speed =
          el === 'heal'
            ? 35 + Math.random() * 95
            : crit
              ? 130 + Math.random() * 240
              : 80 + Math.random() * 190
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 18,
          vx: el === 'heal' ? (Math.random() - 0.5) * 70 : Math.cos(angle) * speed,
          vy: el === 'heal' ? -(70 + Math.random() * 110) : Math.sin(angle) * speed,
          size: el === 'frost' ? 3.5 + Math.random() * 3.5 : 2.2 + Math.random() * 3.8,
          alpha: 0.95,
          life: 0,
          maxLife: el === 'heal' ? 0.85 + Math.random() * 0.4 : 0.45 + Math.random() * 0.4,
          color: i % 5 === 0 ? theme.ink : color,
          gravity: el === 'fire' || el === 'heal' ? -90 : el === 'steel' ? 240 : 40,
          drag: 0.94,
          shape: el === 'frost' ? 'shard' : el === 'lightning' || el === 'steel' ? 'spark' : 'orb'
        })
      }
      wakeLoop()
    }

    for (const cue of cues) {
      if (seenIdsRef.current.has(cue.id)) continue
      seenIdsRef.current.add(cue.id)
      if (seenIdsRef.current.size > 160) {
        const oldest = seenIdsRef.current.values().next().value
        if (oldest) seenIdsRef.current.delete(oldest)
      }

      const targetPt = centerOf(cue.targetId)
      if (!targetPt) continue
      const actorPt = cue.actorId && cue.actorId !== cue.targetId ? centerOf(cue.actorId) : null
      const el = detectElement(cue)
      const color = colorForElement(el, theme)

      if (actorPt && cue.kind !== 'buff' && cue.kind !== 'heal') {
        trailsRef.current.push({
          x0: actorPt.x,
          y0: actorPt.y,
          x1: targetPt.x,
          y1: targetPt.y,
          t: 0,
          duration: el === 'lightning' ? 0.16 : 0.24,
          color,
          arcHeight: el === 'lightning' ? 0 : 44,
          jagged: el === 'lightning',
          impacted: false,
          onImpact: () => spawnBurst(targetPt.x, targetPt.y, el, Boolean(cue.crit), cue.kind)
        })
        wakeLoop()
      } else {
        spawnBurst(targetPt.x, targetPt.y, el, Boolean(cue.crit), cue.kind)
      }
    }
  }, [cues])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-25 h-full w-full"
    />
  )
}
