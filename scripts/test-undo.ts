import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef } from '../src/shared/game/core'
import type { ActionEvent } from '../src/shared/game/components/Action'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces and defs load their folders.
const { Body, ActionPiece } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { TRAIT_TEMPLATES } = await import('../src/shared/game/templateKinds')
const { isReversible } = await import('../src/shared/game/interfaces')
type GameEntity = InstanceType<typeof GameEntity>

const cat: Catalog = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

function thing(name: string, defs: ComponentDef[]): GameEntity {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    assert.ok(made, `could not build ${def.type}`)
    entity.add(made)
  }
  entity.start()
  return entity
}

interface Run {
  lines: string[]
  sent: { kind: string; data: Record<string, unknown> }[]
}

/** Runs one effect piece on a target, the way a use would, and keeps what it said and sent. */
function run(def: ComponentDef, target: GameEntity): Run {
  const piece = createComponent(def)
  assert.ok(piece instanceof ActionPiece, `${def.type} is an effect`)
  const out: Run = { lines: [], sent: [] }
  const event = {
    user: target,
    target,
    at: null,
    distance: 0,
    chainDepth: 0,
    action: { id: 'test', uses: 0 },
    view: (e: { kind: string; data: Record<string, unknown> }) => void out.sent.push(e),
    collect: (r: { line: string }) => void out.lines.push(r.line)
  } as unknown as ActionEvent
  piece.handle(event)
  return out
}

const hit = (type: string) => ({ type, cause: 'test', source: null })

describe('Undo', () => {
  it('revives a dead goblin and repairs a broken door through the same restore', () => {
    const goblin = thing('goblin', [{ type: 'body', stat: 'health', base: { health: 10 } }])
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 20 }, downFlag: 'broken' }])
    goblin.comp(Body)!.damage(99, hit('slashing'))
    door.comp(Body)!.damage(99, hit('bludgeoning'))
    run({ type: 'action.revive', fraction: 0.5 }, goblin)
    const repaired = run({ type: 'action.repair', fraction: 1 }, door)
    assert.equal(goblin.comp(Body)!.isDead, false)
    assert.equal(goblin.comp(Body)!.get(), 5)
    assert.equal(door.comp(Body)!.get(), 20)
    assert.deepEqual(repaired.lines, ['door is repaired.'])
  })

  it('will not bring back what its body says cannot come back', () => {
    const vase = thing('vase', [{ type: 'body', stat: 'health', base: { health: 3 }, revivable: false }])
    vase.comp(Body)!.damage(9, hit('bludgeoning'))
    const tried = run({ type: 'action.repair', fraction: 1 }, vase)
    assert.equal(vase.comp(Body)!.isDead, true)
    assert.deepEqual(tried.lines, ['vase is beyond repair.'])
  })

  it('heals anything that can mend, and not the fallen', () => {
    const hero = thing('hero', [{ type: 'body', stat: 'health', base: { health: 20 } }])
    hero.comp(Body)!.damage(8, hit('slashing'))
    run({ type: 'action.heal', amount: '5' }, hero)
    assert.equal(hero.comp(Body)!.get(), 17)
    hero.comp(Body)!.damage(99, hit('slashing'))
    const tried = run({ type: 'action.heal', amount: '5' }, hero)
    assert.equal(hero.comp(Body)!.get(), 0)
    assert.deepEqual(tried.lines, ['hero is down and cannot be healed.'])
  })

  it('cleanses burned through the Flammable trait\'s own undo', () => {
    const trait = cat.template(TRAIT_TEMPLATES, 'flammable')
    assert.ok(trait)
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 30 } }, trait])
    const listed = door.all(isReversible).flatMap((r) => r.reversals())
    assert.deepEqual(listed.map((r) => [r.label, r.reason]), [['burned', 'Set by Flammable']])
    const done = run({ type: 'action.cleanse' }, door)
    assert.deepEqual(done.sent.map((e) => [e.kind, e.data.flag, e.data.value, e.data.scope]), [['set_flag', 'burned', '', 'own']])
  })

  it('cleanses only the named state', () => {
    const trait = cat.template(TRAIT_TEMPLATES, 'flammable')
    assert.ok(trait)
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 30 } }, trait])
    const none = run({ type: 'action.cleanse', state: 'frozen' }, door)
    assert.equal(none.sent.length, 0)
    assert.deepEqual(none.lines, ['door has frozen to cleanse.'])
  })

  it('does not count effects aimed at someone else as its holder\'s to undo', () => {
    const thorns = thing('bush', [{ type: 'trait', id: 'thorns', label: 'Thorns', comps: [{ type: 'reaction', signal: 'OnHurt', target: 'source', comps: [{ type: 'world.setFlag', on: 'OnUse', flag: 'scratched', value: 'true', scope: 'own' }] }] }])
    assert.deepEqual(thorns.all(isReversible).flatMap((r) => r.reversals()), [])
  })
})
