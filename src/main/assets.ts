import { isAssetId } from '@shared/ids'
import { nativeImage, net, protocol } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { ServerResponse } from 'node:http'
import { pathToFileURL } from 'node:url'
import { isSealed, isVaultLocked } from '@shared/sealed'
import { dataDir } from './paths'
import { mainSecure, onVaultLocked } from './vault'

export const ASSET_SCHEME = 'seven-asset'

export function assetScheme(): Electron.CustomScheme {
  return { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }
}

function sealedFile(file: string): boolean {
  const fd = fs.openSync(file, 'r')
  try {
    const head = Buffer.alloc(4)
    return fs.readSync(fd, head, 0, 4, 0) === 4 && isSealed(head)
  } finally {
    fs.closeSync(fd)
  }
}

function serveSealed(file: string, mime: string, rangeHeader: string | null): Response {
  const size = mainSecure.size(file)
  const base = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
  const m = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null
  if (!m || (m[1] === '' && m[2] === '')) {
    const body = mainSecure.readBytes(file)
    return new Response(new Uint8Array(body), { status: 200, headers: { ...base, 'Content-Length': String(body.length) } })
  }
  let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1])
  let end = m[1] === '' ? size - 1 : m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  start = Math.max(0, start)
  end = Math.min(end, start + 4 * 1024 * 1024 - 1)
  const body = mainSecure.readRange(file, start, end)
  return new Response(new Uint8Array(body), { status: 206, headers: { ...base, 'Content-Length': String(body.length), 'Content-Range': `bytes ${start}-${start + body.length - 1}/${size}` } })
}

interface StoredAsset {
  name: string
  file: string
  mime: string
}

const MAX_THUMB_CACHE = 1024
const thumbCache = new Map<string, { bytes: Uint8Array<ArrayBuffer>; mime: string }>()
const metaCache = new Map<string, StoredAsset>()

onVaultLocked(() => {
  thumbCache.clear()
  metaCache.clear()
})

function cacheThumb(key: string, entry: { bytes: Uint8Array<ArrayBuffer>; mime: string }): void {
  if (thumbCache.has(key)) thumbCache.delete(key)
  thumbCache.set(key, entry)
  while (thumbCache.size > MAX_THUMB_CACHE) {
    const oldest = thumbCache.keys().next().value
    if (oldest === undefined) break
    thumbCache.delete(oldest)
  }
}

function parseThumbWidth(raw: string | null): number | null {
  if (!raw) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 32) return null
  const clamped = Math.min(640, Math.max(64, Math.round(n / 64) * 64))
  return clamped
}

async function serveThumbnail(id: string, found: StoredAsset, width: number, sealed: boolean): Promise<Response | null> {
  if (!found.mime.startsWith('image/') || found.mime === 'image/gif' || found.mime === 'image/svg+xml') return null
  const key = `${id}@${width}`
  let entry = thumbCache.get(key)
  if (entry) {
    thumbCache.delete(key)
    thumbCache.set(key, entry)
  } else {
    // Yield to the main-process event loop before synchronous nativeImage decode/resize so UI & IPC stay responsive.
    await new Promise<void>((r) => setImmediate(r))
    const raw = sealed ? mainSecure.readBytes(found.file) : fs.readFileSync(found.file)
    const img = nativeImage.createFromBuffer(Buffer.from(raw))
    if (img.isEmpty()) return null
    const sz = img.getSize()
    if (sz.width <= width) {
      entry = { bytes: Uint8Array.from(raw), mime: found.mime }
    } else {
      const scaled = img.resize({ width, quality: 'good' })
      if (found.mime === 'image/jpeg') {
        entry = { bytes: Uint8Array.from(scaled.toJPEG(82)), mime: 'image/jpeg' }
      } else {
        entry = { bytes: Uint8Array.from(scaled.toPNG()), mime: 'image/png' }
      }
    }
    cacheThumb(key, entry)
  }
  return new Response(entry.bytes, {
    status: 200,
    headers: {
      'Content-Type': entry.mime,
      'Content-Length': String(entry.bytes.length),
      'Cache-Control': sealed ? 'no-store' : 'private, max-age=3600, immutable'
    }
  })
}

function assetRoot(): string {
  return path.join(dataDir, 'data', 'assets')
}

function storedAsset(id: string): StoredAsset | null {
  if (!isAssetId(id)) return null
  const cached = metaCache.get(id)
  if (cached && fs.existsSync(cached.file)) return cached
  const root = assetRoot()
  const meta = JSON.parse(mainSecure.readText(path.join(root, id, 'meta.json'))) as { file: string; mime: string; stored?: string }
  const file = path.join(root, id, meta.stored ?? meta.file)
  const rel = path.relative(root, file)
  if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(file)) return null
  const found: StoredAsset = { name: meta.file, file, mime: meta.mime || 'application/octet-stream' }
  if (metaCache.size > 2000) metaCache.clear()
  metaCache.set(id, found)
  return found
}

export function readImage(id: string): { bytes: Uint8Array<ArrayBuffer>; mime: string } | null {
  const found = storedAsset(id)
  if (!found || !found.mime.startsWith('image/')) return null
  const bytes = sealedFile(found.file) ? mainSecure.readBytes(found.file) : fs.readFileSync(found.file)
  return { bytes: Uint8Array.from(bytes), mime: found.mime }
}

export function handleAssets(): void {
  protocol.handle(ASSET_SCHEME, async (request) => {
    const url = new URL(request.url)
    const id = url.hostname
    const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    if (!name || name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return new Response('Not found', { status: 404 })
    }
    try {
      const found = storedAsset(id)
      if (!found || found.name !== name) return new Response('Not found', { status: 404 })
      const sealed = sealedFile(found.file)
      const thumbWidth = parseThumbWidth(url.searchParams.get('w'))
      if (thumbWidth) {
        const thumbRes = await serveThumbnail(id, found, thumbWidth, sealed)
        if (thumbRes) return thumbRes
      }
      if (!sealed) {
        return net.fetch(pathToFileURL(found.file).toString(), { headers: request.headers })
      }
      return serveSealed(found.file, found.mime, request.headers.get('range'))
    } catch (err) {
      if (isVaultLocked(err)) return new Response('Locked', { status: 423 })
      return new Response('Not found', { status: 404 })
    }
  })
}

export function serveAssetBytes(res: ServerResponse, id: string, name: string | null, rangeHeader: string | null): void {
  let found: StoredAsset | null
  let sealed: boolean
  try {
    found = storedAsset(id)
    sealed = found ? sealedFile(found.file) : false
  } catch (err) {
    res.writeHead(isVaultLocked(err) ? 423 : 404, { 'Content-Type': 'text/plain' })
    res.end(isVaultLocked(err) ? 'Locked' : 'Not found')
    return
  }
  if (!found || (name !== null && found.name !== name)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found')
    return
  }
  try {
    const size = sealed ? mainSecure.size(found.file) : fs.statSync(found.file).size
    const headers: Record<string, string> = {
      'Content-Type': found.mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(found.name)}`
    }
    const m = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null
    if (!m || (m[1] === '' && m[2] === '')) {
      res.writeHead(200, { ...headers, 'Content-Length': String(size) })
      if (sealed) res.end(mainSecure.readBytes(found.file))
      else fs.createReadStream(found.file).on('error', () => res.destroy()).pipe(res)
      return
    }
    let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1])
    let end = m[1] === '' ? size - 1 : m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
    if (start >= size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` })
      res.end()
      return
    }
    start = Math.max(0, start)
    if (!sealed) {
      res.writeHead(206, { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` })
      fs.createReadStream(found.file, { start, end }).on('error', () => res.destroy()).pipe(res)
      return
    }
    end = Math.min(end, start + 4 * 1024 * 1024 - 1)
    const body = mainSecure.readRange(found.file, start, end)
    res.writeHead(206, { ...headers, 'Content-Length': String(body.length), 'Content-Range': `bytes ${start}-${start + body.length - 1}/${size}` })
    res.end(body)
  } catch (err) {
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.writeHead(isVaultLocked(err) ? 423 : 404, { 'Content-Type': 'text/plain' })
    res.end(isVaultLocked(err) ? 'Locked' : 'Not found')
  }
}
