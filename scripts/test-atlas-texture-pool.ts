/**
 * Unit tests for the ref-counted bounded LRU texture pool (`atlasTexturePool.ts`):
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-atlas-texture-pool.ts`
 */

class MockImage {
  naturalWidth = 0
  naturalHeight = 0
  private _src = ''
  private listeners = new Map<string, Set<() => void>>()
  cleared = false

  addEventListener(type: string, fn: () => void, _opts?: { once?: boolean }): void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(fn)
  }

  get src(): string {
    return this._src
  }

  set src(val: string) {
    this._src = val
    if (val === '') {
      this.cleared = true
      return
    }
    const spec = mockSpecs.get(val)
    if (!spec) return
    if (spec.fail) {
      for (const fn of [...(this.listeners.get('error') ?? [])]) fn()
      this.listeners.get('error')?.clear()
      return
    }
    this.naturalWidth = spec.w
    this.naturalHeight = spec.h
    for (const fn of [...(this.listeners.get('load') ?? [])]) fn()
    this.listeners.get('load')?.clear()
  }
}

const mockSpecs = new Map<string, { w: number; h: number; fail?: boolean }>()
;(globalThis as unknown as { Image: typeof MockImage }).Image = MockImage

import {
  acquireAtlasImage,
  clearIdleAtlasTextures,
  getAtlasTextureBudgetMb,
  getAtlasTexturePoolBytes,
  getAtlasTexturePoolCounts,
  invalidateAtlasImage,
  setAtlasTextureBudgetMb
} from '../src/renderer/src/lib/atlasTexturePool'

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

const MB = 1024 * 1024
// Each 2048x2048 RGBA image is 16 MB
const SHEET_DIM = 2048
const SHEET_BYTES = SHEET_DIM * SHEET_DIM * 4

mockSpecs.set('atlas://a.png', { w: SHEET_DIM, h: SHEET_DIM })
mockSpecs.set('atlas://b.png', { w: SHEET_DIM, h: SHEET_DIM })
mockSpecs.set('atlas://c.png', { w: SHEET_DIM, h: SHEET_DIM })
mockSpecs.set('atlas://d.png', { w: SHEET_DIM, h: SHEET_DIM })
mockSpecs.set('atlas://broken.png', { w: 0, h: 0, fail: true })

// 1. Budget clamping & basic ref-counting
{
  setAtlasTextureBudgetMb(32) // 32 MB = room for 2x 16 MB sheets
  check('setAtlasTextureBudgetMb stores budget', getAtlasTextureBudgetMb() === 32, getAtlasTextureBudgetMb())

  let imgA: HTMLImageElement | null = null
  const relA1 = acquireAtlasImage('atlas://a.png', (img) => {
    imgA = img
  })
  const relA2 = acquireAtlasImage('atlas://a.png', (img) => {
    check('shared lease returns identical HTMLImageElement', img === imgA)
  })
  check('single 16 MB sheet accounted once', getAtlasTexturePoolBytes() === SHEET_BYTES, getAtlasTexturePoolBytes())

  // Still referenced by relA2 after releasing relA1
  relA1()
  const relB = acquireAtlasImage('atlas://b.png', () => {})
  const relC = acquireAtlasImage('atlas://c.png', () => {})
  // All 3 are active (48 MB > 32 MB budget) — active sheets must NEVER be evicted
  check('active sheets are never evicted while referenced', getAtlasTexturePoolBytes() === SHEET_BYTES * 3, getAtlasTexturePoolBytes())

  // Release A then B; C stays active. Budget is 32 MB (2 sheets), so releasing A & B should evict A (oldest LRU) and keep B + C (32 MB).
  relA2()
  relB()
  check('LRU evicts oldest idle sheet (A) to meet 32 MB budget', getAtlasTexturePoolBytes() === SHEET_BYTES * 2, getAtlasTexturePoolBytes())
  check('1 active (C) + 1 idle (B) remain', getAtlasTexturePoolCounts().active === 1 && getAtlasTexturePoolCounts().idle === 1, getAtlasTexturePoolCounts())
  check('evicted sheet A had img.src cleared', Boolean((imgA as unknown as MockImage | null)?.cleared))

  // Loading D (16 MB) with C active and B idle should evict B immediately
  const relD = acquireAtlasImage('atlas://d.png', () => {})
  check('loading D evicts idle B while keeping active C & D', getAtlasTexturePoolBytes() === SHEET_BYTES * 2 && getAtlasTexturePoolCounts().active === 2, {
    bytes: getAtlasTexturePoolBytes(),
    counts: getAtlasTexturePoolCounts()
  })

  // Releasing C & D leaves 2 idle sheets (32 MB); clearIdleAtlasTextures frees both
  relC()
  relD()
  clearIdleAtlasTextures()
  check('clearIdleAtlasTextures frees all idle sheets', getAtlasTexturePoolBytes() === 0 && getAtlasTexturePoolCounts().total === 0, {
    bytes: getAtlasTexturePoolBytes(),
    counts: getAtlasTexturePoolCounts()
  })
}

// 2. invalidateAtlasImage & error callback
{
  let imgBefore: HTMLImageElement | null = null
  const rel1 = acquireAtlasImage('atlas://a.png', (img) => {
    imgBefore = img
  })
  invalidateAtlasImage('atlas://a.png')
  check('invalidateAtlasImage clears bytes and src', getAtlasTexturePoolBytes() === 0 && Boolean((imgBefore as unknown as MockImage | null)?.cleared))
  rel1()

  let errored = false
  const relErr = acquireAtlasImage(
    'atlas://broken.png',
    () => {},
    () => {
      errored = true
    }
  )
  check('onError fires for broken URLs', errored)
  relErr()
  check('failed entry is cleaned up after release', getAtlasTexturePoolCounts().total === 0, getAtlasTexturePoolCounts())
}

// Sanity check MB constant used
void MB

out(`\n${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}`)
if (failed > 0) process.exit(1)
