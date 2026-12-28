import { create } from 'zustand'
import { skinSurfaceDef, type LookFrame, type SurfaceStyle } from '@shared/themeLook'
import { readProps, writeProps } from '../../../lib/skins/surfaceCss'
import { assetValue } from './cssAsset'

export type SurfaceCopyBucket = 'all' | 'frameAndSpacing' | 'frame' | 'spacing' | 'decors'

const FRAME_PROPS = [
  'border-image-source',
  'border-image-slice',
  'border-image-width',
  'border-image-outset',
  'border-image-repeat'
] as const

const SPACING_PROPS = [
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left'
] as const

export const BUCKET_LABELS: Record<SurfaceCopyBucket, string> = {
  all: 'All overrides',
  frameAndSpacing: 'Frame & spacing',
  frame: 'Edge frame',
  spacing: 'Padding & margin',
  decors: 'Decorations'
}

function propsForBucket(bucket: SurfaceCopyBucket): readonly string[] {
  if (bucket === 'frame') return FRAME_PROPS
  if (bucket === 'spacing') return SPACING_PROPS
  if (bucket === 'frameAndSpacing') return [...FRAME_PROPS, ...SPACING_PROPS]
  return []
}

const pxSides = (s: readonly [number, number, number, number]) => s.map((n) => `${n}px`).join(' ')

/**
 * Returns a surface's effective style for copying: if the surface uses the global panel frame
 * (`def.usesFrame`) and has no explicit per-surface `border-image-source`, materializes the global
 * `LookFrame` into `border-image-*` properties so it can be copied directly onto any other surface.
 */
export function effectiveSurfaceStyle(
  surfaceId: string,
  style: SurfaceStyle | undefined,
  globalFrame?: LookFrame
): SurfaceStyle {
  const own: SurfaceStyle = style ? { ...style } : {}
  if (own['border-image-source'] || !globalFrame?.image) return own
  if (!skinSurfaceDef(surfaceId)?.usesFrame) return own
  const outset = globalFrame.outset ?? ([0, 0, 0, 0] as const)
  return writeProps(own, '', {
    'border-image-source': assetValue(globalFrame.image),
    'border-image-slice': globalFrame.slice.join(' '),
    'border-image-width': pxSides(globalFrame.width),
    'border-image-outset': pxSides(outset),
    'border-image-repeat': 'stretch stretch'
  })
}

/** Merges the selected `bucket` from `source` into `target`, preserving unrelated properties on `target`. */
export function mergeSurfaceBucket(target: SurfaceStyle, source: SurfaceStyle, bucket: SurfaceCopyBucket): SurfaceStyle {
  if (bucket === 'all') {
    const copy: SurfaceStyle = {}
    for (const [k, v] of Object.entries(source)) {
      if (v) copy[k] = v
    }
    return copy
  }
  if (bucket === 'decors') {
    const next: SurfaceStyle = { ...target }
    for (const part of ['&::before', '&::after'] as const) {
      if (source[part]) next[part] = source[part]
      else delete next[part]
    }
    return next
  }
  const props = propsForBucket(bucket)
  const pulled = readProps(source, '', props)
  const patch: Record<string, string | null> = {}
  for (const p of props) patch[p] = pulled[p] || null
  return writeProps(target, '', patch)
}

/** Whether `style` actually has any properties in `bucket`. */
export function hasSurfaceBucket(style: SurfaceStyle | undefined, bucket: SurfaceCopyBucket): boolean {
  if (!style) return false
  if (bucket === 'all') return Object.keys(style).length > 0
  if (bucket === 'decors') return Boolean(style['&::before'] || style['&::after'])
  const pulled = readProps(style, '', propsForBucket(bucket))
  return Object.values(pulled).some(Boolean)
}

interface SurfaceClipboardState {
  sourceLabel: string | null
  bucket: SurfaceCopyBucket | null
  style: SurfaceStyle | null
  copy: (sourceLabel: string, style: SurfaceStyle, bucket: SurfaceCopyBucket) => void
  clear: () => void
}

export const useSurfaceClipboard = create<SurfaceClipboardState>((set) => ({
  sourceLabel: null,
  bucket: null,
  style: null,
  copy: (sourceLabel, style, bucket) => set({ sourceLabel, bucket, style: { ...style } }),
  clear: () => set({ sourceLabel: null, bucket: null, style: null })
}))
