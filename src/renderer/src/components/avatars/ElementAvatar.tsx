import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { avatarSizeOf, framingToCssTransform, readAvatarFraming, type Avatar, type AvatarSize } from '@shared/avatars'
import { NEUTRAL_MOOD, isMood, type Activity, type MoodName } from '@shared/moods'
import { FRAME_MS, reducedMotion } from '../animated/Animated'
import { startTicking, stopTicking, type Ticking } from '../animated/loop'
import { avatarMotion, breatheScale, pulseAlpha } from './avatarMotion'
import { avatarPoseKey } from './poseKey'
import { asNumber, asText, posedValue, themedColor } from './posedValues'
import type { AvatarSignals, SignalSource } from './signals'
import { withColorReader } from '../../lib/cssColors'
import { RecolourFilter, TintFilter, setRecolour, setTint } from './TintFilter'
import { elementTreatments } from './treatments/elementTreatments'

export interface ElementView {
  pose: string | null
  state: string
  activity: Activity
  mood: MoodName
  size: AvatarSize
}

const sameView = (a: ElementView, b: ElementView) => a.pose === b.pose && a.state === b.state && a.activity === b.activity && a.mood === b.mood && a.size === b.size

function stateOf(s: AvatarSignals): string {
  return s.reaction?.kind || (s.mood.strength > 0.5 && s.mood.name !== NEUTRAL_MOOD ? s.mood.name : '') || s.activity
}

export function ElementAvatar({ avatar, source, children }: { avatar: Avatar; source: SignalSource; children: (view: ElementView) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const look = useRef<HTMLDivElement>(null)
  const flood = useRef<SVGFEFloodElement>(null)
  const recolour = useRef<SVGFEColorMatrixElement>(null)
  const defs = useRef<SVGSVGElement>(null)
  const tintId = `avatar-tint-${useId().replace(/:/g, '')}`
  const colourId = `${tintId}-colour`
  const moodKeys = useMemo(() => Object.keys(avatar.poses).filter(isMood), [avatar.poses])
  const [view, setView] = useState<ElementView | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    let w = el.clientWidth
    let h = el.clientHeight
    let last = 0
    let visible = true
    const shown = { transform: '', frameTransform: '', filter: '', flood: '', colour: '', defs: '', opacity: '' }
    let viewNow: ElementView | null = null

    const draw = (time: number) => {
      const px = Math.min(w, h)
      const size = avatarSizeOf(px)
      const s = source.read(time, el, size)
      const pose = avatarPoseKey(avatar, moodKeys, s, null)
      const next: ElementView = { pose, state: stateOf(s), activity: s.activity, mood: s.mood.name, size }
      if (!viewNow || !sameView(viewNow, next)) {
        viewNow = next
        setView(next)
      }
      const posed = (name: string) => asNumber(posedValue(avatar.settings, avatar.poses, name, pose))
      const m = avatarMotion(s, time, w, h, {
        motion: posed('motion'),
        lean: asNumber(avatar.settings.lean),
        tint: posed('tint'),
        style: asText(posedValue(avatar.settings, avatar.poses, 'motionStyle', pose)) || 'auto',
        speed: posed('motionSpeed') || 1
      })
      const fx = elementTreatments(avatar.treatments ?? [], s, time, px, tintId)
      const tinted = m.tint > 0.01
      const colour = themedColor(asText(posedValue(avatar.settings, avatar.poses, 'color', pose)), s.colors)
      const colourAmount = posed('colorize')
      const coloured = colourAmount > 0.01
      const floodNow = tinted ? `rgb(${m.rgb.join(',')})|${m.tint.toFixed(2)}` : ''
      const colourNow = coloured ? `${colour}|${colourAmount.toFixed(2)}` : ''
      const filter = [coloured ? `url(#${colourId})` : '', m.grey > 0.005 ? `grayscale(${m.grey.toFixed(2)})` : '', tinted ? `url(#${tintId})` : '', fx.filter].filter(Boolean).join(' ')
      const scale = m.scale * breatheScale(time, posed('breathe'))
      const transform = `translate(${m.ox.toFixed(1)}px, ${m.oy.toFixed(1)}px) scale(${scale.toFixed(3)})`
      const baseFraming = readAvatarFraming(avatar.settings)
      const poseFraming = pose ? readAvatarFraming(avatar.poses[pose], baseFraming) : baseFraming
      const frameTransform = framingToCssTransform(poseFraming)
      const opacity = pulseAlpha(time, posed('pulse'), posed('flicker')).toFixed(2)

      queueMicrotask(() => {
        if (defs.current && fx.defs !== shown.defs) {
          defs.current.innerHTML = fx.defs
          shown.defs = fx.defs
        }
        if (floodNow && floodNow !== shown.flood) setTint(flood.current, `rgb(${m.rgb.join(',')})`, m.tint)
        shown.flood = floodNow
        if (colourNow && colourNow !== shown.colour) {
          const rgb = withColorReader((read) => read(colour))
          if (rgb) setRecolour(recolour.current, rgb, colourAmount)
        }
        shown.colour = colourNow
        if (look.current && filter !== shown.filter) {
          look.current.style.filter = filter
          shown.filter = filter
        }
        if (art.current && transform !== shown.transform) {
          art.current.style.transform = transform
          shown.transform = transform
        }
        if (frame.current && frameTransform !== shown.frameTransform) {
          frame.current.style.transform = frameTransform
          shown.frameTransform = frameTransform
        }
        if (art.current && opacity !== shown.opacity) {
          art.current.style.opacity = opacity
          shown.opacity = opacity
        }
      })
    }

    const ticker: Ticking = {
      tick(time) {
        if (time - last < FRAME_MS - 2) return
        last = time
        draw(time)
      },
      pause(time) {
        last = time
      }
    }
    const play = () => {
      if (!reducedMotion()) return startTicking(ticker)
      stopTicking(ticker)
      draw(performance.now())
    }
    source.changed = () => {
      if (reducedMotion()) draw(performance.now())
    }
    play()
    const sizes = new ResizeObserver(() => {
      w = el.clientWidth
      h = el.clientHeight
    })
    sizes.observe(el)
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry || entry.isIntersecting === visible) return
      visible = entry.isIntersecting
      if (visible) play()
      else stopTicking(ticker)
    })
    seen.observe(el)
    return () => {
      stopTicking(ticker)
      source.changed = null
      sizes.disconnect()
      seen.disconnect()
    }
  }, [source, avatar, moodKeys, tintId, colourId])

  return (
    <div ref={box} className="absolute inset-0 [contain:layout_style]">
      <svg aria-hidden className="absolute h-0 w-0">
        <RecolourFilter id={colourId} ref={recolour} />
        <TintFilter id={tintId} ref={flood} />
      </svg>
      <svg ref={defs} aria-hidden className="absolute h-0 w-0" />
      <div ref={art} className="h-full w-full will-change-transform">
        <div ref={frame} className="h-full w-full origin-center">
          <div ref={look} className="h-full w-full">
            {view && children(view)}
          </div>
        </div>
      </div>
    </div>
  )
}
