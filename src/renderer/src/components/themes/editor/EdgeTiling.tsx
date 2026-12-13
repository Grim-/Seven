import { Segmented, Toggle } from '../../ui'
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
type Repeat = (typeof REPEATS)[number]['value']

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

export function EdgeTiling({ style, onChange }: { style: SurfaceStyle; onChange: (next: SurfaceStyle) => void }) {
  const now = readProps(style, '', PROPS)
  const source = assetIn(now['border-image-source'])
  const fill = /\bfill\b/.test(now['border-image-slice'])
  const slice = sides(now['border-image-slice'], 30)
  const width = sides(now['border-image-width'], 12)
  const outset = sides(now['border-image-outset'], 0)
  const placement = detectBorderPlacement(width, outset)
  const [across = 'stretch', down = across] = now['border-image-repeat'].split(/\s+/).filter(Boolean) as Repeat[]
  const write = (next: { source?: string; slice?: Sides; fill?: boolean; width?: Sides; outset?: Sides; across?: Repeat; down?: Repeat }) => {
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
  return (
    <div className="flex flex-col gap-1.5">
      <PropRow
        label="Edge picture"
        hint="Drawn as this surface's border: corners stay sharp, edges tile. Use Outside so borders never crush inner content."
        changed={Boolean(source)}
        onReset={() => write({ source: undefined })}
      >
        <PictureField
          value={source ?? null}
          options={{ what: 'an edge picture' }}
          onChange={(id) => write({ source: id ?? undefined, outset: id && !source ? outsetForPlacement(width, 'centered') : outset })}
        />
      </PropRow>
      {source && (
        <div className="flex flex-wrap items-start gap-3 border-l border-line/30 pl-2">
          <SliceView asset={source} slice={slice} onChange={(s) => write({ slice: s })} />
          <div className="flex min-w-56 flex-1 flex-col gap-1.5">
            <PropRow label="Placement" hint="Outside draws around the surface instead of pushing over content.">
              <Segmented value={placement} options={BORDER_PLACEMENTS} onChange={(p) => write({ outset: outsetForPlacement(width, p) })} />
              <Toggle checked={fill} onChange={(f) => write({ fill: f })} label="Fill" />
            </PropRow>
            <PropRow label="Slice (px)">
              <SidesField value={slice} min={0} onChange={(s) => write({ slice: s })} />
            </PropRow>
            <PropRow label="Width (px)">
              <SidesField value={width} min={0} onChange={(s) => write({ width: s })} />
            </PropRow>
            <PropRow label="Outset (px)">
              <SidesField value={outset} min={0} onChange={(s) => write({ outset: s })} />
            </PropRow>
            <PropRow label="Repeat">
              <Segmented value={across} options={[...REPEATS]} onChange={(r) => write({ across: r })} />
              <Segmented value={down} options={[...REPEATS]} onChange={(r) => write({ down: r })} />
            </PropRow>
          </div>
        </div>
      )}
    </div>
  )
}
