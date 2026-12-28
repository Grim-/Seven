import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
const { cleanComponents, createComponent, affordancesOf } = await import('../src/shared/game/core')
const { movedObjectBoard, convertObjectLayers, convertStoredObjects, BOARD_PIECE } = await import('../src/engine/conversions/trees/objectBoards')

const inline = { id: 'b', title: 'Lever', nodes: [{ id: 'n', kind: 'narration' }], edges: [] }

describe('object boards conversion', () => {
  it('moves a linked storyboard and its inputs into a board piece, and drops the link', () => {
    const out = movedObjectBoard({ name: 'Lever', storyboardId: 'pull', subInputs: { door: 'gate' }, entry: 'lore:lever', comps: [{ type: 'lockable' }] })
    assert.deepEqual(out, { name: 'Lever', comps: [{ type: 'lockable' }, { type: BOARD_PIECE, storyboardId: 'pull', subInputs: { door: 'gate' } }] })
  })

  it('moves an inline board when no saved one is named', () => {
    const out = movedObjectBoard({ name: 'Lever', graph: inline })
    assert.deepEqual(out.comps, [{ type: BOARD_PIECE, storyboardId: '', graph: inline }])
  })

  it('drops empty bindings without adding a piece', () => {
    assert.deepEqual(movedObjectBoard({ name: 'Rock', storyboardId: '', graph: { nodes: [] }, entry: null }), { name: 'Rock' })
  })

  it('finds object layers inside groups and leaves other layers alone', () => {
    const map = { layers: [{ kind: 'tiles' }, { kind: 'group', layers: [{ kind: 'object', name: 'Door', storyboardId: 'open' }] }] }
    const r = convertObjectLayers(map)
    assert.equal(r.count, 1)
    assert.deepEqual(r.value, { layers: [{ kind: 'tiles' }, { kind: 'group', layers: [{ kind: 'object', name: 'Door', comps: [{ type: BOARD_PIECE, storyboardId: 'open' }] }] }] })
    assert.equal(convertObjectLayers(r.value).count, 0)
  })

  it('converts the stored object library', () => {
    const r = convertStoredObjects([{ name: 'A', entry: 'x:y' }, { name: 'B' }])
    assert.equal(r.count, 1)
    assert.deepEqual(r.value, [{ name: 'A' }, { name: 'B' }])
  })
})

describe('Run Board piece', () => {
  it('keeps its inputs and inline board when cleaned', () => {
    const [def] = cleanComponents([{ type: BOARD_PIECE, storyboardId: '', subInputs: { door: 'gate', n: 3 }, graph: inline }])
    assert.deepEqual(def.subInputs, { door: 'gate' })
    assert.deepEqual(def.graph, inline)
  })

  it('offers its verb only with a board, under its own name, keyed for old storyboard points', () => {
    const none = createComponent({ type: BOARD_PIECE })!
    assert.equal(affordancesOf([none]).length, 0)
    const board = createComponent({ type: BOARD_PIECE, storyboardId: 'pull', verb: 'Pull {name}' })!
    const [{ verb }] = affordancesOf([board])
    assert.equal(verb.label, 'Pull {name}')
    assert.equal(verb.key, 'storyboard')
    assert.equal(affordancesOf([createComponent({ type: BOARD_PIECE, graph: inline })!]).length, 1)
  })
})
