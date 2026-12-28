import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Pipette, RotateCcw } from 'lucide-react'
import { Input } from './inputs'
import { Popover } from './Popover'
import { ScrubNumber } from './ScrubNumber'
import { cn } from '../../lib/cn'

const HEX = /^#[0-9a-fA-F]{6}$/
const HEX_ALPHA = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/

const QUICK_SWATCHES = [
  '#0b0d12', '#161b26', '#252c3b', '#e6edf7', '#94a3b8',
  '#f59e0b', '#fbbf24', '#ef4444', '#ec4899', '#a855f7',
  '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f97316'
] as const

interface Hsva {
  h: number // 0..360
  s: number // 0..1
  v: number // 0..1
  a: number // 0..1
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

function hexToHsva(hex: string): Hsva {
  const clean = hex.trim().replace(/^#/, '')
  const r = parseInt(clean.slice(0, 2) || '00', 16) / 255
  const g = parseInt(clean.slice(2, 4) || '00', 16) / 255
  const b = parseInt(clean.slice(4, 6) || '00', 16) / 255
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
  }
  if (h < 0) h += 360
  const s = max === 0 ? 0 : d / max
  return { h, s, v: max, a: clamp(a, 0, 1) }
}

function hsvaToHex({ h, s, v, a }: Hsva, includeAlpha: boolean): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (n: number) => Math.round(clamp(n, 0, 1) * 255).toString(16).padStart(2, '0')
  const base = `#${toHex(r + m)}${toHex(g + m)}${toHex(b + m)}`
  if (!includeAlpha || a >= 0.996) return base
  return base + toHex(a)
}

const CHECKER_BG = {
  backgroundImage:
    'linear-gradient(45deg, color-mix(in srgb, var(--color-ink) 14%, transparent) 25%, transparent 25%), linear-gradient(-45deg, color-mix(in srgb, var(--color-ink) 14%, transparent) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, color-mix(in srgb, var(--color-ink) 14%, transparent) 75%), linear-gradient(-45deg, transparent 75%, color-mix(in srgb, var(--color-ink) 14%, transparent) 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0'
} as const

function RichColorPanel({
  hsva,
  alpha,
  onLive,
  onCommit
}: {
  hsva: Hsva
  alpha: boolean
  onLive: (next: Hsva) => void
  onCommit: (next: Hsva) => void
}) {
  const svRef = useRef<HTMLDivElement>(null)
  const hueRef = useRef<HTMLDivElement>(null)
  const alphaRef = useRef<HTMLDivElement>(null)
  const latestRef = useRef(hsva)
  latestRef.current = hsva

  const dragBar = (
    el: HTMLDivElement | null,
    e: ReactPointerEvent,
    compute: (nx: number, ny: number, cur: Hsva) => Hsva
  ) => {
    if (!el || e.button !== 0) return
    e.preventDefault()
    const apply = (clientX: number, clientY: number, commit: boolean) => {
      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return
      const nx = clamp((clientX - r.left) / r.width, 0, 1)
      const ny = clamp((clientY - r.top) / r.height, 0, 1)
      const next = compute(nx, ny, latestRef.current)
      latestRef.current = next
      onLive(next)
      if (commit) onCommit(next)
    }
    apply(e.clientX, e.clientY, false)
    const onMove = (ev: PointerEvent) => apply(ev.clientX, ev.clientY, false)
    const onUp = (ev: PointerEvent) => {
      apply(ev.clientX, ev.clientY, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const pureHueHex = hsvaToHex({ h: hsva.h, s: 1, v: 1, a: 1 }, false)
  const currentHex = hsvaToHex(hsva, alpha)
  const solidHex = hsvaToHex(hsva, false)
  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

  const pickScreenColor = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!EyeDropperCtor) return
    try {
      const res = await new EyeDropperCtor().open()
      if (res?.sRGBHex) {
        const parsed = hexToHsva(res.sRGBHex)
        const next = { ...parsed, a: hsva.a }
        onLive(next)
        onCommit(next)
      }
    } catch (err) {
      // User pressed Escape to cancel eyedropper (AbortError); ignore cancellation.
      if (!(err instanceof DOMException && err.name === 'AbortError')) return
    }
  }

  return (
    <div className="flex w-64 flex-col gap-2.5 p-2.5 select-none">
      {/* 2D Saturation × Brightness Plane */}
      <div
        ref={svRef}
        onPointerDown={(e) => dragBar(svRef.current, e, (nx, ny, cur) => ({ ...cur, s: nx, v: 1 - ny }))}
        className="relative h-36 w-full cursor-crosshair overflow-hidden border border-line/60"
        style={{ backgroundColor: pureHueHex }}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to right, #ffffff, transparent)' }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
        />
        <div
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink shadow"
          style={{ left: `${hsva.s * 100}%`, top: `${(1 - hsva.v) * 100}%`, backgroundColor: solidHex }}
        />
      </div>

      {/* Hue Bar */}
      <div
        ref={hueRef}
        onPointerDown={(e) => dragBar(hueRef.current, e, (nx, _ny, cur) => ({ ...cur, h: nx * 360 }))}
        className="relative h-3.5 w-full cursor-ew-resize border border-line/60"
        style={{
          background:
            'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)'
        }}
      >
        <div
          className="pointer-events-none absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 border border-bg bg-ink shadow"
          style={{ left: `${(hsva.h / 360) * 100}%` }}
        />
      </div>

      {/* Alpha Bar */}
      {alpha && (
        <div
          ref={alphaRef}
          onPointerDown={(e) => dragBar(alphaRef.current, e, (nx, _ny, cur) => ({ ...cur, a: nx }))}
          className="relative h-3.5 w-full cursor-ew-resize border border-line/60"
          style={CHECKER_BG}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: `linear-gradient(to right, transparent, ${solidHex})` }}
          />
          <div
            className="pointer-events-none absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 border border-bg bg-ink shadow"
            style={{ left: `${hsva.a * 100}%` }}
          />
        </div>
      )}

      {/* Swatch preview + Hex readout + Eyedropper */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="relative h-6 w-10 overflow-hidden border border-line/60" style={CHECKER_BG}>
            <div className="absolute inset-0" style={{ backgroundColor: currentHex }} />
          </div>
          <span className="font-data text-[11px] uppercase text-ink">{currentHex}</span>
        </div>
        {hasEyeDropper && (
          <button
            type="button"
            onClick={() => void pickScreenColor()}
            title="Pick colour from screen"
            className="inline-flex h-6 items-center gap-1 border border-line/60 tone-well-60 px-1.5 font-ui text-[10px] text-dim hover:border-accent hover:text-ink cursor-pointer"
          >
            <Pipette className="h-3 w-3 text-accent" />
            Pick
          </button>
        )}
      </div>

      {/* Curated Quick Swatches */}
      <div className="grid grid-cols-5 gap-1 pt-0.5">
        {QUICK_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => {
              const next = { ...hexToHsva(hex), a: hsva.a }
              onLive(next)
              onCommit(next)
            }}
            className={cn(
              'h-5 w-full border transition-transform hover:scale-105 cursor-pointer',
              solidHex.toLowerCase() === hex ? 'border-accent ring-1 ring-accent' : 'border-line/50'
            )}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  )
}

export function HexColor({
  value,
  onChange,
  alpha = false,
  disabled = false,
  placeholder,
  inline = false,
  compact = false,
  trigger,
  onReset,
  changed,
  title,
  triggerClassName,
  rootClassName
}: {
  value: string | null
  onChange: (v: string) => void
  alpha?: boolean
  disabled?: boolean
  placeholder?: string
  /** The picker itself shown open, with the hex below it, instead of behind a swatch (inside a popover that is already the picker). */
  inline?: boolean
  /** Render only the swatch trigger; hex input, alpha scrub, and optional reset live inside the Popover. */
  compact?: boolean
  /** Custom visual trigger (e.g. a live text specimen, surface layer, or tint badge); opens the full picker Popover. */
  trigger?: (state: { hex: string; opacity: number; changed: boolean }) => ReactNode
  /** Optional reset handler shown inside the Popover (and used when compact/trigger is active). */
  onReset?: () => void
  /** Marks the value as customised from its default. Defaults to `value !== null`. */
  changed?: boolean
  title?: string
  triggerClassName?: string
  rootClassName?: string
}) {
  const shownProp = value ?? placeholder ?? '#000000'
  const [liveHsva, setLiveHsva] = useState<Hsva>(() => hexToHsva(shownProp))
  const [text, setText] = useState(value ?? '')
  const timerRef = useRef<number | null>(null)
  const latestOnChange = useRef(onChange)
  latestOnChange.current = onChange

  useEffect(() => {
    setText(value ?? '')
    setLiveHsva(hexToHsva(value ?? placeholder ?? '#000000'))
  }, [value, placeholder])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    []
  )

  const emitDebounced = (hex: string, immediate = false) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (immediate) {
      latestOnChange.current(hex)
      return
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      latestOnChange.current(hex)
    }, 90)
  }

  const handleLive = (next: Hsva) => {
    setLiveHsva(next)
    const hex = hsvaToHex(next, alpha)
    setText(hex)
    emitDebounced(hex, false)
  }

  const handleCommit = (next: Hsva) => {
    setLiveHsva(next)
    const hex = hsvaToHex(next, alpha)
    setText(hex)
    emitDebounced(hex, true)
  }

  const valid = alpha ? HEX_ALPHA : HEX
  const shown = hsvaToHex(liveHsva, alpha)
  const opacity = Math.round(liveHsva.a * 100)
  const isChanged = changed ?? value !== null

  const setOpacity = (pct: number) => {
    const next = { ...liveHsva, a: clamp(pct / 100, 0, 1) }
    handleLive(next)
  }

  const hexAndAlphaFields = (
    <span className="flex min-w-0 items-center gap-1.5">
      <Input
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        spellCheck={false}
        maxLength={alpha ? 9 : 7}
        onChange={(e) => {
          const v = e.target.value.trim()
          setText(v)
          if (valid.test(v)) {
            const lower = v.toLowerCase()
            setLiveHsva(hexToHsva(lower))
            emitDebounced(lower, true)
          }
        }}
        onBlur={() => setText(value ?? '')}
        className="h-7 min-w-0 w-[6.25rem] px-2 font-data text-[11.5px]"
      />
      {alpha && (
        <ScrubNumber
          label="α"
          unit="%"
          value={opacity}
          min={0}
          max={100}
          step={1}
          defaultValue={100}
          onChange={setOpacity}
          className="w-20 shrink-0"
        />
      )}
    </span>
  )

  if (!inline && (compact || trigger)) {
    const triggerNode = trigger ? (
      trigger({ hex: shown, opacity, changed: isChanged })
    ) : (
      <span
        title={title ?? 'Pick a colour'}
        className={cn(
          'relative block h-6 w-6 shrink-0 overflow-hidden border transition-colors',
          isChanged ? 'border-accent' : 'border-line hover:border-accent',
          disabled ? 'opacity-50' : 'cursor-pointer'
        )}
        style={CHECKER_BG}
      >
        <span className="absolute inset-0" style={{ background: shown }} />
      </span>
    )

    if (disabled) {
      return <span className={cn('inline-flex min-w-0', rootClassName)}>{triggerNode}</span>
    }

    return (
      <Popover
        title={title ?? 'Colour'}
        align="start"
        rootClassName={rootClassName}
        triggerClassName={triggerClassName}
        trigger={triggerNode}
      >
        {(close) => (
          <div className="flex flex-col">
            {title && (
              <div className="flex items-center justify-between gap-2 border-b border-line/30 px-2.5 py-1.5">
                <span className="font-label text-[10px] font-semibold caps-12 text-dim">{title}</span>
                {isChanged && onReset && (
                  <button
                    type="button"
                    onClick={() => {
                      onReset()
                      close()
                    }}
                    className="inline-flex items-center gap-1 font-ui text-[10.5px] text-dim hover:text-accent cursor-pointer"
                    title={`Reset ${title}`}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
              </div>
            )}
            <RichColorPanel hsva={liveHsva} alpha={alpha} onLive={handleLive} onCommit={handleCommit} />
            <div className="flex items-center justify-between gap-1.5 border-t border-line/30 px-2.5 py-2">
              {hexAndAlphaFields}
              {!title && isChanged && onReset && (
                <button
                  type="button"
                  onClick={() => {
                    onReset()
                    close()
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-line/50 text-dim hover:border-accent hover:text-accent cursor-pointer"
                  title="Reset colour"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </Popover>
    )
  }

  return (
    <span className={cn('flex min-w-0 gap-1.5', inline ? 'flex-col' : 'items-center', rootClassName)}>
      {inline ? (
        <RichColorPanel hsva={liveHsva} alpha={alpha} onLive={handleLive} onCommit={handleCommit} />
      ) : disabled ? (
        <span className="relative h-7 w-7 shrink-0 overflow-hidden border border-line opacity-50" style={CHECKER_BG}>
          <span className="absolute inset-0" style={{ background: shown }} />
        </span>
      ) : (
        <Popover
          title={title ?? 'Colour'}
          trigger={
            <span
              title={title ?? 'Pick a colour'}
              className="relative block h-7 w-7 shrink-0 cursor-pointer overflow-hidden border border-line hover:border-accent"
              style={CHECKER_BG}
            >
              <span className="absolute inset-0" style={{ background: shown }} />
            </span>
          }
        >
          {() => <RichColorPanel hsva={liveHsva} alpha={alpha} onLive={handleLive} onCommit={handleCommit} />}
        </Popover>
      )}
      {hexAndAlphaFields}
    </span>
  )
}
