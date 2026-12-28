import { compOver, cutField, grownArea, isGrid, sharedArea, type AreaInputs, type Comp, type GridArea } from '@shared/graphTypes'
import { keptToMap, passChunks, passChunksOver } from './passes'
import { labelPieces, Pieces } from 'agent_map_gen'

/** How Sprite Clarifier is set. */
export interface ClarifySettings {
  colors: number
  clarity: number
  preserveThin: number
  bgTolerance: number
  outline: number
  inkThreshold: number
  despeckle: number
}

/** A map's size. */
type Extent = { width: number; height: number }

/** A picture's colour (0..1 per channel) over an area. */
interface Picture {
  area: GridArea
  r: Float32Array
  g: Float32Array
  b: Float32Array
  a: Float32Array
}

/** The picture cleaned over an area: which cells are the character, and their sharpened, boosted colour. */
interface Clarified {
  fg: Uint8Array
  r: Float32Array
  g: Float32Array
  b: Float32Array
}

/** The palette the character is snapped into, darkest first. */
export interface Palette {
  r: Float32Array
  g: Float32Array
  b: Float32Array
  y: Float32Array
}

/** What Sprite Clarifier gathers from all of the picture. */
export interface ClarifyGathered {
  hasAlpha: boolean
  /** The background colour keyed away, and the pieces of the cells that match it (null with no keying). */
  key: { r: number; g: number; b: number; pieces: Pieces } | null
  /** The palette; null when nothing is the character. */
  palette: Palette | null
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Sprite Clarifier's settings, each read with its default and kept to its range. */
export function clarifySettings(num: (id: string, fallback: number) => number): ClarifySettings {
  return {
    colors: num('colors', 6),
    clarity: clamp(num('clarity', 0.55), 0, 2),
    preserveThin: clamp(num('preserveThin', 0.8), 0, 1),
    bgTolerance: clamp(num('bgTolerance', 0.14), 0, 1),
    outline: clamp(num('outline', 1), 0, 1),
    inkThreshold: clamp(num('inkThreshold', 0.28), 0, 1),
    despeckle: clamp(num('despeckle', 0.35), 0, 1)
  }
}
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Perceptually weighted squared RGB distance (emphasizes green & dark separation). */
const colorDistSq = (r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) => {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db
}

/** A lane's value at a cell of the map: laid over `area` it is read there, else (a picture of its own size) scaled from the map's size. */
function sampleAt(comp: Comp, column: number, row: number, area: GridArea, extent: Extent): number {
  if (!isGrid(comp)) {
    const v = compOver(comp, 1, 1)[0]
    return Number.isFinite(v) ? v : 0
  }
  if (comp.width === area.columns && comp.height === area.rows) {
    const v = comp.values[(row - area.row) * comp.width + column - area.column]
    return Number.isFinite(v) ? v : 0
  }
  if (!(comp.width > 0 && comp.height > 0)) return 0
  const sx = comp.width === extent.width ? column : Math.min(comp.width - 1, Math.floor((column / extent.width) * comp.width))
  const sy = comp.height === extent.height ? row : Math.min(comp.height - 1, Math.floor((row / extent.height) * comp.height))
  const v = comp.values[sy * comp.width + sx]
  return Number.isFinite(v) ? v : 0
}

/** The Color wired in over an area, read with `read`; null when no colour is wired. */
async function pictureOver(read: AreaInputs, area: GridArea, extent: Extent): Promise<Picture | null> {
  const src = (await read(area)).input('color')
  if (src?.kind !== 'number' || src.lanes.length === 0) return null
  const lanes = src.lanes
  const pick = [lanes[0], lanes.length >= 3 ? lanes[1] : lanes[0], lanes.length >= 3 ? lanes[2] : lanes[0], lanes.length >= 4 ? lanes[3] : 1]
  const cells = area.columns * area.rows
  const [r, g, b, a] = pick.map(() => new Float32Array(cells))
  const into = [r, g, b, a]
  for (let y = 0; y < area.rows; y++) {
    for (let x = 0; x < area.columns; x++) {
      for (let k = 0; k < 4; k++) into[k][y * area.columns + x] = clamp(sampleAt(pick[k], area.column + x, area.row + y, area, extent), 0, 1)
    }
  }
  return { area, r, g, b, a }
}

/** Whether a cell is the character by its alpha alone. */
const alphaFg = (pic: Picture, i: number, hasAlpha: boolean, s: ClarifySettings) => !hasAlpha || pic.a[i] >= 0.45 - s.preserveThin * 0.25

/** Whether a cell may be background: not the character by alpha, or the keyed colour. */
const keyable = (pic: Picture, i: number, hasAlpha: boolean, s: ClarifySettings, key: { r: number; g: number; b: number }) =>
  !alphaFg(pic, i, hasAlpha, s) || colorDistSq(pic.r[i], pic.g[i], pic.b[i], key.r, key.g, key.b) <= s.bgTolerance * s.bgTolerance * 9

/**
 * Whether the picture has any see-through cell, and the background colour to key away: the corner of the picture most
 * other corners match (when keying is on and nothing is see-through), with the pieces of the cells it may key.
 */
export async function gatherKey(read: AreaInputs, extent: Extent, s: ClarifySettings): Promise<Pick<ClarifyGathered, 'hasAlpha' | 'key'>> {
  let hasAlpha = false
  for (const area of passChunks(extent.width, extent.height)) {
    const pic = await pictureOver(read, area, extent)
    if (pic?.a.some((a) => a < 0.95)) hasAlpha = true
  }
  if (!(s.bgTolerance > 0) || hasAlpha) return { hasAlpha, key: null }
  const corners: { r: number; g: number; b: number }[] = []
  for (const [column, row] of [[0, 0], [extent.width - 1, 0], [0, extent.height - 1], [extent.width - 1, extent.height - 1]]) {
    const pic = await pictureOver(read, { column, row, columns: 1, rows: 1 }, extent)
    corners.push(pic ? { r: pic.r[0], g: pic.g[0], b: pic.b[0] } : { r: 0, g: 0, b: 0 })
  }
  const tolSq = s.bgTolerance * s.bgTolerance * 9
  let best = corners[0]
  let bestMatches = -1
  for (const c of corners) {
    const matches = corners.filter((o) => colorDistSq(c.r, c.g, c.b, o.r, o.g, o.b) <= tolSq).length
    if (matches > bestMatches) {
      bestMatches = matches
      best = c
    }
  }
  const pieces = new Pieces(extent.width, extent.height)
  for (const area of passChunks(extent.width, extent.height)) {
    const pic = await pictureOver(read, area, extent)
    const on = Float32Array.from({ length: area.columns * area.rows }, (_, i) => (pic && keyable(pic, i, hasAlpha, s, best) ? 1 : 0))
    const { labels, count } = labelPieces(on, area.columns, area.rows, (v) => v > 0)
    pieces.add(area, labels, count)
  }
  return { hasAlpha, key: { ...best, pieces } }
}

/** Which cells of an area are the character after keying: by alpha, less the background cells joined to the picture's edge. */
async function keyedOver(read: AreaInputs, pic: Picture, extent: Extent, s: ClarifySettings, g: Pick<ClarifyGathered, 'hasAlpha' | 'key'>): Promise<Uint8Array> {
  const { area } = pic
  const fg = Uint8Array.from({ length: area.columns * area.rows }, (_, i) => (alphaFg(pic, i, g.hasAlpha, s) ? 1 : 0))
  const key = g.key
  if (!key) return fg
  for (const raw of passChunksOver(area)) {
    const chunk = keptToMap(raw, extent.width, extent.height)
    const both = sharedArea(chunk, area)
    const chunkPic = both ? await pictureOver(read, chunk, extent) : null
    if (!both || !chunkPic) continue
    const on = Float32Array.from({ length: chunk.columns * chunk.rows }, (_, i) => (keyable(chunkPic, i, g.hasAlpha, s, key) ? 1 : 0))
    const { labels } = labelPieces(on, chunk.columns, chunk.rows, (v) => v > 0)
    for (let r = both.row; r < both.row + both.rows; r++) {
      for (let c = both.column; c < both.column + both.columns; c++) {
        const piece = key.pieces.pieceOf(chunk, labels[(r - chunk.row) * chunk.columns + c - chunk.column])
        if (piece >= 0 && key.pieces.touchesEdge(piece)) fg[(r - area.row) * area.columns + c - area.column] = 0
      }
    }
  }
  return fg
}

/** How many of a cell's eight neighbours inside the area are the character. */
function fgAround(fg: Uint8Array, x: number, y: number, w: number, h: number): number {
  let n = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && fg[(y + dy) * w + x + dx]) n++
    }
  }
  return n
}

/**
 * Rescues faint strokes and bridges 1-cell gaps on thin strands (in place), cells off the picture's edge only: right
 * two cells in from the area's edges inside the picture.
 */
function rescueThin(pic: Picture, fg: Uint8Array, extent: Extent, s: ClarifySettings, hasAlpha: boolean): void {
  if (!(s.preserveThin > 0)) return
  const { columns: w, rows: h, column, row } = pic.area
  const thin = Uint8Array.from({ length: w * h }, (_, i) => (fg[i] && fgAround(fg, i % w, Math.floor(i / w), w, h) <= 3 ? 1 : 0))
  const softAlpha = 0.08 + (1 - s.preserveThin) * 0.14
  const rescued = new Uint8Array(w * h)
  const inner = (x: number, y: number) => x >= 1 && y >= 1 && x < w - 1 && y < h - 1 && column + x >= 1 && row + y >= 1 && column + x < extent.width - 1 && row + y < extent.height - 1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (fg[i] || !inner(x, y)) continue
      const bridges =
        (fg[i - w] && fg[i + w] && (thin[i - w] || thin[i + w])) ||
        (fg[i - 1] && fg[i + 1] && (thin[i - 1] || thin[i + 1])) ||
        (fg[i - w - 1] && fg[i + w + 1] && (thin[i - w - 1] || thin[i + w + 1])) ||
        (fg[i - w + 1] && fg[i + w - 1] && (thin[i - w + 1] || thin[i + w - 1]))
      const touches = hasAlpha && pic.a[i] >= softAlpha && [i - w, i + w, i - 1, i + 1, i - w - 1, i - w + 1, i + w - 1, i + w + 1].some((n) => thin[n])
      if (bridges || touches) rescued[i] = 1
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (!rescued[i]) continue
    fg[i] = 1
    if (!(hasAlpha && pic.a[i] < 0.25)) continue
    // A bridged cell with almost no alpha takes the colour of the character around it.
    const x = i % w
    const y = (i - x) / w
    let sumR = 0
    let sumG = 0
    let sumB = 0
    let cnt = 0
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = (y + dy) * w + x + dx
        if ((!dx && !dy) || !fg[n] || rescued[n]) continue
        sumR += pic.r[n]
        sumG += pic.g[n]
        sumB += pic.b[n]
        cnt++
      }
    }
    if (cnt > 0) {
      pic.r[i] = sumR / cnt
      pic.g[i] = sumG / cnt
      pic.b[i] = sumB / cnt
    }
  }
}

/** The character's colour sharpened against the character around it and boosted (right one cell in from the area's edges inside the picture). */
function boosted(pic: Picture, fg: Uint8Array, s: ClarifySettings): Clarified {
  const { columns: w, rows: h } = pic.area
  const out: Clarified = { fg, r: new Float32Array(w * h), g: new Float32Array(w * h), b: new Float32Array(w * h) }
  const satBoost = 1 + s.clarity * 0.45
  const sharp = s.clarity * 0.65
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!fg[i]) continue
      let r = pic.r[i]
      let g = pic.g[i]
      let b = pic.b[i]
      if (sharp > 0) {
        let sumR = 0
        let sumG = 0
        let sumB = 0
        let count = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const n = (y + dy) * w + x + dx
            if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h || !fg[n]) continue
            sumR += pic.r[n]
            sumG += pic.g[n]
            sumB += pic.b[n]
            count++
          }
        }
        if (count > 0) {
          r += (r - sumR / count) * sharp
          g += (g - sumG / count) * sharp
          b += (b - sumB / count) * sharp
        }
      }
      const l = luma(r, g, b)
      out.r[i] = clamp(l + (r - l) * satBoost, 0, 1)
      out.g[i] = clamp(l + (g - l) * satBoost, 0, 1)
      out.b[i] = clamp(l + (b - l) * satBoost, 0, 1)
    }
  }
  return out
}

/** How far around a cell its cleaned colour reads: the thin-strand rescue's two cells, and the sharpening's one. */
const CLARIFY_REACH = 3

/** The picture cleaned over an area: keyed, its thin strands rescued, sharpened and boosted (reads `CLARIFY_REACH` around it). */
async function clarifiedOver(read: AreaInputs, area: GridArea, extent: Extent, s: ClarifySettings, g: Pick<ClarifyGathered, 'hasAlpha' | 'key'>): Promise<Clarified | null> {
  const around = grownArea(area, CLARIFY_REACH, extent.width, extent.height)
  const pic = await pictureOver(read, around, extent)
  if (!pic) return null
  const fg = await keyedOver(read, pic, extent, s, g)
  rescueThin(pic, fg, extent, s, g.hasAlpha)
  const wide = boosted(pic, fg, s)
  return { fg: cutField(wide.fg, around, area), r: cutField(wide.r, around, area), g: cutField(wide.g, around, area), b: cutField(wide.b, around, area) }
}

/** Goes over every cell of the character on the picture, a chunk at a time, in map order within each chunk: `visit` gets its colour and its cell of the map. */
async function eachFg(read: AreaInputs, extent: Extent, s: ClarifySettings, g: Pick<ClarifyGathered, 'hasAlpha' | 'key'>, visit: (r: number, gr: number, b: number, cell: number) => void): Promise<void> {
  for (const area of passChunks(extent.width, extent.height)) {
    const c = await clarifiedOver(read, area, extent, s, g)
    if (!c) continue
    for (let i = 0; i < c.fg.length; i++) {
      if (c.fg[i]) visit(c.r[i], c.g[i], c.b[i], (area.row + Math.floor(i / area.columns)) * extent.width + area.column + (i % area.columns))
    }
  }
}

/**
 * The palette over all of the picture, a chunk at a time: seeded from the darkest cell of the character, each next
 * colour the one furthest from those picked (ties to the first in map order), then refined by six rounds of k-means
 * (perceptual distance), and sorted darkest first.
 */
export async function gatherPalette(read: AreaInputs, extent: Extent, s: ClarifySettings, g: Pick<ClarifyGathered, 'hasAlpha' | 'key'>): Promise<Palette | null> {
  let count = 0
  let dark = { y: 2, cell: -1, r: 0, g: 0, b: 0 }
  await eachFg(read, extent, s, g, (r, gr, b, cell) => {
    count++
    const y = luma(r, gr, b)
    if (y < dark.y || (y === dark.y && cell < dark.cell)) dark = { y, cell, r, g: gr, b }
  })
  if (count === 0) return null
  const k = Math.min(clamp(Math.round(s.colors), 2, 16), count)
  const pal = { r: new Float32Array(k), g: new Float32Array(k), b: new Float32Array(k) }
  pal.r[0] = dark.r
  pal.g[0] = dark.g
  pal.b[0] = dark.b
  for (let c = 1; c < k; c++) {
    let far = { d: -1, cell: -1, r: 0, g: 0, b: 0 }
    await eachFg(read, extent, s, g, (r, gr, b, cell) => {
      let d = Math.fround(1e9)
      for (let p = 0; p < c; p++) d = Math.min(d, Math.fround(colorDistSq(r, gr, b, pal.r[p], pal.g[p], pal.b[p])))
      if (d > far.d || (d === far.d && cell < far.cell)) far = { d, cell, r, g: gr, b }
    })
    pal.r[c] = far.r
    pal.g[c] = far.g
    pal.b[c] = far.b
  }
  for (let iter = 0; iter < 6; iter++) {
    const sums = { r: new Float32Array(k), g: new Float32Array(k), b: new Float32Array(k), n: new Int32Array(k) }
    await eachFg(read, extent, s, g, (r, gr, b) => {
      const c = nearest(pal, k, r, gr, b)
      sums.r[c] += r
      sums.g[c] += gr
      sums.b[c] += b
      sums.n[c]++
    })
    for (let c = 0; c < k; c++) {
      if (sums.n[c] === 0) continue
      pal.r[c] = sums.r[c] / sums.n[c]
      pal.g[c] = sums.g[c] / sums.n[c]
      pal.b[c] = sums.b[c] / sums.n[c]
    }
  }
  const order = Array.from({ length: k }, (_, i) => i).sort((a, b) => luma(pal.r[a], pal.g[a], pal.b[a]) - luma(pal.r[b], pal.g[b], pal.b[b]))
  const sorted: Palette = { r: Float32Array.from(order, (i) => pal.r[i]), g: Float32Array.from(order, (i) => pal.g[i]), b: Float32Array.from(order, (i) => pal.b[i]), y: new Float32Array(k) }
  for (let i = 0; i < k; i++) sorted.y[i] = luma(sorted.r[i], sorted.g[i], sorted.b[i])
  return sorted
}

/** The palette colour nearest a colour (the first of those as near). */
function nearest(pal: Pick<Palette, 'r' | 'g' | 'b'>, k: number, r: number, g: number, b: number): number {
  let best = 0
  let bestD = 1e9
  for (let c = 0; c < k; c++) {
    const d = colorDistSq(r, g, b, pal.r[c], pal.g[c], pal.b[c])
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

/** What Sprite Clarifier gives over the part it works out. */
export interface ClarifiedPart {
  color: [Float32Array, Float32Array, Float32Array, Float32Array]
  silhouette: Float32Array
  highlights: Float32Array
  midtones: Float32Array
  shadows: Float32Array
  ink: Float32Array
  outline: Float32Array
  paletteId: Float32Array
}

/** How far around a cell of the part its colour reads past the cleaned colour: the despeckle's one cell, and the ink and outline's one. */
const GIVE_REACH = 2

/** The clarified character over `part`: snapped to the palette, despeckled, split by tone, with its ink and outline. */
export async function clarifyPart(read: AreaInputs, part: GridArea, extent: Extent, s: ClarifySettings, g: ClarifyGathered): Promise<ClarifiedPart> {
  const cells = part.columns * part.rows
  const out: ClarifiedPart = {
    color: [new Float32Array(cells), new Float32Array(cells), new Float32Array(cells), new Float32Array(cells)],
    silhouette: new Float32Array(cells),
    highlights: new Float32Array(cells),
    midtones: new Float32Array(cells),
    shadows: new Float32Array(cells),
    ink: new Float32Array(cells),
    outline: new Float32Array(cells),
    paletteId: new Float32Array(cells)
  }
  const pal = g.palette
  if (!pal) return out
  const around = grownArea(part, GIVE_REACH, extent.width, extent.height)
  const c = await clarifiedOver(read, around, extent, s, g)
  if (!c) return out
  const { columns: w, rows: h } = around
  const k = pal.r.length
  const assign = Int16Array.from({ length: w * h }, (_, i) => (c.fg[i] ? nearest(pal, k, c.r[i], c.g[i], c.b[i]) : -1))
  // Contrast-aware despeckle (cleans stray cells without erasing sharp eyes), off the picture's edge.
  if (s.despeckle > 0) {
    const cleaned = new Int16Array(assign)
    const hist = new Int32Array(k)
    const keepContrastSq = (1.05 - s.despeckle) * (1.05 - s.despeckle) * 2.5
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const gx = around.column + x
        const gy = around.row + y
        if (gx < 1 || gy < 1 || gx >= extent.width - 1 || gy >= extent.height - 1) continue
        const i = y * w + x
        const cur = assign[i]
        if (cur < 0) continue
        hist.fill(0)
        let same = 0
        let bestC = cur
        let bestCnt = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue
            const nc = assign[(y + dy) * w + x + dx]
            if (nc < 0) continue
            if (nc === cur) same++
            const cnt = ++hist[nc]
            if (cnt > bestCnt) {
              bestCnt = cnt
              bestC = nc
            }
          }
        }
        if (same === 0 && bestCnt >= 5 && colorDistSq(pal.r[cur], pal.g[cur], pal.b[cur], pal.r[bestC], pal.g[bestC], pal.b[bestC]) < keepContrastSq) cleaned[i] = bestC
      }
    }
    assign.set(cleaned)
  }
  const minY = pal.y[0]
  const ySpan = Math.max(0.001, pal.y[k - 1] - minY)
  const invK = k > 1 ? 1 / (k - 1) : 0
  const outlineStrength = clamp(s.outline, 0, 1)
  const inkThreshold = clamp(s.inkThreshold, 0, 1)
  for (let r = part.row; r < part.row + part.rows; r++) {
    for (let col = part.column; col < part.column + part.columns; col++) {
      const x = col - around.column
      const y = r - around.row
      const i = y * w + x
      const o = (r - part.row) * part.columns + col - part.column
      const side = [x > 0 ? i - 1 : -1, x + 1 < w ? i + 1 : -1, y > 0 ? i - w : -1, y + 1 < h ? i + w : -1].filter((n) => n >= 0)
      if (c.fg[i]) {
        const at = assign[i]
        const curY = pal.y[at]
        const normY = (curY - minY) / ySpan
        out.silhouette[o] = 1
        out.paletteId[o] = (at + 1) / k
        out.color[0][o] = pal.r[at]
        out.color[1][o] = pal.g[at]
        out.color[2][o] = pal.b[at]
        out.color[3][o] = 1
        if (normY >= 0.68) out.highlights[o] = 1
        else if (normY >= 0.34) out.midtones[o] = 1
        else out.shadows[o] = 1
        // Dark inner details (eyes, mouths, armour seams) by how far they fall below the character beside them.
        let maxNeighborY = curY
        for (const n of side) if (c.fg[n]) maxNeighborY = Math.max(maxNeighborY, pal.y[assign[n]])
        if (inkThreshold > 0 && ((at === 0 && curY < 0.22 && invK > 0) || maxNeighborY - curY >= 0.45 - inkThreshold * 0.35)) out.ink[o] = 1
      } else if (side.some((n) => c.fg[n])) {
        // The 1-cell border around the silhouette.
        out.outline[o] = 1
        out.ink[o] = 1
        if (outlineStrength > 0) {
          out.color[0][o] = 0.08
          out.color[1][o] = 0.08
          out.color[2][o] = 0.1
          out.color[3][o] = outlineStrength
        }
      }
    }
  }
  return out
}
