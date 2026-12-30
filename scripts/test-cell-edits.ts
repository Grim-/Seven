import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carryOwners, mergeCells, moveBorderPoint, regenerateCells, splitCell } from '../src/shared/game/cellEdits'
import { area } from '../src/shared/game/cellRings'
import type { MapCell, MapSubdivision } from '../src/shared/game/geography'
import { cellLosses } from '../src/shared/game/cellLosses'
import { CellGrid } from '../src/shared/game/cells/CellGrid'
import { withCells } from '../src/shared/game/cells/chunks'

const box = (id: string, x: number, y: number, w: number, h: number, domain: MapCell['domain'] = 'land'): MapCell => ({
  id,
  domain,
  site: { x: x + w / 2, y: y + h / 2 },
  outline: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
  holes: []
})
const grid = (cells: MapCell[], chunk = 1000): MapSubdivision =>
  withCells({ version: 3, parameters: { spacing: 50, chunkWidth: chunk, chunkHeight: chunk }, chunks: {} }, cells)
const four = (chunk?: number) => grid([box('a', 0, 0, 50, 50), box('b', 50, 0, 50, 50), box('c', 0, 50, 50, 50), box('d', 50, 50, 50, 50)], chunk)
const size = (c: MapCell) => (area(c.outline) + c.holes.reduce((s, h) => s + area(h), 0)) / 2
const cellsOf = (g: MapSubdivision) => CellGrid.from(g).all()
const total = (g: MapSubdivision) => cellsOf(g).reduce((s, c) => s + size(c), 0)

test('split cuts a cell along a line into new cells; the others keep their ids', () => {
  const edit = splitCell(four(), 'a', { x: 20, y: -10 }, { x: 20, y: 200 })
  assert.deepEqual(edit.removed, ['a'])
  assert.equal(edit.made.length, 2)
  assert.deepEqual(cellsOf(edit.subdivision).filter(c => !edit.made.includes(c.id)).map(c => c.id).sort(), ['b', 'c', 'd'])
  assert.deepEqual(edit.made.map(id => size(CellGrid.from(edit.subdivision).find(id)!)).sort((x, y) => x - y), [1000, 1500])
  assert.equal(total(edit.subdivision), 10000)
  assert.throws(() => splitCell(four(), 'a', { x: 70, y: 0 }, { x: 70, y: 100 }), /does not cross/)
})

test('split cuts an L-shaped cell crossed twice into three cells', () => {
  const l: MapCell = { id: 'l', domain: 'land', site: { x: 10, y: 10 }, holes: [], outline: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 40 }, { x: 40, y: 40 }, { x: 40, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }] }
  const edit = splitCell(grid([l]), 'l', { x: -5, y: 20 }, { x: 80, y: 20 })
  assert.equal(edit.made.length, 3)
  assert.equal(total(edit.subdivision), size(l))
})

test('merge joins touching cells into one new cell', () => {
  const edit = mergeCells(four(), ['a', 'b'])
  assert.deepEqual(edit.removed, ['a', 'b'])
  assert.equal(edit.made.length, 1)
  const merged = CellGrid.from(edit.subdivision).find(edit.made[0])!
  assert.equal(size(merged), 5000)
  assert.equal(merged.outline.length, 4)
  assert.deepEqual(cellsOf(edit.subdivision).map(c => c.id).filter(id => id !== merged.id).sort(), ['c', 'd'])
})

test('no edit makes a cell cross a chunk line', () => {
  assert.throws(() => mergeCells(four(50), ['a', 'b']), /chunk lines/)
  assert.throws(() => moveBorderPoint(four(50), { x: 50, y: 50 }, { x: 60, y: 40 }), /only slide along it/)
})

test('merge refuses cells that only meet at a corner, or mix land and water', () => {
  assert.throws(() => mergeCells(four(), ['a', 'd']), /do not all touch/)
  const mixed = grid([box('a', 0, 0, 50, 50), box('w', 50, 0, 50, 50, 'water')])
  assert.throws(() => mergeCells(mixed, ['a', 'w']), /Land and water/)
})

test('moving a border corner reshapes every cell that has it, keeping their ids and the total area', () => {
  const edit = moveBorderPoint(four(), { x: 50, y: 50 }, { x: 60, y: 40 })
  assert.deepEqual(edit.changed.sort(), ['a', 'b', 'c', 'd'])
  assert.deepEqual(edit.removed, [])
  assert.deepEqual(edit.made, [])
  assert.equal(total(edit.subdivision), 10000)
})

test('a neighbour whose straight border runs through the corner moves with it', () => {
  const t = grid([box('left', 0, 0, 50, 100), box('top', 50, 0, 50, 50), box('bottom', 50, 50, 50, 50)])
  const edit = moveBorderPoint(t, { x: 50, y: 50 }, { x: 40, y: 50 })
  assert.deepEqual(edit.changed.sort(), ['bottom', 'left', 'top'])
  assert.equal(total(edit.subdivision), 10000)
})

test('a corner on a chunk line only slides along it, and none is pushed past its neighbours', () => {
  assert.throws(() => moveBorderPoint(four(), { x: 50, y: 0 }, { x: 50, y: 10 }), /slide along/)
  assert.equal(total(moveBorderPoint(four(), { x: 50, y: 0 }, { x: 60, y: 0 }).subdivision), 10000)
  assert.throws(() => moveBorderPoint(four(), { x: 50, y: 50 }, { x: 120, y: 50 }), /over another cell|over itself/)
  assert.throws(() => moveBorderPoint(four(), { x: 25, y: 25 }, { x: 30, y: 30 }), /No cell border/)
})

test('owners carry over: split pieces and a merged cell take the first owner, removed cells drop out', () => {
  const split = splitCell(four(), 'a', { x: 20, y: -10 }, { x: 20, y: 200 })
  const afterSplit = carryOwners({ a: 'north', b: 'east' }, split)
  assert.equal(afterSplit.a, undefined)
  assert.deepEqual(split.made.map((id) => afterSplit[id]), split.made.map(() => 'north'))
  assert.equal(afterSplit.b, 'east')
  const merge = mergeCells(four(), ['b', 'a'])
  const afterMerge = carryOwners({ a: 'north', b: 'east', c: 'south' }, merge)
  assert.equal(afterMerge[merge.made[0]], 'east')
  assert.equal(afterMerge.c, 'south')
  assert.equal(carryOwners({}, merge)[merge.made[0]], undefined)
})

test('cell losses: each world region with removed cells, grouped, others untouched', () => {
  const named = (key: string) => key.toUpperCase()
  const losses = cellLosses(
    [
      { world: 'w1', worldName: 'One', regionName: named, cellRegions: { a: 'north', b: 'north', c: 'south' } },
      { world: 'w2', worldName: 'Two', regionName: named, cellRegions: { a: 'coast' } },
      { world: 'w3', worldName: 'Three', regionName: named }
    ],
    { removed: ['a', 'b'], made: [], keepsOwners: false }
  )
  assert.deepEqual(losses, [
    { world: 'w1', worldName: 'One', region: 'north', regionName: 'NORTH', cells: ['a', 'b'] },
    { world: 'w2', worldName: 'Two', region: 'coast', regionName: 'COAST', cells: ['a'] }
  ])
  assert.deepEqual(cellLosses([{ world: 'w1', worldName: 'One', regionName: named, cellRegions: { c: 'south' } }], { removed: ['a'], made: [], keepsOwners: false }), [])
  const remade = { removed: ['a', 'b'], made: ['p'], keepsOwners: true, parentOf: { p: 'a' } }
  const left = cellLosses([{ world: 'w1', worldName: 'One', regionName: named, cellRegions: { a: 'north', b: 'islet' } }], remade)
  assert.deepEqual(left.map((l) => l.region), ['islet'], 'only a region no new cell takes over is lost')
})

test('regenerate chunks: their cells are remade from fresh ones, the rest keep their ids, regions stay in place', () => {
  const fresh = grid([box('p', 0, 0, 25, 50), box('q', 25, 0, 25, 50), box('r', 50, 0, 50, 50), box('s', 0, 50, 50, 50, 'water'), box('t', 50, 50, 50, 50)], 50)
  const edit = regenerateCells(four(50), fresh, ['0,0', '0,1'])
  assert.deepEqual(edit.removed.sort(), ['a', 'c'])
  assert.deepEqual(edit.made.sort(), ['p', 'q', 's'])
  assert.deepEqual(cellsOf(edit.subdivision).map(c => `${c.id}:${c.domain}`).sort(), ['b:land', 'd:land', 'p:land', 'q:land', 's:water'])
  assert.equal(total(edit.subdivision), 10000)
  assert.deepEqual(carryOwners({ a: 'west', b: 'east' }, edit), { b: 'east', p: 'west', q: 'west' })
})

test('regenerate the whole map takes the fresh cells, each with the region that covered its spot', () => {
  const fresh = grid([box('p', 0, 0, 100, 100)])
  assert.deepEqual(cellsOf(regenerateCells(four(), fresh).subdivision).map(c => c.id), ['p'])
  const finer = regenerateCells(four(), grid([box('p', 0, 0, 25, 50), box('q', 25, 0, 25, 50), box('r', 50, 0, 50, 50), box('s', 100, 0, 50, 50)]))
  assert.deepEqual(carryOwners({ a: 'west', b: 'east', c: 'south' }, finer), { p: 'west', q: 'west', r: 'east' }, 'new land (s) has none')
})
