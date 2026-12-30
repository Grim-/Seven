import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
const { conditionLeafMetas, defaultCondition } = await import('../src/shared/game/rules/conditions')
const { conditionFields, test } = await import('../src/shared/game/core')
const { convertConditionGroups } = await import('../src/engine/conversions/trees/conditionGroups')

const flag = (key: string) => ({ type: 'storyFlag', key })
const ctx = (flags: Record<string, unknown>) => ({ self: {} as never, payload: {}, seed: 's', stat: () => 0, flags })

describe('condition groups', () => {
  it('All, Any and Not read the conditions the editor saves', () => {
    const on = ctx({ a: true })
    assert.equal(test({ type: 'all', conditions: [flag('a'), flag('b')] }, on), false)
    assert.equal(test({ type: 'any', conditions: [flag('a'), flag('b')] }, on), true)
    assert.equal(test({ type: 'not', condition: flag('b') }, on), true)
    assert.equal(test({ type: 'not', condition: flag('a') }, on), false)
  })

  it('moves old of groups, nested too, and leaves the rest alone', () => {
    const r = convertConditionGroups({ conditions: [{ type: 'not', of: { type: 'any', of: [flag('x')] } }, flag('y')] })
    assert.equal(r.count, 2)
    assert.deepEqual(r.value, { conditions: [{ type: 'not', condition: { type: 'any', conditions: [flag('x')] } }, flag('y')] })
    assert.equal(convertConditionGroups(r.value).count, 0)
  })

  it('keeps a group that already has the new key', () => {
    const r = convertConditionGroups({ type: 'all', of: [flag('old')], conditions: [flag('new')] })
    assert.deepEqual(r.value, { type: 'all', conditions: [flag('new')] })
  })
})

describe('condition fields', () => {
  it('built-in conditions name the entries they refer to', () => {
    assert.equal(conditionFields('hasItem').id.templateKind, 'game_item')
    assert.equal(conditionFields('hasBuff').id.templateKind, 'game_buff')
    assert.equal(conditionFields('class').id.templateKind, 'game_class')
    assert.equal(conditionFields('trait').id.templateKind, 'game_trait')
    assert.equal(conditionFields('stat').stat.templateKind, 'stat')
  })

  it('every condition says all its fields, and a limit left empty limits nothing', () => {
    for (const { kind } of conditionLeafMetas()) {
      const { type: _type, ...start } = defaultCondition(kind)
      for (const key of Object.keys(start)) assert.ok(key in conditionFields(kind), `${kind}.${key}`)
    }
    const stat = { ...ctx({}), stat: () => 12 }
    assert.equal(test({ type: 'stat', stat: 'str', min: 12 }, stat), true)
    assert.equal(test({ type: 'stat', stat: 'str', max: 11 }, stat), false)
  })
})
