import { ScrubNumber, Segmented, VectorField } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import type { SurfaceStyle } from '@shared/themeLook'
import { readProps, writeProps, type SurfacePart } from '../../../lib/skins/surfaceCss'
import { AnchorGrid, type Anchor } from './AnchorGrid'
import { assetIn, assetValue } from './cssAsset'
import { PropRow } from './InspectorSection'

const PROPS = ['background-image', 'width', 'height', 'left', 'top', 'transform', 'opacity', 'z-index'] as const

type DecorLayer = 'behind' | 'above'

const LAYERS: { value: DecorLayer; label: string }[] = [
  { value: 'behind', label: 'Behind' },
  { value: 'above', label: 'Above' }
]

interface Decor {
  image: string | undefined
  anchor: Anchor
  x: number
  y: number
  width: number
  height: number
  turn: number
  opacity: number
  layer: DecorLayer
}

function place(value: string): { at: number; by: number } {
  const calc = /(-?[\d.]+)%\s*([+-])\s*([\d.]+)px/.exec(value)
  if (calc) return { at: Number(calc[1]), by: Number(calc[3]) * (calc[2] === '-' ? -1 : 1) }
  const pct = /^(-?[\d.]+)%$/.exec(value)
  if (pct) return { at: Number(pct[1]), by: 0 }
  return { at: 0, by: parseFloat(value) || 0 }
}

function read(style: SurfaceStyle, part: SurfacePart): Decor {
  const now = readProps(style, part, PROPS)
  const left = place(now.left)
  const top = place(now.top)
  const rawOpacity = parseFloat(now.opacity)
  const opacity = Number.isFinite(rawOpacity) ? Math.max(0, Math.min(1, rawOpacity)) : 1
  const rawZ = parseInt(now['z-index'], 10)
  const layer: DecorLayer = Number.isFinite(rawZ) && rawZ > 0 ? 'above' : 'behind'
  return {
    image: assetIn(now['background-image']),
    anchor: { x: left.at, y: top.at },
    x: left.by,
    y: top.by,
    width: parseFloat(now.width) || 48,
    height: parseFloat(now.height) || 48,
    turn: parseFloat(/rotate\((-?[\d.]+)deg\)/.exec(now.transform)?.[1] ?? '0') || 0,
    opacity,
    layer
  }
}

function staticSurface(surface: string): boolean {
  const el = document.querySelector(`[data-skin-surface="${CSS.escape(surface)}"]`)
  return Boolean(el && getComputedStyle(el).position === 'static')
}

export function DecorPlacement({
  style,
  onChange,
  part,
  label,
  surface,
  disabled = false
}: {
  style: SurfaceStyle
  onChange: (next: SurfaceStyle) => void
  part: SurfacePart
  label: string
  surface: string
  disabled?: boolean
}) {
  const now = read(style, part)
  const write = (next: Partial<Decor>) => {
    const d = { ...now, ...next }
    const on = Boolean(d.image)
    const cleanOpacity = Math.round(d.opacity * 100) / 100
    let out = writeProps(style, part, {
      content: on ? '""' : null,
      position: on ? 'absolute' : null,
      'pointer-events': on ? 'none' : null,
      'background-image': d.image ? assetValue(d.image) : null,
      'background-size': on ? '100% 100%' : null,
      'background-repeat': on ? 'no-repeat' : null,
      width: on ? `${d.width}px` : null,
      height: on ? `${d.height}px` : null,
      left: on ? `calc(${d.anchor.x}% + ${d.x}px)` : null,
      top: on ? `calc(${d.anchor.y}% + ${d.y}px)` : null,
      transform: on ? `translate(-${d.anchor.x}%, -${d.anchor.y}%) rotate(${d.turn}deg)` : null,
      opacity: on ? String(cleanOpacity) : null,
      'z-index': on ? (d.layer === 'behind' ? '-1' : '10') : null
    })
    if (on && !now.image && staticSurface(surface)) out = writeProps(out, '', { position: 'relative' })
    onChange(out)
  }
  const opacityPct = Math.round(now.opacity * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <PropRow
        label={label}
        hint="A picture pinned to this surface (clasp, decal, corner ornament)."
        changed={Boolean(now.image)}
        onReset={() => write({ image: undefined })}
      >
        <PictureField
          compact
          label={label}
          disabled={disabled}
          value={now.image ?? null}
          options={{ what: 'a decoration' }}
          onChange={(id) => write({ image: id ?? undefined })}
        />
      </PropRow>
      {now.image && (
        <div className="flex items-start gap-2.5 border-l border-line/30 pl-2">
          <AnchorGrid value={now.anchor} onChange={(anchor) => write({ anchor })} />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <ScrubNumber
                label="α"
                unit="%"
                value={opacityPct}
                min={0}
                max={100}
                defaultValue={100}
                onChange={(v) => write({ opacity: v / 100 })}
                className="w-20"
              />
              <ScrubNumber
                label="∠"
                unit="°"
                value={now.turn}
                min={-360}
                max={360}
                defaultValue={0}
                onChange={(turn) => write({ turn })}
                className="w-20"
              />
              <Segmented value={now.layer} options={LAYERS} onChange={(layer) => write({ layer })} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <VectorField
                value={[now.x, now.y]}
                min={-512}
                max={512}
                unit="px"
                linkable={false}
                onChange={([x, y]) => write({ x, y })}
                className="w-36"
              />
              <VectorField
                value={[now.width, now.height]}
                labels={['W', 'H']}
                min={1}
                max={1024}
                unit="px"
                proportional
                onChange={([width, height]) => write({ width, height })}
                className="w-44"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
