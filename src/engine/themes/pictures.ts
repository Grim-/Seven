import { mapStyleValues, type LookFont, type LookImages } from '@shared/themeLook'
import type { ThemeDraft } from '@shared/theme'
import type { AssetMeta } from '@shared/types'
import { data } from '../data/hub'
import { readPortabilityPrefs } from '../portability/prefs'
import { isFontFile, rasterHeader, type RasterHeader } from '../util/imageHeader'
import { noteFailure } from '../util/report'
import { vaultEvents } from '../util/secure'

const CSS_ASSET = /url\(\s*(['"]?)(a_[a-z0-9]+)\1\s*\)/g

interface AssetHeaderCacheEntry {
  fingerprint: string
  raster: RasterHeader | null
  font: boolean
}

export interface ThemeFileReader {
  metaFor(id: string): Pick<AssetMeta, 'id' | 'fingerprint'> | null
  readBytes(meta: Pick<AssetMeta, 'id' | 'fingerprint'>): Buffer
}

const headerCache = new Map<string, AssetHeaderCacheEntry>()

export function clearThemeFileHeaderCache(): void {
  headerCache.clear()
}

vaultEvents.on('locked', clearThemeFileHeaderCache)

function headerOf(
  id: string,
  reader: ThemeFileReader,
  cache: Map<string, AssetHeaderCacheEntry>,
  seen: Map<string, AssetHeaderCacheEntry | null>
): AssetHeaderCacheEntry | null {
  if (seen.has(id)) return seen.get(id) ?? null
  const meta = reader.metaFor(id)
  if (!meta) {
    cache.delete(id)
    seen.set(id, null)
    return null
  }
  const fp = meta.fingerprint
  if (fp) {
    const cached = cache.get(id)
    if (cached && cached.fingerprint === fp) {
      seen.set(id, cached)
      return cached
    }
  }
  const bytes = reader.readBytes(meta)
  const entry: AssetHeaderCacheEntry = {
    fingerprint: fp ?? '',
    raster: rasterHeader(bytes),
    font: isFontFile(bytes)
  }
  if (fp) cache.set(id, entry)
  seen.set(id, entry)
  return entry
}

export function checkThemeFilesWith(
  draft: ThemeDraft,
  max: number,
  reader: ThemeFileReader,
  cache: Map<string, AssetHeaderCacheEntry> = headerCache
): { draft: ThemeDraft; dropped: string[] } {
  const dropped = new Set<string>()
  const seen = new Map<string, AssetHeaderCacheEntry | null>()
  const picture = (id: string | undefined): string | undefined => {
    if (!id) return id
    const head = headerOf(id, reader, cache, seen)?.raster ?? null
    if (head && head.width <= max && head.height <= max) return id
    dropped.add(id)
    return undefined
  }
  const font = (f: LookFont | undefined): LookFont | undefined => {
    if (!f?.file) return f
    if (headerOf(f.file, reader, cache, seen)?.font) return f
    dropped.add(f.file)
    return { ...f, file: null }
  }
  const frameImage = picture(draft.images.frame?.image)
  const images: LookImages = {
    ...draft.images,
    ground: picture(draft.images.ground),
    surface: picture(draft.images.surface),
    divider: picture(draft.images.divider),
    frame: draft.images.frame && frameImage ? draft.images.frame : undefined
  }
  const fonts = Object.fromEntries(Object.entries(draft.fonts).map(([role, f]) => [role, font(f)])) as ThemeDraft['fonts']
  const surfaces = Object.fromEntries(
    Object.entries(draft.surfaces ?? {}).map(([id, style]) => [id, mapStyleValues(style, (v) => v.replace(CSS_ASSET, (whole, _q: string, asset: string) => (picture(asset) ? whole : 'none')))])
  )
  return {
    draft: { ...draft, images: Object.fromEntries(Object.entries(images).filter(([, v]) => v !== undefined)) as LookImages, fonts, surfaces },
    dropped: [...dropped]
  }
}

const defaultReader: ThemeFileReader = {
  metaFor: (id) => data.assets.metaFor(id),
  readBytes: (meta) => data.assets.readBytes(meta as AssetMeta)
}

export function checkThemeFiles(draft: ThemeDraft): ThemeDraft {
  const max = readPortabilityPrefs().maxPictureSide
  const { draft: checked, dropped } = checkThemeFilesWith(draft, max, defaultReader, headerCache)
  if (dropped.length) {
    noteFailure(
      new Error(`Not a PNG, JPEG, WebP or GIF within ${max}px (or not a font file): ${dropped.join(', ')}`),
      'themes',
      `Some files in ${draft.name} were left out`
    )
  }
  return checked
}
