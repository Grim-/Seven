import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeToolPalettes, type ToolPaletteSection } from '../src/renderer/src/components/maps/tools/toolPalette'

const item = (id: string) => ({ id, label: id, art: null, onPick: () => undefined })
const section = (id: string, order: number, items: string[], extra: Partial<ToolPaletteSection['category']> = {}): ToolPaletteSection => ({
  category: { id, label: id, icon: null, ...extra },
  order,
  items: items.map(item)
})

test('tools naming one category share it: items join in tool order, counts add up, sub-filters union', () => {
  const merged = mergeToolPalettes([
    section('regions', 30, ['new-region', 'r1'], { count: 1, subFilters: ['Tools', 'Regions'] }),
    section('regions', 30, ['new-place', 'p1', 'p2'], { count: 2, subFilters: ['Tools', 'Places'] })
  ])
  assert.equal(merged.length, 1)
  assert.deepEqual(merged[0].items.map((i) => i.id), ['new-region', 'r1', 'new-place', 'p1', 'p2'])
  assert.equal(merged[0].category.count, 3)
  assert.deepEqual(merged[0].category.subFilters, ['Tools', 'Regions', 'Places'])
})

test('categories come out in catalog order, not tool order', () => {
  const merged = mergeToolPalettes([section('regions', 30, []), section('props', 20, []), section('npcs', 10, []), section('triggers', 50, [])])
  assert.deepEqual(merged.map((s) => s.category.id), ['npcs', 'props', 'regions', 'triggers'])
})

test('a category with no counts keeps no count', () => {
  const merged = mergeToolPalettes([section('triggers', 50, ['add']), section('triggers', 50, ['link'])])
  assert.equal(merged[0].category.count, undefined)
  assert.equal(merged[0].category.subFilters, undefined)
})
