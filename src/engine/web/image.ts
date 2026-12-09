import { lookup } from 'node:dns/promises'
import { privateHost } from './page'

/** Pictures bigger than this are refused rather than cut short. */
const MAX_BYTES = 12 * 1024 * 1024
const TIMEOUT_MS = 20_000
const MAX_HOPS = 4
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Seven'

export interface FetchedImage {
  /** A file name made from the address, with the extension the bytes really are. */
  name: string
  mime: string
  base64: string
  bytes: number
  /** Where the picture actually came from, after any redirects. */
  url: string
}

/** What the bytes are, judged from the bytes themselves, never from the server's say-so. */
function sniff(bytes: Uint8Array): { mime: string; ext: string } | null {
  const at = (i: number, ...sig: number[]) => sig.every((b, j) => bytes[i + j] === b)
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', ext: 'png' }
  if (at(0, 0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', ext: 'jpg' }
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { mime: 'image/webp', ext: 'webp' }
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return { mime: 'image/gif', ext: 'gif' }
  return null
}

/** Refuses anything that is not a public https address, checking what the name really resolves to. */
async function checkAddress(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new Error(`${url.href} is not an https address, so Seven will not fetch it.`)
  if (url.username || url.password) throw new Error('That address carries a user name or password, so Seven will not fetch it.')
  if (privateHost(url.hostname)) throw new Error(`${url.hostname} is on this computer or the local network, so Seven will not fetch it.`)
  const found = await lookup(url.hostname, { all: true }).catch(() => [])
  if (!found.length) throw new Error(`${url.hostname} could not be found.`)
  if (found.some((a) => privateHost(a.address))) throw new Error(`${url.hostname} points into this computer or the local network, so Seven will not fetch it.`)
}

async function readCapped(res: Response, signal: AbortSignal): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > MAX_BYTES) throw new Error(`That picture is ${Math.round(declared / 1024 / 1024)} MB; the most Seven fetches is ${MAX_BYTES / 1024 / 1024} MB.`)
  if (!res.body) return new Uint8Array(0)
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    if (signal.aborted) throw new Error('Fetching the picture took too long.')
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_BYTES) {
      await reader.cancel()
      throw new Error(`That picture is over ${MAX_BYTES / 1024 / 1024} MB, the most Seven fetches.`)
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/**
 * Fetches one picture the user chose to fetch. Nothing about the address is taken on trust: it must be
 * public https (re-checked on every redirect, and against what the name resolves to), the answer must
 * fit the size cap, and the bytes must really be a PNG, JPEG, WebP or GIF whatever the server claims.
 */
export async function fetchImage(address: string): Promise<FetchedImage> {
  let current: URL
  try {
    current = new URL(address.trim())
  } catch {
    throw new Error(`"${address}" is not a web address.`)
  }
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let res: Response | null = null
  for (let hop = 0; ; hop++) {
    if (hop > MAX_HOPS) throw new Error('That address redirects too many times.')
    await checkAddress(current)
    res = await fetch(current, { signal, redirect: 'manual', credentials: 'omit', headers: { 'User-Agent': UA, Accept: 'image/png,image/webp,image/jpeg,image/gif' } })
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) break
    current = new URL(location, current)
  }
  if (!res.ok) throw new Error(`${current.host} answered ${res.status}, so the picture could not be fetched.`)
  const bytes = await readCapped(res, signal)
  const kind = sniff(bytes)
  if (!kind) throw new Error(`What ${current.host} sent is not a PNG, JPEG, WebP or GIF picture, so Seven did not keep it.`)
  const stem = (current.pathname.split('/').filter(Boolean).pop() ?? 'card').replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.\- ]/g, '_').slice(0, 60) || 'card'
  return { name: `${stem}.${kind.ext}`, mime: kind.mime, base64: Buffer.from(bytes).toString('base64'), bytes: bytes.length, url: current.href }
}
