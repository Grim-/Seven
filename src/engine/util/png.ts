import { crc32, deflateSync, inflateSync } from 'node:zlib'

/** A picture's pixels, four bytes (red, green, blue, alpha) each, row by row. */
export interface Pixels {
  width: number
  height: number
  rgba: Uint8Array
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

/** How many samples a pixel of each PNG colour type has. */
const SAMPLES: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** Undoes each row's filter in place; `stride` bytes a row, `bpp` bytes a pixel (at least one). */
function unfilter(data: Uint8Array, height: number, stride: number, bpp: number): Uint8Array {
  const out = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const row = y * stride
    const up = row - stride
    for (let x = 0; x < stride; x++) {
      if (filter > 4) throw new Error(`PNG row ${y} has an unknown filter ${filter}.`)
      const raw = data[src + x]
      const left = x >= bpp ? out[row + x - bpp] : 0
      const above = y > 0 ? out[up + x] : 0
      const corner = y > 0 && x >= bpp ? out[up + x - bpp] : 0
      const add = filter === 1 ? left : filter === 2 ? above : filter === 3 ? (left + above) >> 1 : filter === 4 ? paeth(left, above, corner) : 0
      out[row + x] = (raw + add) & 0xff
    }
  }
  return out
}

/** One sample of a row at pixel `x`, sample `s`, scaled to 0–255. */
function sample(row: Uint8Array, at: number, x: number, s: number, samples: number, depth: number): number {
  if (depth === 8) return row[at + x * samples + s]
  if (depth === 16) return row[at + (x * samples + s) * 2]
  const bit = (x * samples + s) * depth
  const value = (row[at + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
  return Math.round((value * 255) / ((1 << depth) - 1))
}

/** A palette index (bit depths below 8 left unscaled). */
function index(row: Uint8Array, at: number, x: number, depth: number): number {
  if (depth === 8) return row[at + x]
  const bit = x * depth
  return (row[at + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
}

function pngChunk(name: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(data.length + 12)
  out.writeUInt32BE(data.length, 0)
  out.write(name, 4, 'latin1')
  out.set(data, 8)
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8)
  return out
}

/** Writes pixels as a PNG file, packed quickly rather than as small as can be. */
export function writePng({ width, height, rgba }: Pixels): Buffer {
  const stride = width * 4
  // Each row starts with its filter: 0, none.
  const rows = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) rows.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 8
  head[9] = 6
  return Buffer.concat([Buffer.from(SIGNATURE), pngChunk('IHDR', head), pngChunk('IDAT', deflateSync(rows, { level: 1 })), pngChunk('IEND', Buffer.alloc(0))])
}

/** Reads a PNG file's pixels (not interlaced). Throws, naming what it can't read, for anything else. */
export function readPng(bytes: Uint8Array): Pixels {
  for (let i = 0; i < SIGNATURE.length; i++) if (bytes[i] !== SIGNATURE[i]) throw new Error('The picture is not a PNG.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width = 0
  let height = 0
  let depth = 0
  let type = 0
  let palette: Uint8Array | null = null
  let alphas: Uint8Array | null = null
  const idat: Uint8Array[] = []
  for (let at = 8; at + 8 <= bytes.length; ) {
    const length = view.getUint32(at)
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    const data = bytes.subarray(at + 8, at + 8 + length)
    if (name === 'IHDR') {
      width = view.getUint32(at + 8)
      height = view.getUint32(at + 12)
      depth = data[8]
      type = data[9]
      if (data[12] !== 0) throw new Error('Interlaced PNG pictures are not read.')
      if (SAMPLES[type] === undefined) throw new Error(`PNG colour type ${type} is not read.`)
    } else if (name === 'PLTE') palette = data
    else if (name === 'tRNS') alphas = data
    else if (name === 'IDAT') idat.push(data)
    else if (name === 'IEND') break
    at += 12 + length
  }
  if (!width || !height) throw new Error('The PNG has no size.')
  const samples = SAMPLES[type]
  const stride = Math.ceil((width * samples * depth) / 8)
  const rows = unfilter(inflateSync(Buffer.concat(idat)), height, stride, Math.max(1, (samples * depth) >> 3))
  const rgba = new Uint8Array(width * height * 4)
  const gray = type === 0 || type === 4
  /** Which sample is the alpha (the last, after the gray or the colours); null for a picture without one. */
  const alphaAt = type === 4 ? 1 : type === 6 ? 3 : null
  for (let y = 0; y < height; y++) {
    const at = y * stride
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      if (type === 3) {
        const i = index(rows, at, x, depth)
        if (!palette || i * 3 + 2 >= palette.length) throw new Error('The PNG palette is missing a colour.')
        rgba.set([palette[i * 3], palette[i * 3 + 1], palette[i * 3 + 2], alphas && i < alphas.length ? alphas[i] : 255], o)
        continue
      }
      const first = sample(rows, at, x, 0, samples, depth)
      rgba[o] = first
      rgba[o + 1] = gray ? first : sample(rows, at, x, 1, samples, depth)
      rgba[o + 2] = gray ? first : sample(rows, at, x, 2, samples, depth)
      rgba[o + 3] = alphaAt === null ? 255 : sample(rows, at, x, alphaAt, samples, depth)
    }
  }
  return { width, height, rgba }
}
