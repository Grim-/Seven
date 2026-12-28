import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
const { cleanGraphicSource, cleanStoredMapObject, objectLayerFrom } = await import('../src/shared/game/mapObjects')

const full = {
  id: 'oak_door',
  name: 'Oak Door',
  image: 'sheet#door',
  size: { w: 32, h: 48 },
  graphicSource: { type: 'atlas', assetId: 'sheet', spriteId: 'door' },
  collision: 'bridge',
  collisionBox: { x: 0.1, y: 0.5, w: 0.8, h: 0.5 },
  interactionPoints: [{ type: 'interactionPoint', action: 'interact', x: 4, y: 40 }],
  states: [{ id: 'open', name: 'Open', priority: 10, flag: 'opened', match: 'is_set', collision: '', image: 'sheet#door_open' }],
  comps: [{ type: 'lockable', dc: 12 }],
  owner: 'bandits',
  description: 'A heavy oak door.',
  tags: ['door'],
  updatedAt: 1
}

describe('A stored map object holds everything a placed one does', () => {
  it('keeps every field through cleaning', () => {
    const o = cleanStoredMapObject(full)!
    assert.deepEqual(o.graphicSource, full.graphicSource)
    assert.equal(o.collision, 'bridge')
    assert.deepEqual(o.collisionBox, full.collisionBox)
    assert.equal(o.interactionPoints?.length, 1)
    assert.equal(o.states?.[0]?.flag, 'opened')
    assert.equal(o.states?.[0]?.collision, '')
    assert.equal(o.owner, 'bandits')
    assert.deepEqual(cleanStoredMapObject(o), o)
  })

  it('keeps whatever collision type it names, or none', () => {
    for (const collision of ['wall', '', 'bridge', 'water', 'quicksand']) assert.equal(cleanStoredMapObject({ name: 'x', collision })!.collision, collision)
  })

  it('missing new fields mean not set', () => {
    const o = cleanStoredMapObject({ name: 'Rock' })!
    assert.equal(o.collisionBox, undefined)
    assert.equal(o.interactionPoints, undefined)
    assert.equal(o.states, undefined)
    assert.equal(o.graphicSource, undefined)
  })
})

describe('Picture sources are checked field by field', () => {
  it('accepts each kind', () => {
    assert.deepEqual(cleanGraphicSource({ type: 'seven', assetId: 'a' }), { type: 'seven', assetId: 'a' })
    assert.deepEqual(cleanGraphicSource({ type: 'file', assetId: 'a', filePath: 'p.png' }), { type: 'file', assetId: 'a', filePath: 'p.png' })
    assert.deepEqual(cleanGraphicSource({ type: 'tile', assetId: 'a', col: 1, row: 2, tileW: 16, tileH: 16, gid: 9 }), { type: 'tile', assetId: 'a', col: 1, row: 2, tileW: 16, tileH: 16, gid: 9 })
    assert.deepEqual(cleanGraphicSource({ type: 'atlas', assetId: 'a', spriteId: 's' }), { type: 'atlas', assetId: 'a', spriteId: 's' })
  })

  it('drops an invalid one instead of passing it through', () => {
    assert.equal(cleanGraphicSource({ type: 'tile', assetId: 'a', col: -1, row: 0, tileW: 16, tileH: 16 }), null)
    assert.equal(cleanGraphicSource({ type: 'atlas', assetId: 'a' }), null)
    assert.equal(cleanGraphicSource({ type: 'magic', assetId: 'a' }), null)
    assert.equal(cleanStoredMapObject({ name: 'x', graphicSource: { type: 'magic' } })!.graphicSource, undefined)
  })
})

describe('Placing a stored object copies all of it', () => {
  it('carries every field onto the placed copy, as its own copy', () => {
    const o = cleanStoredMapObject(full)!
    const placed = objectLayerFrom(o, { x: 5, y: 6 })
    assert.equal(placed.name, 'Oak Door')
    assert.equal(placed.image, 'sheet#door')
    assert.deepEqual(placed.offset, { x: 5, y: 6 })
    assert.equal(placed.collision, 'bridge')
    assert.deepEqual(placed.collisionBox, o.collisionBox)
    assert.deepEqual(placed.interactionPoints, o.interactionPoints)
    assert.deepEqual(placed.states, o.states)
    assert.deepEqual(placed.comps, o.comps)
    assert.equal(placed.owner, 'bandits')
    assert.notEqual(placed.comps, o.comps)
    assert.notEqual(placed.states, o.states)
  })

  it('takes a name given at placement', () => {
    assert.equal(objectLayerFrom(cleanStoredMapObject(full)!, { x: 0, y: 0 }, 'Back Door').name, 'Back Door')
  })
})

describe('Footprint on the stage', async () => {
  const { footprintBox, footprintRect, offsetFromCentre, pointOnPicture } = await import('../src/shared/game/mapObjectFootprint')
  const { editBox } = await import('../src/shared/boxEdit')
  const size = { w: 32, h: 64 }

  it('is the whole picture until set, and back to unset when it covers it all', () => {
    assert.deepEqual(footprintRect(undefined, size), { x: 0, y: 0, w: 32, h: 64 })
    assert.equal(footprintBox({ x: 0, y: 0, w: 32, h: 64 }, size), undefined)
    assert.deepEqual(footprintBox({ x: 0, y: 32, w: 32, h: 32 }, size), { x: 0, y: 0.5, w: 1, h: 0.5 })
  })

  it('resizes by any handle, never smaller than the minimum', () => {
    const r = { x: 0, y: 32, w: 32, h: 32 }
    assert.deepEqual(editBox(r, 'n', { x: 0, y: -16 }), { x: 0, y: 16, w: 32, h: 48 })
    assert.deepEqual(editBox(r, 'se', { x: -8, y: 8 }), { x: 0, y: 32, w: 24, h: 40 })
    assert.deepEqual(editBox(r, 'w', { x: 40, y: 0 }, { min: 4 }), { x: 28, y: 32, w: 4, h: 32 })
  })

  it('moves inside its limits only', () => {
    assert.deepEqual(editBox({ x: 0, y: 32, w: 16, h: 16 }, 'move', { x: 100, y: 100 }, { within: { x: 0, y: 0, ...size } }), { x: 16, y: 48, w: 16, h: 16 })
  })

  it('corner handles keep the shape when asked', () => {
    assert.deepEqual(editBox({ x: 0, y: 0, w: 32, h: 64 }, 'se', { x: 32, y: 0 }, { keepAspect: true }), { x: 0, y: 0, w: 64, h: 128 })
    assert.deepEqual(editBox({ x: 0, y: 0, w: 32, h: 64 }, 'e', { x: 32, y: 0 }, { keepAspect: true }), { x: 0, y: 0, w: 64, h: 64 })
  })

  it('snaps a dragged edge or centre onto the nearest line, within reach', async () => {
    const { snapBox, frameLines, withBoxLines } = await import('../src/shared/boxEdit')
    const lines = withBoxLines(frameLines({ x: 0, y: 0, ...size }), [{ x: 4, y: 40, w: 24, h: 24 }])
    assert.deepEqual(snapBox({ x: 1, y: 30, w: 14, h: 10 }, 'move', lines, { x: 2, y: 2 }), { x: 0, y: 30, w: 14, h: 10 })
    assert.deepEqual(snapBox({ x: 0, y: 30, w: 27, h: 11 }, 'se', lines, { x: 2, y: 2 }), { x: 0, y: 30, w: 28, h: 10 })
    assert.deepEqual(snapBox({ x: 10, y: 10, w: 5, h: 5 }, 'nw', lines, { x: 2, y: 2 }), { x: 10, y: 10, w: 5, h: 5 })
  })

  it('scales a turned box by its farthest-pulled side, both sides when centred', async () => {
    const { scaleBy } = await import('../src/shared/boxEdit')
    assert.equal(scaleBy({ w: 100, h: 50 }, 1, 0, { x: 50, y: 0 }), 1.5)
    assert.equal(scaleBy({ w: 100, h: 50 }, 1, 0, { x: 10, y: 25 }), 1.5)
    assert.equal(scaleBy({ w: 100, h: 50 }, 1, 0, { x: 25, y: 0 }, { centred: true }), 1.5)
    assert.equal(scaleBy({ w: 100, h: 50 }, 2, 0, { x: 100, y: 0 }, { unitsPerPx: 0.5 }), 2.5)
    assert.ok(Math.abs(scaleBy({ w: 100, h: 50 }, 1, 90, { x: 0, y: 50 }) - 1.5) < 1e-9)
    assert.equal(scaleBy({ w: 100, h: 50 }, 1, 0, { x: -500, y: -500 }, { min: 0.1 }), 0.1)
  })

  it('turns toward the pointer in steps unless free', async () => {
    const { turnTo } = await import('../src/shared/boxEdit')
    assert.equal(turnTo({ x: 0, y: 0 }, { x: 0, y: -10 }, false), 0)
    assert.equal(turnTo({ x: 0, y: 0 }, { x: 10, y: 0 }, false), 90)
    assert.equal(turnTo({ x: 0, y: 0 }, { x: -10, y: 0 }, false), 270)
    assert.equal(turnTo({ x: 0, y: 0 }, { x: 10, y: -9 }, false), 45)
    assert.equal(turnTo({ x: 0, y: 0 }, { x: 10, y: -9 }, true), 48)
  })

  it('snaps a point to a centre line', async () => {
    const { snapBox, frameLines } = await import('../src/shared/boxEdit')
    const lines = frameLines({ x: 0, y: 0, w: 100, h: 100 })
    assert.deepEqual(snapBox({ x: 49, y: 30, w: 0, h: 0 }, 'move', lines, { x: 1.8, y: 1.8 }), { x: 50, y: 30, w: 0, h: 0 })
  })

  it('points are offsets from the centre, in whole pixels', () => {
    assert.deepEqual(offsetFromCentre({ x: 20.4, y: 60 }, size), { x: 4, y: 28 })
    assert.deepEqual(pointOnPicture({ x: 4, y: 28 }, size), { x: 20, y: 60 })
  })
})

describe('State look resolution', async () => {
  const { objectLook, resolveObjectState } = await import('../src/shared/maps')

  it('applies state picture, collision, opacity and hidden visibility overrides', () => {
    const base = {
      ...objectLayerFrom(cleanStoredMapObject(full)!, { x: 10, y: 20 }),
      states: [
        { id: 'hidden', name: 'Collapsed', priority: 20, flag: 'collapsed', match: 'is_set' as const, visible: false, collision: '' },
        { id: 'open', name: 'Open', priority: 10, flag: 'opened', match: 'is_set' as const, image: 'sheet#door_open', opacity: 0.65, collision: 'passable' }
      ]
    }
    const openLook = objectLook(base, base.states[1])
    assert.equal(openLook.image, 'sheet#door_open')
    assert.equal(openLook.collision, 'passable')
    assert.equal(openLook.opacity, 0.65)
    assert.equal(openLook.visible, true)

    const collapsedLook = resolveObjectState(base, { opened: true, collapsed: true })
    assert.equal(collapsedLook.activeRuleId, 'hidden')
    assert.equal(collapsedLook.visible, false)
    assert.equal(collapsedLook.collision, '')
  })
})
