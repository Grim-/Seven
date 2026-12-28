import { useState } from 'react'
import { Segmented, Toggle, type VectorLinkMode } from '../../ui'
import { inferVectorLinkMode } from '../../ui/VectorField'
import { PictureField } from '../../pictures/PictureField'
import type { SurfaceStyle } from '@shared/themeLook'
import { readProps, sides, writeProps } from '../../../lib/skins/surfaceCss'
import { SidesField, type Sides } from './SidesField'
import { SliceView } from './SliceView'
import { assetIn, assetValue } from './cssAsset'
import { PropRow } from './InspectorSection'

const PROPS = ['border-image-source', 'border-image-slice', 'border-image-width', 'border-image-outset', 'border-image-repeat'] as const
const REPEATS = [
  { value: 'stretch', label: 'Stretch' },
  { value: 'repeat', label: 'Repeat' },
  { value: 'round', label: 'Round' },
  { value: 'space', label: 'Space' }
] as const
type RepeatMode = (typeof REPEATS)[number]['value']

export type BorderPlacement = 'outside' | 'centered' | 'inside'

export const BORDER_PLACEMENTS: { value: BorderPlacement; label: string }[] = [
  { value: 'outside', label: 'Outside' },
  { value: 'centered', label: 'Centered' },
  { value: 'inside', label: 'Inside' }
]

export function detectBorderPlacement(width: Sides, outset: Sides): BorderPlacement {
  if (outset.every((v) => v === 0)) return 'inside'
  if (outset.every((v, i) => Math.abs(v - width[i]) <= 1)) return 'outside'
  return 'centered'
}

export function outsetForPlacement(width: Sides, placement: BorderPlacement): Sides {
  if (placement === 'inside') return [0, 0, 0, 0]
  if (placement === 'outside') return [...width] as Sides
  return width.map((w) => Math.round(w / 2)) as Sides
}

const px = (s: Sides) => s.map((v) => `${v}px`).join(' ')

export function EdgeTiling({
  style,
  onChange,
  disabled = false
}: {
  style: SurfaceStyle
  onChange: (next: SurfaceStyle) => void
  disabled?: boolean
}) {
  const now = readProps(style, '', PROPS)
  const source = assetIn(now['border-image-source'])
  const fill = /\bfill\b/.test(now['border-image-slice'])
  const slice = sides(now['border-image-slice'], 30)
  const width = sides(now['border-image-width'], 12)
  const outset = sides(now['border-image-outset'], 0)
  const placement = detectBorderPlacement(width, outset)
  const [across = 'stretch', down = across] = now['border-image-repeat'].split(/\s+/).filter(Boolean) as RepeatMode[]
  const [sliceMode, setSliceMode] = useState<VectorLinkMode>(() => inferVectorLinkMode(slice, true, true))

  const write = (next: { source?: string; slice?: Sides; fill?: boolean; width?: Sides; outset?: Sides; across?: RepeatMode; down?: RepeatMode }) => {
    if (disabled) return
    const v = { source, slice, fill, width, outset, across, down, ...next }
    onChange(
      writeProps(style, '', {
        'border-image-source': v.source ? assetValue(v.source) : null,
        'border-image-slice': v.source ? `${v.slice.join(' ')}${v.fill ? ' fill' : ''}` : null,
        'border-image-width': v.source ? px(v.width) : null,
        'border-image-outset': v.source ? px(v.outset) : null,
        'border-image-repeat': v.source ? `${v.across} ${v.down}` : null
      })
    )
  }

  if (!source) {
    return (
      <PropRow label="Edge picture" hint="Drawn as this surface's 9-slice border." changed={false}>
        <PictureField
          compact
          label="Edge picture"
          disabled={disabled}
          value={null}
          options={{ what: 'an edge picture' }}
          onChange={(id) => write({ source: id ?? undefined, outset: id ? outsetForPlacement(width, 'centered') : outset })}
        />
      </PropRow>
    )
  }

  return (
    <div data-setting="Edge picture" data-changed className="flex flex-wrap items-start gap-4">
      <div className="flex w-56 shrink-0 flex-col gap-1.5">
        <SliceView
          asset={source}
          slice={slice}
          linkMode={sliceMode}
          onLinkModeChange={setSliceMode}
          disabled={disabled}
          className="max-w-none"
          onChange={(s) => write({ slice: s })}
        />
        <PictureField
          compact
          label="Edge image"
          disabled={disabled}
          value={source}
          options={{ what: 'an edge picture' }}
          onChange={(id) => write({ source: id ?? undefined })}
        />
      </div>

      <div className="flex min-w-[240px] max-w-md flex-1 flex-col gap-2">
        <PropRow label="Placement" hint="Where the border sits relative to the surface edge.">
          <Segmented value={placement} options={BORDER_PLACEMENTS} onChange={(p) => write({ outset: outsetForPlacement(width, p) })} />
        </PropRow>
        <PropRow label="Slice (px)" hint="Corner inset in source image pixels (also draggable on the preview).">
          <SidesField value={slice} description="Corner slice" mode={sliceMode} onModeChange={setSliceMode} min={0} onChange={(s) => write({ slice: s })} />
        </PropRow>
        <PropRow label="Width (px)" hint="Rendered border thickness.">
          <SidesField value={width} description="Border width" min={0} onChange={(w) => write({ width: w })} />
        </PropRow>
        <PropRow label="Outset (px)" hint="How far the border extends outside the box.">
          <SidesField value={outset} description="Border outset" min={0} onChange={(o) => write({ outset: o })} />
        </PropRow>
        <PropRow label="Horizontal">
          <Segmented value={across} options={[...REPEATS]} onChange={(r) => write({ across: r })} />
        </PropRow>
        <PropRow label="Vertical">
          <Segmented value={down} options={[...REPEATS]} onChange={(r) => write({ down: r })} />
        </PropRow>
        <PropRow label="Fill center" hint="Draw the middle region of the 9-slice image behind content.">
          <Toggle checked={fill} disabled={disabled} onChange={(f) => write({ fill: f })} />
        </PropRow>
      </div>
    </div>
  )
}
