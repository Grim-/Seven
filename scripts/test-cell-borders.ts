import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapCell } from '../src/shared/game/geography'

const { ownerBorders, splitBorders } = await import('../src/shared/game/cellBorders')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { withCells } = await import('../src/shared/game/cells/chunks')

const box = (id: string, x: number, y: number): MapCell => ({
  id,
  domain: 'land',
  site: { x: x + 25, y: y + 25 },
  outline: [{ x, y }, { x: x + 50, y }, { x: x + 50, y: y + 50 }, { x, y: y + 50 }],
  holes: []
})
const map = MapCells.from(withCells({ version: 3, parameters: { spacing: 50, chunkWidth: 1000, chunkHeight: 1000 }, chunks: {} }, [box('a', 0, 0), box('b', 50, 0)]))

test('borders between regions are found once, and the map edge borders nothing', () => {
  const borders = ownerBorders(map, { a: 'north', b: 'south' })
  const inner = borders.filter((b) => b.neighbour)
  assert.equal(inner.length, 1)
  assert.deepEqual(inner[0].segment.map((p) => p.x), [50, 50])
  assert.deepEqual(ownerBorders(map, { a: 'north', b: 'north' }).filter((b) => b.neighbour), [])
})

test('lighting a region only sorts the borders', () => {
  const borders = ownerBorders(map, { a: 'north', b: 'south' })
  const lit = splitBorders(borders, ['south'])
  assert.equal(lit.active.length + lit.normal.length, borders.length)
  assert.ok(lit.active.length >= 1)
  assert.equal(splitBorders(borders, []).active.length, 0)
})
