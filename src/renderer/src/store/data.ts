import { noteFailure, reportProblem } from './problems'
import { FOLDER_TYPE, idSegment, stripRef, toId } from '@shared/ids'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { parseSpriteRef } from '@shared/spriteAtlas'
import type { AssetMeta, Page, PageMeta } from '@shared/types'
import { linkFor } from '@shared/text'
import { engine } from '../lib/ipc'
import { indexById, LruCache } from '../lib/lru'
import { remoteAssetUrl } from '../lib/transport'
import { useVault } from './vault'

export type DataSelection = { kind: string; id: string }

const MAX_UNPINNED_PAGES = 64

interface DataState {
  pages: PageMeta[]
  pageById: Map<string, PageMeta>
  assets: AssetMeta[]
  assetById: Map<string, AssetMeta>
  full: Record<string, Page | null>
  missingAssets: Record<string, true>
  refresh: () => Promise<void>
  loadPage: (id: string) => Promise<void>
  pinPage: (id: string) => () => void
  onPage: (id: string, meta: PageMeta | null) => void
  onAsset: (id: string, meta: AssetMeta | null) => void
}

function upsert<T extends { id: string }>(list: T[], id: string, item: T | null): T[] {
  if (!item) return list.filter((x) => x.id !== id)
  const index = list.findIndex((x) => x.id === id)
  if (index === -1) return [item, ...list]
  const next = [...list]
  next[index] = item
  return next
}

const pending = new Set<string>()
const pagePins = new Map<string, number>()
const pageLru = new LruCache<string, true>(MAX_UNPINNED_PAGES, (id) => (pagePins.get(id) ?? 0) > 0)

function evictUnpinnedPages(full: Record<string, Page | null>): Record<string, Page | null> {
  const evicted: string[] = []
  pageLru.evict((id) => evicted.push(id))
  if (!evicted.length) return full
  const next = { ...full }
  for (const id of evicted) delete next[id]
  return next
}

export const useData = create<DataState>((set, get) => ({
  pages: [],
  pageById: new Map(),
  assets: [],
  assetById: new Map(),
  full: {},
  missingAssets: {},
  refresh: async () => {
    const [pages, assets] = await Promise.all([engine('data.pages.list'), engine('data.assets.list')])
    const pinnedIds = [...pagePins.keys()].filter((id) => (pagePins.get(id) ?? 0) > 0)
    set((s) => {
      const keptFull: Record<string, Page | null> = {}
      for (const id of [...pageLru.keys()]) pageLru.delete(id)
      for (const id of pinnedIds) {
        if (id in s.full) keptFull[id] = s.full[id]
        pageLru.set(id, true)
      }
      return { pages, pageById: indexById(pages), assets, assetById: indexById(assets), full: keptFull }
    })
    for (const id of pinnedIds) void get().loadPage(id)
  },
  loadPage: async (id) => {
    if (pending.has(id)) return
    pending.add(id)
    try {
      const page = await engine('data.pages.find', { id }).catch((err: unknown) => (noteFailure('data', 'Could not load a page')(err), null))
      pageLru.set(id, true)
      set((s) => ({ full: evictUnpinnedPages({ ...s.full, [id]: page }) }))
    } finally {
      pending.delete(id)
    }
  },
  pinPage: (id) => {
    pagePins.set(id, (pagePins.get(id) ?? 0) + 1)
    pageLru.set(id, true)
    return () => {
      const next = (pagePins.get(id) ?? 1) - 1
      if (next <= 0) {
        pagePins.delete(id)
        set((s) => {
          const evicted = evictUnpinnedPages(s.full)
          return evicted === s.full ? s : { full: evicted }
        })
      } else {
        pagePins.set(id, next)
      }
    }
  },
  onPage: (id, meta) => {
    set((s) => {
      const pages = upsert(s.pages, id, meta).sort((a, b) => a.title.localeCompare(b.title))
      const pageById = new Map(s.pageById)
      if (meta) pageById.set(id, meta)
      else pageById.delete(id)
      return { pages, pageById }
    })
    if (id in get().full) {
      if (meta) void get().loadPage(id)
      else set((s) => ({ full: { ...s.full, [id]: null } }))
    }
  },
  onAsset: (id, meta) =>
    set((s) => {
      const missingAssets = { ...s.missingAssets }
      const assetById = new Map(s.assetById)
      if (meta) {
        delete missingAssets[id]
        assetById.set(id, meta)
      } else {
        missingAssets[id] = true
        assetById.delete(id)
      }
      return { assets: upsert(s.assets, id, meta), assetById, missingAssets }
    })
}))

export function usePage(id: string | null): Page | null | undefined {
  const value = useData((s) => (id ? s.full[id] : null))
  const load = useData((s) => s.loadPage)
  const pin = useData((s) => s.pinPage)
  useEffect(() => {
    if (!id) return
    const unpin = pin(id)
    if (useData.getState().full[id] === undefined) void load(id)
    return unpin
  }, [id, load, pin])
  return id ? value : null
}

export function pagePath(pages: PageMeta[], id: string, byId?: Map<string, PageMeta>): string {
  const map = byId ?? (pages === useData.getState().pages ? useData.getState().pageById : indexById(pages))
  const chain: string[] = []
  const seen = new Set<string>()
  for (let at: string | null = id; at && !seen.has(at); ) {
    seen.add(at)
    const p = map.get(at)
    if (!p) break
    chain.unshift(idSegment(p.title) || p.title)
    at = p.parent && map.has(p.parent) ? p.parent : null
  }
  return chain.join('/') || id
}

export function findPage(pages: PageMeta[], ref: string, accept: (p: PageMeta) => boolean = (p) => p.type !== FOLDER_TYPE): PageMeta | undefined {
  const raw = stripRef(ref)
  const id = toId(raw)
  const byId = pages === useData.getState().pages ? useData.getState().pageById : indexById(pages)
  if (id) {
    const byPath = pages.find((p) => pagePath(pages, p.id, byId) === id && accept(p))
    if (byPath) return byPath
  }
  const direct = byId.get(raw)
  return direct && accept(direct) ? direct : undefined
}

export function pageRef(pages: PageMeta[], p: PageMeta): string {
  return pagePath(pages, p.id)
}

export function entryRef(kind: string, id: string): string {
  const { pages, pageById } = useData.getState()
  return `${kind}/${pageById.has(id) ? pagePath(pages, id, pageById) : id}`
}

export function entryLink(kind: string, id: string): string {
  const { pages, pageById } = useData.getState()
  return linkFor(kind, pageById.has(id) ? pagePath(pages, id, pageById) : id)
}

const lookingUp = new Set<string>()

export function lookUpAsset(id: string, usedBy?: string): void {
  const state = useData.getState()
  if (!id || lookingUp.has(id) || state.missingAssets[id] || state.assetById.has(id)) return
  lookingUp.add(id)
  void engine('data.assets.find', { id })
    .then((a) => {
      if (a) return useData.getState().onAsset(a.id, a)
      useData.setState((s) => ({ missingAssets: { ...s.missingAssets, [id]: true } }))
      reportProblem({ severity: 'warning', area: 'files', message: `${usedBy ?? 'Something'} uses file ${id}, which no longer exists` })
    })
    .catch(noteFailure('files', `Could not look up file ${id}`))
    .finally(() => lookingUp.delete(id))
}

export function useAsset(id: string, usedBy?: string): AssetMeta | null | undefined {
  const { assetId } = parseSpriteRef(id)
  const meta = useData((s) => s.assetById.get(assetId))
  const missing = useData((s) => s.missingAssets[assetId] === true)
  useEffect(() => {
    if (!meta && assetId) lookUpAsset(assetId, usedBy)
  }, [assetId, meta, usedBy])
  if (meta) return meta
  return missing ? null : undefined
}

export function assetUrl(asset: AssetMeta, thumb?: number): string {
  const base = remoteAssetUrl(asset.id, asset.file) ?? `seven-asset://${asset.id}/${encodeURIComponent(asset.file)}`
  if (thumb && asset.kind === 'image' && base.startsWith('seven-asset://')) {
    return `${base}?w=${thumb}`
  }
  return base
}

const MAX_BLOB_THUMBS = 1024
const MAX_CONCURRENT_THUMB_FETCHES = 6
const blobThumbCache = new LruCache<string, string>(MAX_BLOB_THUMBS)
const blobThumbPending = new Map<string, Promise<string | null>>()

interface QueuedThumbTask {
  url: string
  cancelled: boolean
  resolve: (url: string | null) => void
}
const thumbQueue: QueuedThumbTask[] = []
let activeThumbFetches = 0

function pumpThumbQueue(): void {
  while (activeThumbFetches < MAX_CONCURRENT_THUMB_FETCHES && thumbQueue.length > 0) {
    // LIFO so currently visible tiles after a fast scroll load first.
    const task = thumbQueue.pop()!
    if (task.cancelled) continue
    const cached = blobThumbCache.get(task.url)
    if (cached) {
      task.resolve(cached)
      continue
    }
    activeThumbFetches++
    const run =
      blobThumbPending.get(task.url) ??
      (() => {
        const p = fetch(task.url)
          .then((res) => (res.ok ? res.blob() : null))
          .then((blob) => {
            if (!blob) return null
            const objUrl = URL.createObjectURL(blob)
            blobThumbCache.set(task.url, objUrl, (_evictedKey, oldUrl) => {
              URL.revokeObjectURL(oldUrl)
            })
            return objUrl
          })
          .catch(() => null)
          .finally(() => {
            blobThumbPending.delete(task.url)
          })
        blobThumbPending.set(task.url, p)
        return p
      })()
    void run.then((resolved) => {
      activeThumbFetches--
      if (!task.cancelled) task.resolve(resolved)
      pumpThumbQueue()
    })
  }
}

function clearBlobThumbs(): void {
  for (const t of thumbQueue) t.cancelled = true
  thumbQueue.length = 0
  for (const key of [...blobThumbCache.keys()]) {
    const url = blobThumbCache.peek(key)
    blobThumbCache.delete(key)
    if (url) URL.revokeObjectURL(url)
  }
}

useVault.subscribe((s, prev) => {
  if (prev.status.unlocked && !s.status.unlocked) clearBlobThumbs()
})

function enqueueThumbBlob(url: string, onDone: (resolved: string | null) => void): () => void {
  const cached = blobThumbCache.get(url)
  if (cached) {
    onDone(cached)
    return () => undefined
  }
  const task: QueuedThumbTask = { url, cancelled: false, resolve: onDone }
  thumbQueue.push(task)
  pumpThumbQueue()
  return () => {
    task.cancelled = true
  }
}

/**
 * Returns an instant in-memory `blob:` URL for image thumbnails so scrolling a virtualised
 * grid never re-fetches or re-decrypts images on remount (cleared automatically on vault lock).
 * Uses a bounded LIFO concurrency queue so mounting 100+ tiles never stalls the main process.
 */
export function useCachedThumbUrl(asset: AssetMeta | null | undefined, thumb?: number): string | null {
  const rawUrl = asset && asset.kind === 'image' ? assetUrl(asset, thumb) : null
  const useBlob = Boolean(rawUrl && thumb && rawUrl.startsWith('seven-asset://'))
  const [src, setSrc] = useState<string | null>(() => (useBlob && rawUrl ? (blobThumbCache.get(rawUrl) ?? null) : rawUrl))

  useEffect(() => {
    if (!rawUrl) {
      setSrc(null)
      return
    }
    if (!useBlob) {
      setSrc(rawUrl)
      return
    }
    const hit = blobThumbCache.get(rawUrl)
    if (hit) {
      setSrc(hit)
      return
    }
    let live = true
    setSrc(null)
    const cancel = enqueueThumbBlob(rawUrl, (resolved) => {
      if (live) setSrc(resolved ?? rawUrl)
    })
    return () => {
      live = false
      cancel()
    }
  }, [rawUrl, useBlob])

  return src
}

export function ancestorsOf(id: string, byId: Map<string, PageMeta>): PageMeta[] {
  const out: PageMeta[] = []
  const seen = new Set<string>([id])
  for (let at = byId.get(id)?.parent ?? null; at && !seen.has(at); at = byId.get(at)?.parent ?? null) {
    const p = byId.get(at)
    if (!p) break
    seen.add(at)
    out.unshift(p)
  }
  return out
}

export function rebuildIndex(): Promise<void> {
  return engine('library.reindex').then(() => useData.getState().refresh())
}
