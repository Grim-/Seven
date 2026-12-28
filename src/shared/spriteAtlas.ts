/**
 * Non-destructive Sprite Atlas & Tileset metadata stored on image `AssetMeta.atlas`.
 * Keeps all sprites on a single shared texture (zero split PNG files) and supports
 * Grid, Auto-Detect (alpha islands), and Manual slicing with per-sprite pivots and edge-bleed insets.
 */

export type SpriteSliceMode = 'grid' | 'auto' | 'manual'

export interface SpritePivot {
  /** Normalized horizontal pivot (0 = left, 0.5 = center, 1 = right). */
  x: number
  /** Normalized vertical pivot (0 = top, 0.5 = center, 1 = bottom / feet). */
  y: number
}

export interface SpriteSlice {
  id: string
  name: string
  /** Source rectangle in pixels on the parent atlas texture. */
  x: number
  y: number
  w: number
  h: number
  pivot: SpritePivot
  tags?: string[]
  /** Optional Wang / terrain name when this slice is part of a tileset. */
  terrain?: string
}

export interface SpriteAtlasMeta {
  mode: SpriteSliceMode
  /** Uniform cell dimensions when `mode === 'grid'` or attached as a Map Tileset. */
  tileSize?: { w: number; h: number }
  /** Outer border margin in pixels around the grid. */
  margin: number
  /** Spacing in pixels between adjacent grid cells. */
  spacing: number
  /** Sub-pixel inset (0..2 px) applied to source UVs during scaled/filtered rendering to prevent edge bleeding. */
  bleedInset: number
  /** Optional Wang `.tsx` / auto-tile mapping asset ID for tileset atlases. */
  wangAssetId?: string
  /** Non-destructive sprite definitions referencing rectangles on the parent asset. */
  sprites: SpriteSlice[]
  /** Used as a map tileset: each tile's terrain type (a registered terrain type id), by its index in the tileset. */
  tileTerrain?: Record<number, string>
  /** The terrain type of tiles `tileTerrain` doesn't list; without it they have none. */
  terrainDefault?: string
  /** Set on a picture Seven added from one of its own bundled sheets: that sheet's name. */
  bundledSheet?: string
  /** Used as a map tileset: which of its blend terrains draws each map generator material, by material id. */
  materialTerrains?: Record<string, string>
  /** Used as a map tileset: how its tiles blend into each other. Without it the sheet is plain ground (no blending). */
  blend?: TileBlend
}

/** One terrain a tileset blends: its name, and the tile shown as its picture (`icon`). */
export interface BlendTerrain {
  name: string
  icon?: number
}

/** Which terrain is at each corner of a tile, as indexes into `TileBlend.terrains`: top-left, top-right, bottom-left, bottom-right; -1 for none. */
export type TileCorners = [number, number, number, number]

/**
 * A tileset's blend data: its terrains and each tile's four corner terrains, by tile index. A tile listed here is
 * placed wherever its corners fit; an `icon` not listed here is only a picture of its terrain.
 */
export interface TileBlend {
  terrains: BlendTerrain[]
  corners: Record<number, TileCorners>
  /** The terrain painted land gets ringed with where it meets the `against` terrains (a sand coast on water). */
  coast?: BlendCoast
}

/** A tileset's coast: its terrain and the terrains it rings painted land against, as indexes into `TileBlend.terrains`. */
export interface BlendCoast {
  terrain: number
  against: number[]
}

/** A sheet's tile grid: tile size, margin, spacing and how many tiles fit across and down. Tiles count left to right, then down. */
export interface TileGrid {
  tw: number
  th: number
  margin: number
  spacing: number
  cols: number
  rows: number
}

export function tileGrid(imgW: number, imgH: number, opts: { tileW: number; tileH: number; margin?: number; spacing?: number }): TileGrid {
  const tw = Math.max(1, Math.round(opts.tileW))
  const th = Math.max(1, Math.round(opts.tileH))
  const margin = Math.max(0, Math.round(opts.margin ?? 0))
  const spacing = Math.max(0, Math.round(opts.spacing ?? 0))
  return { tw, th, margin, spacing, cols: Math.floor((imgW - margin * 2 + spacing) / (tw + spacing)), rows: Math.floor((imgH - margin * 2 + spacing) / (th + spacing)) }
}

/** The index of the tile under a point on the sheet, or null between tiles or off the grid. */
export function tileAt(grid: TileGrid, x: number, y: number): number | null {
  const col = Math.floor((x - grid.margin) / (grid.tw + grid.spacing))
  const row = Math.floor((y - grid.margin) / (grid.th + grid.spacing))
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return null
  const inX = x - grid.margin - col * (grid.tw + grid.spacing)
  const inY = y - grid.margin - row * (grid.th + grid.spacing)
  return inX < grid.tw && inY < grid.th ? row * grid.cols + col : null
}

/** Where tile `index` sits on the sheet. */
export function tileRect(grid: TileGrid, index: number): { x: number; y: number; w: number; h: number } {
  const col = index % grid.cols
  const row = Math.floor(index / grid.cols)
  return { x: grid.margin + col * (grid.tw + grid.spacing), y: grid.margin + row * (grid.th + grid.spacing), w: grid.tw, h: grid.th }
}

/** A tile's terrain type id in a tileset picture's data, or '' when it has none. */
export function tileTerrainOf(atlas: SpriteAtlasMeta | undefined, index: number): string {
  return atlas?.tileTerrain?.[index] ?? atlas?.terrainDefault ?? ''
}

export const DEFAULT_PIVOT: SpritePivot = { x: 0.5, y: 0.5 }

export const PIVOT_PRESETS: readonly { id: string; label: string; pivot: SpritePivot }[] = [
  { id: 'tl', label: 'Top-Left', pivot: { x: 0, y: 0 } },
  { id: 'tc', label: 'Top-Center', pivot: { x: 0.5, y: 0 } },
  { id: 'tr', label: 'Top-Right', pivot: { x: 1, y: 0 } },
  { id: 'ml', label: 'Mid-Left', pivot: { x: 0, y: 0.5 } },
  { id: 'c', label: 'Center', pivot: { x: 0.5, y: 0.5 } },
  { id: 'mr', label: 'Mid-Right', pivot: { x: 1, y: 0.5 } },
  { id: 'bl', label: 'Bottom-Left', pivot: { x: 0, y: 1 } },
  { id: 'feet', label: 'Bottom-Center (Feet)', pivot: { x: 0.5, y: 1 } },
  { id: 'br', label: 'Bottom-Right', pivot: { x: 1, y: 1 } }
]

/** Parses an image reference (`<assetId>` or `<assetId>#<spriteId>`). */
export function parseSpriteRef(ref: string | null | undefined): { assetId: string; spriteId: string | null } {
  if (!ref) return { assetId: '', spriteId: null }
  const hash = ref.indexOf('#')
  if (hash < 0) return { assetId: ref, spriteId: null }
  const assetId = ref.slice(0, hash)
  const spriteId = ref.slice(hash + 1) || null
  return { assetId, spriteId }
}

/** Formats a non-destructive sprite reference (`<assetId>#<spriteId>`). */
export function formatSpriteRef(assetId: string, spriteId?: string | null): string {
  return spriteId ? `${assetId}#${spriteId}` : assetId
}

/** Finds a slice by stable id (or human-readable name fallback) on an atlas metadata object. */
export function findSpriteSlice(atlas: SpriteAtlasMeta | undefined, spriteId: string | null): SpriteSlice | null {
  if (!atlas || !spriteId) return null
  return atlas.sprites.find((s) => s.id === spriteId) ?? atlas.sprites.find((s) => s.name === spriteId) ?? null
}

/** Computes source UV rectangle with `bleedInset` safely clamped so width/height stay positive. */
export function insetSliceRect(slice: Pick<SpriteSlice, 'x' | 'y' | 'w' | 'h'>, bleedInset = 0): { sx: number; sy: number; sw: number; sh: number } {
  const maxInset = Math.max(0, Math.min(slice.w, slice.h) * 0.25)
  const inset = Math.max(0, Math.min(maxInset, Number.isFinite(bleedInset) ? bleedInset : 0))
  return {
    sx: slice.x + inset,
    sy: slice.y + inset,
    sw: Math.max(1e-3, slice.w - inset * 2),
    sh: Math.max(1e-3, slice.h - inset * 2)
  }
}

/** Uniform grid slicer with optional empty-cell skipping when RGBA pixel data is provided. */
export function sliceGrid(
  imgW: number,
  imgH: number,
  opts: {
    tileW: number
    tileH: number
    margin?: number
    spacing?: number
    skipEmpty?: boolean
    alphaThreshold?: number
    rgba?: Uint8ClampedArray | null
    defaultPivot?: SpritePivot
    namePrefix?: string
  }
): SpriteSlice[] {
  const { tw, th, margin, spacing, cols, rows } = tileGrid(imgW, imgH, opts)
  if (cols <= 0 || rows <= 0) return []

  const pivot = opts.defaultPivot ?? DEFAULT_PIVOT
  const prefix = opts.namePrefix ?? 'tile'
  const skipEmpty = opts.skipEmpty === true && Boolean(opts.rgba)
  const alphaMin = opts.alphaThreshold ?? 8
  const rgba = opts.rgba ?? null
const slugId = (name: string, used: Set<string>): string => {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'sprite'
  let id = base
  let n = 2
  while (used.has(id)) id = `${base}_${n++}`
  used.add(id)
  return id
}

  const hasOpaquePixel = (rx: number, ry: number): boolean => {
    if (!rgba) return true
    const yEnd = Math.min(imgH, ry + th)
    const xEnd = Math.min(imgW, rx + tw)
    for (let y = ry; y < yEnd; y++) {
      let off = (y * imgW + rx) * 4 + 3
      for (let x = rx; x < xEnd; x++, off += 4) {
        if (rgba[off] >= alphaMin) return true
      }
    }
    return false
  }

  const out: SpriteSlice[] = []
  const usedIds = new Set<string>()
  for (let r = 0; r < rows; r++) {
    const y = margin + r * (th + spacing)
    for (let c = 0; c < cols; c++) {
      const x = margin + c * (tw + spacing)
      if (skipEmpty && !hasOpaquePixel(x, y)) continue
      const idx = r * cols + c
      const name = `${prefix}_${idx + 1}`
      out.push({
        id: slugId(name, usedIds),
        name,
        x,
        y,
        w: tw,
        h: th,
        pivot: { x: pivot.x, y: pivot.y }
      })
    }
  }
  return out
}

/**
 * Iterative connected-component alpha-island detector for irregular sprite sheets (characters, UI kits, props).
 * Uses flat typed arrays (zero recursion, zero per-pixel objects) so 4096×4096 sheets slice in milliseconds.
 */
export function sliceAutoDetect(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  opts: {
    alphaThreshold?: number
    minSize?: number
    mergeGap?: number
    defaultPivot?: SpritePivot
    namePrefix?: string
  } = {}
): SpriteSlice[] {
  const n = imgW * imgH
  if (n <= 0 || rgba.length < n * 4) return []
  const alphaMin = Math.max(1, Math.min(255, Math.round(opts.alphaThreshold ?? 12)))
  const minSize = Math.max(1, Math.round(opts.minSize ?? 4))
  const mergeGap = Math.max(0, Math.round(opts.mergeGap ?? 1))
  const pivot = opts.defaultPivot ?? DEFAULT_PIVOT
  const prefix = opts.namePrefix ?? 'sprite'

  const visited = new Uint8Array(n)
  const queue = new Int32Array(n)
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = []

  const dx8 = [-1, 0, 1, -1, 1, -1, 0, 1]
  const dy8 = [-1, -1, -1, 0, 0, 1, 1, 1]

  for (let i = 0; i < n; i++) {
    if (visited[i] || rgba[i * 4 + 3] < alphaMin) continue
    visited[i] = 1
    let head = 0
    let tail = 0
    queue[tail++] = i
    let x0 = i % imgW
    let y0 = (i - x0) / imgW
    let x1 = x0
    let y1 = y0

    while (head < tail) {
      const cur = queue[head++]
      const cx = cur % imgW
      const cy = (cur - cx) / imgW
      if (cx < x0) x0 = cx
      if (cx > x1) x1 = cx
      if (cy < y0) y0 = cy
      if (cy > y1) y1 = cy

      for (let d = 0; d < 8; d++) {
        const nx = cx + dx8[d]
        const ny = cy + dy8[d]
        if (nx < 0 || nx >= imgW || ny < 0 || ny >= imgH) continue
        const ni = ny * imgW + nx
        if (visited[ni] || rgba[ni * 4 + 3] < alphaMin) continue
        visited[ni] = 1
        queue[tail++] = ni
      }
    }

    const bw = x1 - x0 + 1
    const bh = y1 - y0 + 1
    if (bw >= minSize || bh >= minSize) {
      boxes.push({ x0, y0, x1, y1 })
    }
  }

  // Merge nearby/overlapping boxes within `mergeGap` pixels (e.g. detached hats, sparkles, or shadows)
  if (mergeGap > 0 && boxes.length > 1) {
    let merged = true
    while (merged) {
      merged = false
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i]
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j]
          if (a.x0 - mergeGap <= b.x1 && a.x1 + mergeGap >= b.x0 && a.y0 - mergeGap <= b.y1 && a.y1 + mergeGap >= b.y0) {
            a.x0 = Math.min(a.x0, b.x0)
            a.y0 = Math.min(a.y0, b.y0)
            a.x1 = Math.max(a.x1, b.x1)
            a.y1 = Math.max(a.y1, b.y1)
            boxes.splice(j, 1)
            merged = true
            j--
          }
        }
      }
    }
  }

  // Filter out tiny specks after merging, then sort cleanly top-to-bottom, left-to-right (row-banded)
  const kept = boxes.filter((b) => b.x1 - b.x0 + 1 >= minSize && b.y1 - b.y0 + 1 >= minSize)
  kept.sort((a, b) => {
    const rowTol = Math.max(4, Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.5)
    return Math.abs(a.y0 - b.y0) > rowTol ? a.y0 - b.y0 : a.x0 - b.x0
  })

  const usedIds = new Set<string>()
  return kept.map((b, idx) => {
    const name = `${prefix}_${idx + 1}`
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'sprite'
    let id = base
    let n = 2
    while (usedIds.has(id)) id = `${base}_${n++}`
    usedIds.add(id)
    return {
      id,
      name,
      x: b.x0,
      y: b.y0,
      w: b.x1 - b.x0 + 1,
      h: b.y1 - b.y0 + 1,
      pivot: { x: pivot.x, y: pivot.y }
    }
  })
}

/** Preserves custom names, IDs, pivots, tags, and terrains from `previous` slices when re-slicing a sheet. */
export function mergePreservingMetadata(previous: readonly SpriteSlice[], fresh: readonly SpriteSlice[]): SpriteSlice[] {
  if (!previous.length) return [...fresh]
  const used = new Set<string>()
  return fresh.map((next) => {
    const ncx = next.x + next.w * 0.5
    const ncy = next.y + next.h * 0.5
    let best: SpriteSlice | null = null
    let bestScore = 0
    for (const old of previous) {
      if (used.has(old.id)) continue
      const ix0 = Math.max(next.x, old.x)
      const iy0 = Math.max(next.y, old.y)
      const ix1 = Math.min(next.x + next.w, old.x + old.w)
      const iy1 = Math.min(next.y + next.h, old.y + old.h)
      if (ix1 <= ix0 || iy1 <= iy0) continue
      const inter = (ix1 - ix0) * (iy1 - iy0)
      const union = next.w * next.h + old.w * old.h - inter
      const iou = union > 0 ? inter / union : 0
      const ocx = old.x + old.w * 0.5
      const ocy = old.y + old.h * 0.5
      const inside = ncx >= old.x && ncx <= old.x + old.w && ncy >= old.y && ncy <= old.y + old.h
      const distBonus = inside || (ocx >= next.x && ocx <= next.x + next.w && ocy >= next.y && ocy <= next.y + next.h) ? 0.15 : 0
      const score = iou + distBonus
      if (score > 0.45 && score > bestScore) {
        bestScore = score
        best = old
      }
    }
    if (!best) return next
    used.add(best.id)
    return {
      ...next,
      id: best.id,
      name: best.name,
      pivot: { ...best.pivot },
      ...(best.tags?.length ? { tags: [...best.tags] } : {}),
      ...(best.terrain ? { terrain: best.terrain } : {})
    }
  })
}

/** Sanitizes atlas metadata at IPC/storage boundaries. */
export function sanitizeSpriteAtlas(atlas: SpriteAtlasMeta): SpriteAtlasMeta {
  const clampUnit = (v: number, fallback: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback)
  const clampInt = (v: number, min: number) => (Number.isFinite(v) ? Math.max(min, Math.round(v)) : min)
  const mode: SpriteSliceMode = atlas.mode === 'grid' || atlas.mode === 'auto' || atlas.mode === 'manual' ? atlas.mode : 'grid'
  const seenIds = new Set<string>()
  const sprites: SpriteSlice[] = []
  for (const s of atlas.sprites ?? []) {
    if (!s || typeof s.id !== 'string' || !s.id.trim()) continue
    const id = s.id.trim()
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const tags = Array.isArray(s.tags) ? s.tags.map((t) => String(t).trim()).filter(Boolean) : undefined
    sprites.push({
      id,
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : id,
      x: clampInt(s.x, 0),
      y: clampInt(s.y, 0),
      w: clampInt(s.w, 1),
      h: clampInt(s.h, 1),
      pivot: {
        x: clampUnit(s.pivot?.x ?? 0.5, 0.5),
        y: clampUnit(s.pivot?.y ?? 0.5, 0.5)
      },
      ...(tags && tags.length ? { tags } : {}),
      ...(typeof s.terrain === 'string' && s.terrain.trim() ? { terrain: s.terrain.trim() } : {})
    })
  }
  return {
    mode,
    ...(atlas.tileSize ? { tileSize: { w: clampInt(atlas.tileSize.w, 1), h: clampInt(atlas.tileSize.h, 1) } } : {}),
    margin: clampInt(atlas.margin, 0),
    spacing: clampInt(atlas.spacing, 0),
    bleedInset: Number.isFinite(atlas.bleedInset) ? Math.max(0, Math.min(2, atlas.bleedInset)) : 0,
    ...(typeof atlas.wangAssetId === 'string' && atlas.wangAssetId.trim() ? { wangAssetId: atlas.wangAssetId.trim() } : {}),
    sprites,
    ...cleanTileTerrain(atlas),
    ...(typeof atlas.bundledSheet === 'string' && atlas.bundledSheet.trim() ? { bundledSheet: atlas.bundledSheet.trim() } : {}),
    ...cleanMaterialTerrains(atlas),
    ...cleanBlend(atlas)
  }
}

function cleanBlend(atlas: SpriteAtlasMeta): Pick<SpriteAtlasMeta, 'blend'> {
  const raw = atlas.blend
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.terrains)) return {}
  const tileIndex = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined)
  const terrains: BlendTerrain[] = raw.terrains.flatMap((t) => {
    const name = typeof t?.name === 'string' ? t.name.trim() : ''
    const icon = tileIndex(t?.icon)
    return name ? [{ name, ...(icon === undefined ? {} : { icon }) }] : []
  })
  if (terrains.length !== raw.terrains.length) throw new Error('A tileset blend terrain has no name')
  const corners: Record<number, TileCorners> = {}
  const source = raw.corners && typeof raw.corners === 'object' && !Array.isArray(raw.corners) ? raw.corners : {}
  for (const [key, value] of Object.entries(source)) {
    const index = Number(key)
    const fits = Array.isArray(value) && value.length === 4 && value.every((c) => Number.isInteger(c) && c >= -1 && c < terrains.length)
    if (!Number.isSafeInteger(index) || index < 0 || !fits) throw new Error(`Tile ${key} has bad blend corners`)
    corners[index] = [value[0], value[1], value[2], value[3]]
  }
  const coast = cleanCoast(raw.coast, terrains.length)
  return { blend: { terrains, corners, ...(coast ? { coast } : {}) } }
}

function cleanCoast(raw: unknown, terrainCount: number): BlendCoast | null {
  if (raw === undefined) return null
  const isTerrain = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < terrainCount
  const coast = raw as Partial<BlendCoast> | null
  if (!coast || typeof coast !== 'object' || !isTerrain(coast.terrain) || !Array.isArray(coast.against) || !coast.against.every(isTerrain)) {
    throw new Error('A tileset coast names a terrain it does not have')
  }
  return { terrain: coast.terrain, against: [...new Set(coast.against)].filter((t) => t !== coast.terrain) }
}

function cleanMaterialTerrains(atlas: SpriteAtlasMeta): Pick<SpriteAtlasMeta, 'materialTerrains'> {
  const raw = atlas.materialTerrains
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const links: Record<string, string> = {}
  for (const [material, terrain] of Object.entries(raw)) if (material.trim() && typeof terrain === 'string' && terrain.trim()) links[material.trim()] = terrain.trim()
  return { materialTerrains: links }
}

function cleanTileTerrain(atlas: SpriteAtlasMeta): Pick<SpriteAtlasMeta, 'tileTerrain' | 'terrainDefault'> {
  const tiles: Record<number, string> = {}
  const raw = atlas.tileTerrain && typeof atlas.tileTerrain === 'object' && !Array.isArray(atlas.tileTerrain) ? atlas.tileTerrain : {}
  for (const [key, id] of Object.entries(raw)) {
    const index = Number(key)
    if (Number.isSafeInteger(index) && index >= 0 && typeof id === 'string' && id.trim()) tiles[index] = id.trim()
  }
  const fallback = typeof atlas.terrainDefault === 'string' ? atlas.terrainDefault.trim() : ''
  return { ...(Object.keys(tiles).length ? { tileTerrain: tiles } : {}), ...(fallback ? { terrainDefault: fallback } : {}) }
}

/** Exports a non-destructive coordinate map JSON (compatible with TexturePacker/standard atlas tooling). */
export function exportAtlasJson(imageName: string, imageSize: { w: number; h: number }, atlas: SpriteAtlasMeta): string {
  const frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; pivot: SpritePivot; tags?: string[]; terrain?: string }> = {}
  for (const s of atlas.sprites) {
    frames[s.name] = {
      frame: { x: s.x, y: s.y, w: s.w, h: s.h },
      pivot: s.pivot,
      ...(s.tags?.length ? { tags: s.tags } : {}),
      ...(s.terrain ? { terrain: s.terrain } : {})
    }
  }
  return JSON.stringify(
    {
      meta: {
        app: 'Seven Sprite Editor',
        version: '1.0',
        image: imageName,
        size: { w: imageSize.w, h: imageSize.h },
        mode: atlas.mode,
        tileSize: atlas.tileSize,
        margin: atlas.margin,
        spacing: atlas.spacing,
        bleedInset: atlas.bleedInset
      },
      frames
    },
    null,
    2
  )
}
