import test from 'node:test'
import assert from 'node:assert/strict'
import { SEVEN_THEME, type ThemeDraft } from '../src/shared/theme'
import type { AssetMeta } from '../src/shared/types'
import { checkThemeFilesWith, type ThemeFileReader } from '../src/engine/themes/pictures'
import { createAssetUrlResolver } from '../src/renderer/src/lib/assetUrlResolver'

function pngHeader(width: number, height: number): Buffer {
  const buf = Buffer.alloc(24)
  buf.writeUInt32BE(0x89504e47, 0)
  buf.write('IHDR', 12, 'latin1')
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}

function makeDraft(overrides: Partial<ThemeDraft> = {}): ThemeDraft {
  const { id: _id, createdAt: _c, updatedAt: _u, builtin: _b, ...base } = SEVEN_THEME
  return { ...base, name: 'Test Theme', ...overrides }
}

function makeAsset(id: string, file: string): AssetMeta {
  return {
    id,
    name: file,
    file,
    mime: 'image/png',
    kind: 'image',
    size: 24,
    source: { tool: null, sessionId: null, original: null },
    fingerprint: `fp:${id}:${file}`,
    createdAt: 1
  }
}

test('checkThemeFilesWith deduplicates reads across fields/surfaces and caches by fingerprint', () => {
  let reads = 0
  let fingerprint = 'fp-v1'
  let bytes = pngHeader(128, 128)
  const fontBytes = Buffer.from('wOF2000000000000', 'latin1')

  const reader: ThemeFileReader = {
    metaFor: (id) => {
      if (id === 'a_tex1') return { id, fingerprint }
      if (id === 'a_font1') return { id, fingerprint: 'fp-font' }
      return null
    },
    readBytes: (meta) => {
      reads += 1
      return meta.id === 'a_font1' ? fontBytes : bytes
    }
  }

  const cache = new Map()
  const draft = makeDraft({
    images: {
      ground: 'a_tex1',
      surface: 'a_tex1',
      divider: 'a_tex1',
      frame: { image: 'a_tex1', slice: [10, 10, 10, 10], width: [8, 8, 8, 8] }
    },
    fonts: { ui: { family: 'Custom', file: 'a_font1' } },
    surfaces: {
      panel: { background: 'url(a_tex1)' },
      card: { background: 'url(a_tex1)' }
    }
  })

  // First save: reads a_tex1 once and a_font1 once despite 6 references to a_tex1.
  const first = checkThemeFilesWith(draft, 512, reader, cache)
  assert.equal(reads, 2)
  assert.deepEqual(first.dropped, [])
  assert.equal(first.draft.images.ground, 'a_tex1')

  // Second save with unchanged fingerprints: zero disk reads.
  const second = checkThemeFilesWith(draft, 512, reader, cache)
  assert.equal(reads, 2)
  assert.deepEqual(second.dropped, [])

  // Lowering maxPictureSide still drops oversized asset without re-reading disk.
  const stricter = checkThemeFilesWith(draft, 64, reader, cache)
  assert.equal(reads, 2)
  assert.deepEqual(stricter.dropped, ['a_tex1'])
  assert.equal(stricter.draft.images.ground, undefined)
  assert.equal(stricter.draft.surfaces.panel.background, 'none')

  // Updating fingerprint invalidates the cache and re-reads once.
  fingerprint = 'fp-v2'
  bytes = pngHeader(32, 32)
  const refreshed = checkThemeFilesWith(draft, 64, reader, cache)
  assert.equal(reads, 3)
  assert.deepEqual(refreshed.dropped, [])
  assert.equal(refreshed.draft.images.ground, 'a_tex1')
})

test('createAssetUrlResolver uses cache, skips missing assets, deduplicates concurrent finds, and does not cache errors', async () => {
  const cached = new Map<string, AssetMeta>([['a_cached1', makeAsset('a_cached1', 'bg.png')]])
  const missing = new Set<string>(['a_gone1'])
  const errors: string[] = []
  let ipcCalls = 0
  let resolveFind: ((value: AssetMeta | null) => void) | null = null
  let shouldFail = false

  const resolve = createAssetUrlResolver({
    getCached: (id) => cached.get(id),
    isMissing: (id) => missing.has(id),
    urlFor: (meta) => `seven-asset://${meta.id}/${meta.file}`,
    find: () => {
      ipcCalls += 1
      if (shouldFail) return Promise.reject(new Error('transient timeout'))
      return new Promise((r) => {
        resolveFind = r
      })
    },
    onFound: (meta) => {
      cached.set(meta.id, meta)
      missing.delete(meta.id)
    },
    onMissing: (id) => missing.add(id),
    onError: (id) => errors.push(id)
  })

  // Cached hit: zero IPC calls.
  assert.equal(await resolve('a_cached1'), 'seven-asset://a_cached1/bg.png')
  assert.equal(ipcCalls, 0)

  // Known missing: zero IPC calls.
  assert.equal(await resolve('a_gone1'), null)
  assert.equal(ipcCalls, 0)

  // Concurrent uncached calls deduplicate into one IPC call.
  const p1 = resolve('a_remote1')
  const p2 = resolve('a_remote1')
  assert.equal(ipcCalls, 1)
  resolveFind!(makeAsset('a_remote1', 'panel.png'))
  assert.deepEqual(await Promise.all([p1, p2]), ['seven-asset://a_remote1/panel.png', 'seven-asset://a_remote1/panel.png'])

  // Now cached: zero additional IPC calls.
  assert.equal(await resolve('a_remote1'), 'seven-asset://a_remote1/panel.png')
  assert.equal(ipcCalls, 1)

  // Transient error reports via onError and does NOT mark as missing, so a retry works.
  shouldFail = true
  assert.equal(await resolve('a_flaky1'), null)
  assert.deepEqual(errors, ['a_flaky1'])
  assert.equal(missing.has('a_flaky1'), false)
  assert.equal(ipcCalls, 2)

  shouldFail = false
  const retry = resolve('a_flaky1')
  assert.equal(ipcCalls, 3)
  resolveFind!(makeAsset('a_flaky1', 'ok.png'))
  assert.equal(await retry, 'seven-asset://a_flaky1/ok.png')
})
