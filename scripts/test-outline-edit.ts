import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { frameLines } from '../src/shared/boxEdit'
import { movedOutline, movedOutlinePoint, outlineBounds, withPointAfter, withoutPoint } from '../src/shared/outlineEdit'

const tri = [
  { x: 10, y: 10 },
  { x: 30, y: 10 },
  { x: 20, y: 30 }
]
const area = { x: 0, y: 0, w: 100, h: 100 }

describe('Outline editing', () => {
  it('knows its box', () => {
    assert.deepEqual(outlineBounds(tri), { x: 10, y: 10, w: 20, h: 20 })
  })

  it('moves whole, staying inside its area', () => {
    assert.deepEqual(movedOutline(tri, { x: 5, y: 0 }), [{ x: 15, y: 10 }, { x: 35, y: 10 }, { x: 25, y: 30 }])
    assert.deepEqual(outlineBounds(movedOutline(tri, { x: 500, y: -500 }, { within: area })), { x: 80, y: 0, w: 20, h: 20 })
  })

  it('snaps its box to the centre lines', () => {
    const moved = movedOutline(tri, { x: 29, y: 0 }, { snap: frameLines(area), tolerance: { x: 2, y: 2 } })
    assert.equal(outlineBounds(moved).x + outlineBounds(moved).w / 2, 50)
  })

  it('drags one corner, kept inside and snapped', () => {
    assert.deepEqual(movedOutlinePoint(tri, 2, { x: 49, y: 120 }, { within: area, snap: frameLines(area), tolerance: { x: 2, y: 2 } })[2], { x: 50, y: 100 })
  })

  it('adds a corner halfway along an edge, and removes one but never below three', () => {
    assert.deepEqual(withPointAfter(tri, 2)[3], { x: 15, y: 20 })
    assert.equal(withPointAfter(tri, 0).length, 4)
    assert.deepEqual(withoutPoint(withPointAfter(tri, 0), 1), tri)
    assert.deepEqual(withoutPoint(tri, 0), tri)
  })
})
