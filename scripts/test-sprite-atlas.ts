/**
 * Unit tests for non-destructive Sprite Atlas slicing, metadata merging, pivot/bleed math, and refs:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-sprite-atlas.ts`
 */
import {
  exportAtlasJson,
  formatSpriteRef,
  insetSliceRect,
  mergePreservingMetadata,
  parseSpriteRef,
  sanitizeSpriteAtlas,
  sliceAutoDetect,
  sliceGrid
} from '../src/shared/spriteAtlas'

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

// 1. Sprite ref parsing & formatting
{
  check('parseSpriteRef plain asset id', parseSpriteRef('ast_123').assetId === 'ast_123' && parseSpriteRef('ast_123').spriteId === null)
  check('parseSpriteRef atlas slice ref', parseSpriteRef('ast_123#barrel_1').assetId === 'ast_123' && parseSpriteRef('ast_123#barrel_1').spriteId === 'barrel_1')
  check('formatSpriteRef round-trip', formatSpriteRef('ast_123', 'barrel_1') === 'ast_123#barrel_1')
}

// 2. Grid slicing with margin, spacing, and empty-cell skipping
{
  const slices = sliceGrid(68, 68, { tileW: 32, tileH: 32, margin: 1, spacing: 2 })
  check('sliceGrid computes 2x2 tiles with margin & spacing', slices.length === 4 && slices[3].x === 35 && slices[3].y === 35, slices)

  // Skip empty cells using RGBA buffer with only top-left cell opaque
  const rgba = new Uint8ClampedArray(64 * 64 * 4)
  rgba[(4 * 64 + 4) * 4 + 3] = 255
  const nonEmpty = sliceGrid(64, 64, { tileW: 32, tileH: 32, skipEmpty: true, rgba })
  check('sliceGrid skipEmpty keeps only occupied cell', nonEmpty.length === 1 && nonEmpty[0].x === 0 && nonEmpty[0].y === 0, nonEmpty)
}

// 3. Auto-detect slicing (alpha islands)
{
  const w = 40
  const h = 20
  const rgba = new Uint8ClampedArray(w * h * 4)
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rgba[(y * w + x) * 4 + 3] = 255
  }
  fill(2, 2, 10, 12) // 9x11 sprite
  fill(22, 4, 34, 15) // 13x12 sprite
  const detected = sliceAutoDetect(rgba, w, h, { alphaThreshold: 10, minSize: 4, mergeGap: 1 })
  check('sliceAutoDetect finds both irregular sprites with exact bounds', detected.length === 2 && detected[0].w === 9 && detected[0].h === 11 && detected[1].w === 13 && detected[1].h === 12, detected)
}

// 4. Preserve custom names & pivots across re-slicing
{
  const prev = [{ id: 'hero_idle', name: 'Hero Idle', x: 0, y: 0, w: 32, h: 32, pivot: { x: 0.5, y: 1 }, tags: ['hero'] }]
  const fresh = [{ id: 's_0_0', name: 'tile_1', x: 1, y: 0, w: 31, h: 32, pivot: { x: 0.5, y: 0.5 } }]
  const merged = mergePreservingMetadata(prev, fresh)
  check('mergePreservingMetadata keeps custom id, name, feet pivot, and tags', merged[0].id === 'hero_idle' && merged[0].name === 'Hero Idle' && merged[0].pivot.y === 1 && merged[0].tags?.[0] === 'hero', merged)
}

// 5. Bleed inset & sanitization & JSON export
{
  const rect = insetSliceRect({ x: 10, y: 20, w: 32, h: 32 }, 0.5)
  check('insetSliceRect applies 0.5px anti-bleed inset cleanly', rect.sx === 10.5 && rect.sy === 20.5 && rect.sw === 31 && rect.sh === 31, rect)
  const clean = sanitizeSpriteAtlas({
    mode: 'auto',
    margin: -5,
    spacing: 2,
    bleedInset: 99,
    sprites: [{ id: 'a', name: 'Crate', x: -3, y: 4, w: 0, h: 16, pivot: { x: 2, y: -1 } }]
  })
  check('sanitizeSpriteAtlas clamps invalid bounds and pivots', clean.margin === 0 && clean.bleedInset === 2 && clean.sprites[0].w === 1 && clean.sprites[0].pivot.x === 1 && clean.sprites[0].pivot.y === 0, clean)
  const json = JSON.parse(exportAtlasJson('ship.png', { w: 256, h: 256 }, clean))
  check('exportAtlasJson produces valid coordinate map', json.meta.image === 'ship.png' && json.frames.Crate.frame.h === 16, json)
}

out(`\n${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}`)
if (failed > 0) process.exit(1)
