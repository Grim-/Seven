import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'

await import('../src/shared/mapGen')
await import('../src/shared/game/logicBoards/ports')
const { graphTypeRegistry, partHint, mapChannelIds } = await import('../src/shared/graphTypes')

test('every fixed part of every type says what it is, not just its name', () => {
  for (const def of graphTypeRegistry.list()) {
    const parts = [...(def.parts ?? []), ...(def.reductions ?? []), ...(def.unfolds?.map((u) => u.id) ?? [])]
    for (const part of parts) {
      const hint = def.partHints?.[part]
      assert.ok(hint, `${def.id}.${part} has no hint`)
      assert.notEqual(hint.toLowerCase(), part.toLowerCase(), `${def.id}.${part} only repeats its name`)
    }
  }
})

test("a Map's channels and fixed parts each say what they hold", () => {
  for (const part of [...mapChannelIds(null), 'tiles', 'biome']) {
    const hint = partHint('map', part)
    assert.notEqual(hint.toLowerCase(), part.toLowerCase())
    assert.ok(hint.length > part.length + 8, `map.${part}: “${hint}”`)
  }
  assert.match(partHint('map', 'land'), /land rather than water/)
})
