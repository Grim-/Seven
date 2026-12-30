import test from 'node:test'
import assert from 'node:assert/strict'
import { buildThemeSearchIndex, filterThemeSearch, matchesSectionQuery } from '../src/renderer/src/components/themes/editor/searchIndex'

test('buildThemeSearchIndex covers all tabs and new surfaces', () => {
  const items = buildThemeSearchIndex()
  const tabs = new Set(items.map((i) => i.tab))
  assert.ok(tabs.has('inspect'))
  assert.ok(tabs.has('palette'))
  assert.ok(tabs.has('type'))
  assert.ok(tabs.has('chrome'))
  assert.ok(tabs.has('scene'))
  assert.ok(items.some((i) => i.surfaceId === 'slate'))
  assert.ok(items.some((i) => i.surfaceId === 'breadcrumb'))
  assert.ok(items.some((i) => i.surfaceId === 'chat-field'))
  assert.ok(items.some((i) => i.surfaceId === 'field'))
  assert.ok(items.some((i) => i.id === 'type:body' && i.tab === 'type'))
  assert.ok(items.some((i) => i.id === 'type:input' && i.tab === 'type'))
  assert.ok(items.length > 30)
})

test('filterThemeSearch matches multi-token queries across labels, sections, and keywords', () => {
  const items = buildThemeSearchIndex()
  assert.equal(filterThemeSearch(items, '').length, 0)
  assert.equal(filterThemeSearch(items, '   ').length, 0)

  const blurMatches = filterThemeSearch(items, 'blur')
  assert.ok(blurMatches.some((m) => m.id === 'chrome:surfaces'))

  const labelFontMatches = filterThemeSearch(items, 'labels font')
  assert.ok(labelFontMatches.some((m) => m.id === 'font:label'))

  const tintMatches = filterThemeSearch(items, 'purple tint')
  assert.ok(tintMatches.some((m) => m.tab === 'palette' && m.section === 'Tints'))

  const soundMatches = filterThemeSearch(items, 'music')
  assert.ok(soundMatches.some((m) => m.id === 'audio:music' && m.tab === 'scene'))
})

test('matchesSectionQuery matches when empty or when all query tokens exist', () => {
  assert.equal(matchesSectionQuery(undefined, 'anything'), true)
  assert.equal(matchesSectionQuery('  ', 'anything'), true)
  assert.equal(matchesSectionQuery('blur frost', 'surfaces blur frost solid'), true)
  assert.equal(matchesSectionQuery('blur neon', 'surfaces blur frost solid'), false)
})
