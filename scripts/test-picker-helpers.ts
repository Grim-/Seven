import test from 'node:test'
import assert from 'node:assert/strict'
import type { AssetMeta } from '../src/shared/types'
import { folderPictures } from '../src/renderer/src/components/data/folderPictures'
import { stepRow, type GridBox } from '../src/renderer/src/lib/gridStep'

const box = (key: string, left: number, top: number, width = 100): GridBox => ({ key, left, top, width })
const grid = [box('a', 0, 0), box('b', 110, 0), box('c', 220, 0), box('d', 0, 120), box('e', 110, 120)]

test('arrow keys go straight up and down a grid', () => {
  assert.equal(stepRow(grid, 'b', true), 'e')
  assert.equal(stepRow(grid, 'e', false), 'b')
})

test('a short last row takes the closest item, and the edges stay put', () => {
  assert.equal(stepRow(grid, 'c', true), 'e')
  assert.equal(stepRow(grid, 'd', true), null)
  assert.equal(stepRow(grid, 'a', false), null)
  assert.equal(stepRow(grid, 'gone', true), null)
})

const file = (id: string, parent: string | null, kind: AssetMeta['kind'] = 'image') => ({ id, parent, kind }) as AssetMeta

test('a folder shows up to three pictures from any depth', () => {
  const over: Record<string, string[]> = { top: ['top'], sub: ['sub', 'top'] }
  const files = [file('1', 'sub'), file('song', 'sub', 'audio'), file('2', 'top'), file('3', 'sub'), file('4', 'sub'), file('loose', null), file('lost', 'gone')]
  const held = folderPictures(files, (id) => over[id] ?? [])
  assert.deepEqual(held.get('top'), ['1', '2', '3'])
  assert.deepEqual(held.get('sub'), ['1', '3', '4'])
  assert.deepEqual([...held.keys()].sort(), ['sub', 'top'])
})
