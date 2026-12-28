import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import yauzl from 'yauzl'
import { sanitizeFileName } from '@shared/portability'
import { crc32 } from '../carry/png'
import { secure } from '../util/secure'

const SYMLINK = 0o120000
const TYPE_MASK = 0o170000
const UTF8_FLAG = 0x0800
const ENCRYPTED_FLAG = 0x0001
const LOCAL_SIG = 0x04034b50
const CENTRAL_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50
const ZIP64_EOCD_SIG = 0x06064b50
const ZIP64_LOCATOR_SIG = 0x07064b50
const ZIP64_EXTRA = 0x0001
/** A 32-bit field that says its value is in the ZIP64 extra field. */
const FULL32 = 0xffffffff
const FULL16 = 0xffff
const TOO_BIG = 'Bundle exceeds the maximum unpack size configured in Settings.'

export interface ArchiveFileInput {
  name: string
  data: Buffer
  compress?: boolean
}

function dosDateTime(date = new Date()): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear())
  const d = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  const t = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  return { time: t, date: d }
}

function normalizeZipPath(name: string): string {
  return name.replace(/\\/g, '/').replace(/^\/+/, '')
}

function isSafeRelSegments(rel: string): boolean {
  if (!rel || rel.startsWith('/') || rel.endsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.includes('\0')) return false
  return rel.split('/').every((part) => part.length > 0 && part !== '.' && part !== '..')
}

function assertSafeZipPath(raw: string): string {
  const err = yauzl.validateFileName(raw)
  if (err) throw new Error(`Unsafe archive path "${raw}": ${err}`)
  const normalized = normalizeZipPath(raw)
  if (!isSafeRelSegments(normalized)) {
    throw new Error(`Rejected unsafe path in bundle: ${raw}`)
  }
  return normalized
}

/** Where a zip being written goes, a piece at a time. */
export interface ZipSink {
  write(data: Buffer): void
  close(): void
}

/** A sink that writes into a file as it goes: nothing is kept in memory but the piece being written. */
export function fileSink(file: string): ZipSink {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const fd = fs.openSync(file, 'w')
  return {
    write: (data) => {
      for (let at = 0; at < data.length; ) at += fs.writeSync(fd, data, at, data.length - at)
    },
    close: () => {
      fs.closeSync(fd)
      secure.forget(file)
    }
  }
}

/** A sink that keeps what is written, for a small archive made in memory. */
function bufferSink(): ZipSink & { bytes(): Buffer } {
  const parts: Buffer[] = []
  return { write: (data) => parts.push(data), close: () => undefined, bytes: () => Buffer.concat(parts) }
}

/** A ZIP64 extra field holding the given 64-bit values, in the order the format names them. */
function zip64Extra(values: number[]): Buffer {
  if (!values.length) return Buffer.alloc(0)
  const extra = Buffer.alloc(4 + values.length * 8)
  extra.writeUInt16LE(ZIP64_EXTRA, 0)
  extra.writeUInt16LE(values.length * 8, 2)
  values.forEach((v, i) => extra.writeBigUInt64LE(BigInt(v), 4 + i * 8))
  return extra
}

interface Written {
  name: Buffer
  method: number
  crc: number
  size: number
  stored: number
  offset: number
}

/**
 * Writes a zip a file at a time into its sink: each file is written as it is added and let go, so an archive of any
 * size costs one file's worth of memory (and a line per file for its directory). ZIP64 is used where sizes, offsets or
 * the number of files need it.
 */
export class ZipWriter {
  private offset = 0
  private readonly written: Written[] = []
  private readonly stamp = dosDateTime()
  private done = false

  constructor(
    private readonly sink: ZipSink,
    /** Told each time a file has been added (to count them as they go). */
    private readonly added: () => void = () => undefined
  ) {}

  /** Adds one file. */
  add(name: string, raw: Buffer, compress = true): void {
    if (this.done) throw new Error('This archive is already finished.')
    const nameBuf = Buffer.from(assertSafeZipPath(name), 'utf8')
    const crc = crc32(raw)
    const deflated = compress && raw.length > 64 ? zlib.deflateRawSync(raw) : raw
    const compressed = deflated !== raw && deflated.length < raw.length
    const body = compressed ? deflated : raw
    const big = raw.length >= FULL32 || body.length >= FULL32
    const extra = zip64Extra(big ? [raw.length, body.length] : [])
    const local = Buffer.alloc(30 + nameBuf.length + extra.length)
    local.writeUInt32LE(LOCAL_SIG, 0)
    local.writeUInt16LE(big ? 45 : 20, 4)
    local.writeUInt16LE(UTF8_FLAG, 6)
    local.writeUInt16LE(compressed ? 8 : 0, 8)
    local.writeUInt16LE(this.stamp.time, 10)
    local.writeUInt16LE(this.stamp.date, 12)
    local.writeUInt32LE(crc >>> 0, 14)
    local.writeUInt32LE(big ? FULL32 : body.length, 18)
    local.writeUInt32LE(big ? FULL32 : raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(extra.length, 28)
    nameBuf.copy(local, 30)
    extra.copy(local, 30 + nameBuf.length)
    this.sink.write(local)
    this.sink.write(body)
    this.written.push({ name: nameBuf, method: compressed ? 8 : 0, crc, size: raw.length, stored: body.length, offset: this.offset })
    this.offset += local.length + body.length
    this.added()
  }

  /** Writes the directory and closes the sink. */
  finish(): void {
    if (this.done) return
    this.done = true
    const start = this.offset
    let size = 0
    for (const w of this.written) {
      const wide = [...(w.size >= FULL32 ? [w.size] : []), ...(w.stored >= FULL32 ? [w.stored] : []), ...(w.offset >= FULL32 ? [w.offset] : [])]
      const extra = zip64Extra(wide)
      const central = Buffer.alloc(46 + w.name.length + extra.length)
      central.writeUInt32LE(CENTRAL_SIG, 0)
      central.writeUInt16LE(wide.length ? 45 : 20, 4)
      central.writeUInt16LE(wide.length ? 45 : 20, 6)
      central.writeUInt16LE(UTF8_FLAG, 8)
      central.writeUInt16LE(w.method, 10)
      central.writeUInt16LE(this.stamp.time, 12)
      central.writeUInt16LE(this.stamp.date, 14)
      central.writeUInt32LE(w.crc >>> 0, 16)
      central.writeUInt32LE(w.stored >= FULL32 ? FULL32 : w.stored, 20)
      central.writeUInt32LE(w.size >= FULL32 ? FULL32 : w.size, 24)
      central.writeUInt16LE(w.name.length, 28)
      central.writeUInt16LE(extra.length, 30)
      central.writeUInt32LE(w.offset >= FULL32 ? FULL32 : w.offset, 42)
      w.name.copy(central, 46)
      extra.copy(central, 46 + w.name.length)
      this.sink.write(central)
      size += central.length
    }
    const count = this.written.length
    const wide = count >= FULL16 || start >= FULL32 || size >= FULL32
    if (wide) {
      const record = Buffer.alloc(56)
      record.writeUInt32LE(ZIP64_EOCD_SIG, 0)
      record.writeBigUInt64LE(44n, 4)
      record.writeUInt16LE(45, 12)
      record.writeUInt16LE(45, 14)
      record.writeBigUInt64LE(BigInt(count), 24)
      record.writeBigUInt64LE(BigInt(count), 32)
      record.writeBigUInt64LE(BigInt(size), 40)
      record.writeBigUInt64LE(BigInt(start), 48)
      const locator = Buffer.alloc(20)
      locator.writeUInt32LE(ZIP64_LOCATOR_SIG, 0)
      locator.writeBigUInt64LE(BigInt(start + size), 8)
      locator.writeUInt32LE(1, 16)
      this.sink.write(record)
      this.sink.write(locator)
    }
    const eocd = Buffer.alloc(22)
    eocd.writeUInt32LE(EOCD_SIG, 0)
    eocd.writeUInt16LE(wide ? FULL16 : count, 8)
    eocd.writeUInt16LE(wide ? FULL16 : count, 10)
    eocd.writeUInt32LE(wide ? FULL32 : size, 12)
    eocd.writeUInt32LE(wide ? FULL32 : start, 16)
    this.sink.write(eocd)
    this.sink.close()
  }
}

/** A small archive made in memory (a conversion's backup). */
export function writeZipArchive(entries: ArchiveFileInput[]): Buffer {
  const sink = bufferSink()
  const zip = new ZipWriter(sink)
  for (const entry of entries) zip.add(entry.name, entry.data, entry.compress !== false)
  zip.finish()
  return sink.bytes()
}

/** Where a zip being read is, read a range at a time. */
interface ZipSource {
  readonly size: number
  read(at: number, length: number): Buffer
  close(): void
}

function fileSource(file: string): ZipSource {
  const fd = fs.openSync(file, 'r')
  return {
    size: fs.fstatSync(fd).size,
    read: (at, length) => {
      const out = Buffer.alloc(length)
      let got = 0
      while (got < length) {
        const n = fs.readSync(fd, out, got, length - got, at + got)
        if (!n) throw new Error('The bundle archive ends early.')
        got += n
      }
      return out
    },
    close: () => fs.closeSync(fd)
  }
}

function bufferSource(bytes: Buffer): ZipSource {
  return {
    size: bytes.length,
    read: (at, length) => {
      if (at < 0 || at + length > bytes.length) throw new Error('The bundle archive ends early.')
      return bytes.subarray(at, at + length)
    },
    close: () => undefined
  }
}

interface ZipItem {
  method: number
  crc: number
  stored: number
  size: number
  offset: number
}

/** The 64-bit values a ZIP64 extra field holds, in order. */
function zip64Values(extra: Buffer): number[] {
  for (let at = 0; at + 4 <= extra.length; ) {
    const id = extra.readUInt16LE(at)
    const length = extra.readUInt16LE(at + 2)
    if (id === ZIP64_EXTRA) {
      const values: number[] = []
      for (let v = at + 4; v + 8 <= at + 4 + length; v += 8) values.push(Number(extra.readBigUInt64LE(v)))
      return values
    }
    at += 4 + length
  }
  return []
}

/**
 * Reads a zip a file at a time, when asked for: only its directory is read on opening, and each file is read and
 * checked (its path, its size against what may be unpacked, its checksum) when it is asked for, so an archive of any
 * size costs the file being read. Symlinks and encrypted files are refused.
 */
export class ZipReader {
  private readonly items = new Map<string, ZipItem>()
  private unpacked = 0

  private constructor(
    private readonly source: ZipSource,
    /** The most the files read may come to, all together. */
    private readonly maxBytes: number
  ) {
    try {
      this.readDirectory()
    } catch (err) {
      source.close()
      throw err
    }
  }

  static open(from: string | Buffer, maxBytes: number): ZipReader {
    return new ZipReader(typeof from === 'string' ? fileSource(from) : bufferSource(from), maxBytes)
  }

  private readDirectory(): void {
    const { source } = this
    const tail = Math.min(source.size, 22 + FULL16)
    const end = source.read(source.size - tail, tail)
    let at = -1
    for (let i = end.length - 22; i >= 0; i--) if (end.readUInt32LE(i) === EOCD_SIG) { at = i; break }
    if (at < 0) throw new Error('Could not read the bundle archive.')
    let count = end.readUInt16LE(at + 10)
    let size = end.readUInt32LE(at + 12)
    let start = end.readUInt32LE(at + 16)
    if (count === FULL16 || size === FULL32 || start === FULL32) {
      const locatorAt = source.size - tail + at - 20
      const locator = source.read(locatorAt, 20)
      if (locator.readUInt32LE(0) !== ZIP64_LOCATOR_SIG) throw new Error('Could not read the bundle archive.')
      const record = source.read(Number(locator.readBigUInt64LE(8)), 56)
      if (record.readUInt32LE(0) !== ZIP64_EOCD_SIG) throw new Error('Could not read the bundle archive.')
      count = Number(record.readBigUInt64LE(32))
      size = Number(record.readBigUInt64LE(40))
      start = Number(record.readBigUInt64LE(48))
    }
    if (start + size > source.size) throw new Error('Could not read the bundle archive.')
    const directory = source.read(start, size)
    for (let p = 0, n = 0; n < count; n++) {
      if (directory.readUInt32LE(p) !== CENTRAL_SIG) throw new Error('The bundle archive is damaged.')
      const flags = directory.readUInt16LE(p + 8)
      const method = directory.readUInt16LE(p + 10)
      const crc = directory.readUInt32LE(p + 16)
      let stored = directory.readUInt32LE(p + 20)
      let unpacked = directory.readUInt32LE(p + 24)
      const nameLength = directory.readUInt16LE(p + 28)
      const extraLength = directory.readUInt16LE(p + 30)
      const commentLength = directory.readUInt16LE(p + 32)
      const attrs = directory.readUInt32LE(p + 38)
      let offset = directory.readUInt32LE(p + 42)
      const name = directory.subarray(p + 46, p + 46 + nameLength).toString('utf8')
      const wide = zip64Values(directory.subarray(p + 46 + nameLength, p + 46 + nameLength + extraLength))
      if (unpacked === FULL32) unpacked = wide.shift() ?? unpacked
      if (stored === FULL32) stored = wide.shift() ?? stored
      if (offset === FULL32) offset = wide.shift() ?? offset
      p += 46 + nameLength + extraLength + commentLength
      if (name.endsWith('/')) continue
      if (((attrs >>> 16) & TYPE_MASK) === SYMLINK) throw new Error(`Symlinks are not allowed inside a bundle (${name}).`)
      if (flags & ENCRYPTED_FLAG) throw new Error(`Encrypted files are not allowed inside a bundle (${name}).`)
      if (method !== 0 && method !== 8) throw new Error(`${name} in the bundle is packed in a way Seven can't read.`)
      this.items.set(assertSafeZipPath(name), { method, crc, stored, size: unpacked, offset })
    }
  }

  /** Every file in the archive, by path. */
  names(): string[] {
    return [...this.items.keys()]
  }

  has(name: string): boolean {
    return this.items.has(name)
  }

  /** One file's contents, read now; null when the archive has no such file. Throws past the unpack limit. */
  read(name: string): Buffer | null {
    const item = this.items.get(name)
    if (!item) return null
    if (item.size > this.maxBytes - this.unpacked) throw new Error(TOO_BIG)
    const local = this.source.read(item.offset, 30)
    if (local.readUInt32LE(0) !== LOCAL_SIG) throw new Error(`${name} in the bundle is damaged.`)
    const body = this.source.read(item.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28), item.stored)
    const data = item.method === 8 ? zlib.inflateRawSync(body, { maxOutputLength: Math.max(1, item.size) }) : body
    if (data.length !== item.size || (crc32(data) >>> 0) !== (item.crc >>> 0)) throw new Error(`${name} in the bundle is damaged.`)
    this.unpacked += data.length
    return data
  }

  /** How many more bytes may be unpacked from it. */
  left(): number {
    return this.maxBytes - this.unpacked
  }

  /** Counts bytes unpacked from what was read (a file inside a file) against what may be unpacked. */
  spend(bytes: number): void {
    if (bytes > this.left()) throw new Error(TOO_BIG)
    this.unpacked += bytes
  }

  close(): void {
    this.source.close()
  }
}

export function bundleAssetPath(id: string, name: string): string {
  const ext = path.posix.extname(name)
  const base = sanitizeFileName(path.posix.basename(name, ext), 'file')
  const safeId = sanitizeFileName(id, 'asset')
  return `assets/${safeId}/${base}${ext}`
}

/**
 * Writes a zip into `file` a file at a time (`write` adds them) and gives its size; if anything fails part way, the
 * half-written file is taken away and the failure passed on. `added` is told as each file is added.
 */
export function writeZipFile(file: string, write: (zip: ZipWriter) => void, added?: () => void): number {
  const sink = fileSink(file)
  let open = true
  const closing: ZipSink = {
    write: (data) => sink.write(data),
    close: () => {
      open = false
      sink.close()
    }
  }
  try {
    const zip = new ZipWriter(closing, added)
    write(zip)
    zip.finish()
    return fs.statSync(file).size
  } catch (err) {
    if (open) sink.close()
    fs.rmSync(file, { force: true })
    throw err
  }
}
