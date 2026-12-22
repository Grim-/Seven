import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Catalog, ComponentDef, PerformContext } from '../src/shared/game/core'
import type { ActionEvent } from '../src/shared/game/components/Action'
import type { GameSave } from '../src/shared/game/save'
import type { MapData } from '../src/shared/maps'
import './support/viteGlob'

// Loaded after the glob hook: the game pieces, defs and signals load their folders.
const { ActionPiece, Body, Container, Inventory, Lockable, resetPieces } = await import('../src/shared/game/components')
const { createComponent, GameEntity } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs, ITEM_TEMPLATES } = await import('../src/shared/game/defs')
const { isInvertible } = await import('../src/shared/game/interfaces')
const { isBeingMapObject } = await import('../src/shared/maps')
const { moveObjectState, objectStateClean } = await import('../src/engine/conversions/trees/objectState')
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

const hero = (...items: string[]): GameEntity => {
  const h = thing('hero', [{ type: 'body', stat: 'health', base: { health: 20 } }, { type: 'inventory', slots: 10 }])
  for (const id of items) h.comp(Inventory)!.give({ ...cat.template(ITEM_TEMPLATES, id)!, id })
  return h
}

/** A context whose dice always land on `face`, recording the flags set. */
function ctxFor(actor: GameEntity, args: Record<string, unknown>, face: number, flags: Record<string, boolean> = {}): PerformContext {
  return { actor, args, rollDie: (sides) => Math.min(face, sides), rollLoot: (table) => (table === 'chest_loot' ? { gold: 7, items: [{ itemId: 'shortbow', quantity: 1 }] } : null), setFlag: (k, v) => void (flags[k] = v) }
}

const lockDef = (more: Record<string, unknown> = {}): ComponentDef => ({ type: 'lockable', dc: 15, keyItemId: 'shortsword', ...more })

describe('Lockable performs its verbs', () => {
  it('picks on a good roll, slips on a bad one, and sets its unlocked flag', () => {
    const chest = thing('chest', [lockDef()])
    const flags: Record<string, boolean> = {}
    const slipped = chest.perform('unlock', ctxFor(hero(), { method: 'pick' }, 1, flags))!
    assert.equal(slipped.ok, false)
    assert.equal(chest.comp(Lockable)!.isLocked(), true)
    const picked = chest.perform('unlock', ctxFor(hero(), { method: 'pick' }, 20, flags))!
    assert.equal(picked.ok, true)
    assert.equal(chest.comp(Lockable)!.isLocked(), false)
    assert.deepEqual(flags, { unlocked: true })
  })

  it('opens with the matching key, spending one only when told to', () => {
    const chest = thing('chest', [lockDef({ consumeKey: true })])
    const holder = hero('shortsword')
    assert.equal(chest.perform('unlock', ctxFor(hero(), { method: 'key' }, 20))!.ok, false)
    assert.equal(chest.perform('unlock', ctxFor(holder, { method: 'key' }, 1))!.ok, true)
    assert.equal(holder.comp(Inventory)!.items.length, 0)
  })

  it('cannot be forced when reinforced', () => {
    const vault = thing('vault', [lockDef({ breakable: false })])
    const forced = vault.perform('unlock', ctxFor(hero(), { method: 'force' }, 20))!
    assert.equal(forced.ok, false)
    assert.match(forced.message, /too reinforced/)
  })

  it('locks again, and keeps whether it is locked through a save', () => {
    const chest = thing('chest', [lockDef({ keyItemId: '' })])
    chest.perform('unlock', ctxFor(hero(), { method: 'pick' }, 20))
    const reloaded = GameEntity.fromRecord(chest.toRecord(), cat)
    assert.equal(reloaded.comp(Lockable)!.isLocked(), false)
    assert.equal(reloaded.perform('lock', ctxFor(hero(), {}, 1))!.ok, true)
    assert.equal(reloaded.comp(Lockable)!.isLocked(), true)
  })
})

describe('Container holds real things', () => {
  const chestDefs = (): ComponentDef[] => [lockDef({ keyItemId: '' }), { type: 'container', staticItems: ['healing_draught'], lootTableId: 'chest_loot', gold: 3, openedFlag: 'opened' }]

  it('stays shut while its lock is locked', () => {
    const chest = thing('chest', chestDefs())
    const tried = chest.perform('take_all', ctxFor(hero(), {}, 1))!
    assert.equal(tried.ok, false)
    assert.equal(chest.comp(Container)!.items.length, 0)
  })

  it('fills once on first opening, then items and gold move as real items', () => {
    const chest = thing('chest', chestDefs())
    const looter = hero()
    const flags: Record<string, boolean> = {}
    chest.perform('unlock', ctxFor(looter, { method: 'pick' }, 20))
    assert.equal(chest.perform('open', ctxFor(looter, {}, 1, flags))!.ok, true)
    const box = chest.comp(Container)!
    assert.deepEqual(box.items.map((i) => i.id).sort(), ['healing_draught', 'shortbow'])
    assert.equal(box.gold, 10)
    assert.equal(flags.opened, true)
    chest.perform('open', ctxFor(looter, {}, 1))
    assert.equal(box.items.length, 2)
    const bow = box.items.find((i) => i.id === 'shortbow')!
    assert.equal(chest.perform('take', ctxFor(looter, { itemUid: bow.uid }, 1))!.ok, true)
    assert.equal(looter.comp(Inventory)!.items.find((i) => i.id === 'shortbow')?.uid, bow.uid)
    chest.perform('take_all', ctxFor(looter, {}, 1))
    assert.equal(box.items.length, 0)
    assert.equal(looter.comp(Inventory)!.gold, 10)
    assert.equal(chest.perform('put', ctxFor(looter, { itemUid: bow.uid }, 1))!.ok, true)
    const reloaded = GameEntity.fromRecord(chest.toRecord(), cat).comp(Container)!
    assert.deepEqual([reloaded.filled, reloaded.items.map((i) => i.id)], [true, ['shortbow']])
  })

  it('lets a fallen character be looted, and not a living one', () => {
    const goblin = thing('goblin', [{ type: 'body', stat: 'health', base: { health: 5 } }, { type: 'inventory', slots: 5 }])
    goblin.comp(Inventory)!.changeGold(4)
    const looter = hero()
    assert.match(goblin.perform('take_gold', ctxFor(looter, {}, 1))!.message, /still alive/)
    goblin.comp(Body)!.set(0)
    goblin.comp(Body)!.kill('test')
    assert.equal(goblin.perform('take_gold', ctxFor(looter, {}, 1))!.ok, true)
    assert.equal(looter.comp(Inventory)!.gold, 4)
  })
})

describe('Placed objects', () => {
  it('spawn as beings when one of their pieces makes them act on their own', () => {
    assert.equal(isBeingMapObject({ comps: [{ type: 'locomotion' }] }), true)
    assert.equal(isBeingMapObject({ comps: [{ type: 'container' }, { type: 'lockable' }] }), false)
  })

  it('move the save\'s old object records into their lock and container', () => {
    const map = { id: 'yard', layers: [{ kind: 'object', id: 'chest', name: 'Chest', comps: [lockDef(), { type: 'container' }] }] } as unknown as MapData
    const potion = createComponent({ ...cat.template(ITEM_TEMPLATES, 'healing_draught')!, type: 'item', id: 'healing_draught' })!.toJSON()
    const raw = { objects: { yard: { chest: { locked: false, gold: 9, items: [potion], initialized: true, looted: false } } } }
    const moved = moveObjectState({ placed: {} } as unknown as GameSave, raw, (id) => (id === 'yard' ? map : null), cat)
    assert.equal(moved.count, 1)
    const chest = GameEntity.fromRecord(moved.save.placed['placed:yard:chest'], cat)
    assert.equal(chest.comp(Lockable)!.isLocked(), false)
    const box = chest.comp(Container)!
    assert.deepEqual([box.filled, box.gold, box.items.map((i) => i.id)], [true, 9, ['healing_draught']])
    assert.equal(objectStateClean({}), true)
    assert.equal(objectStateClean(raw), false)
  })
})

describe('Pieces given and taken by effects', () => {
  /** Runs one effect piece on a target, the way a use would, and keeps what it said. */
  function run(def: ComponentDef, target: GameEntity): string[] {
    const piece = createComponent(def)
    assert.ok(piece instanceof ActionPiece, `${def.type} is an effect`)
    const lines: string[] = []
    const event = { user: target, target, at: null, distance: 0, chainDepth: 0, action: { id: 'spell', uses: 0 }, collect: (r: { line: string }) => void lines.push(r.line) } as unknown as ActionEvent
    piece.handle(event)
    return lines
  }
  const talks = (e: GameEntity): boolean => e.comps.some((c) => c.affordances().some((v) => v.id === 'talk'))
  const mind: ComponentDef = { type: 'mind', persona: 'old_oak' }

  it('a spell gives a door a mind, once, and takes it away', () => {
    const door = thing('door', [{ type: 'body', stat: 'health', base: { health: 20 } }])
    assert.equal(talks(door), false)
    assert.match(run({ type: 'action.grantPiece', pieces: [mind] }, door).join(' '), /gains Mind/)
    assert.equal(talks(door), true)
    assert.match(run({ type: 'action.grantPiece', pieces: [mind] }, door).join(' '), /already has a mind/)
    assert.equal(door.comps.filter((c) => c.type === 'mind').length, 1)
    const reloaded = GameEntity.fromRecord(door.toRecord(), cat)
    assert.equal(talks(reloaded), true)
    run({ type: 'action.removePiece', pieces: [{ type: 'mind' }] }, reloaded)
    assert.equal(talks(reloaded), false)
  })

  it('knows that taking the pieces back undoes the gift', () => {
    const gift = createComponent({ type: 'action.grantPiece', pieces: [mind] })
    assert.ok(isInvertible(gift))
    assert.deepEqual(gift.inverse()?.undo, { type: 'action.removePiece', pieces: [{ type: 'mind' }] })
  })
})

describe('Resetting asks each piece', () => {
  it('puts a looted, broken, unlocked chest back as it started', () => {
    const chest = thing('chest', [{ type: 'body', stat: 'health', base: { health: 20 } }, lockDef({ keyItemId: '' }), { type: 'container', staticItems: ['healing_draught'] }])
    const looter = hero()
    chest.perform('unlock', ctxFor(looter, { method: 'pick' }, 20))
    chest.perform('take_all', ctxFor(looter, {}, 1))
    chest.comp(Body)!.set(0)
    chest.comp(Body)!.kill('test')
    const { reset, kept } = resetPieces(chest)
    assert.deepEqual([reset.sort(), kept], [['Body', 'Container', 'Lockable'].sort(), []])
    assert.deepEqual([chest.comp(Body)!.isDead, chest.comp(Body)!.get(), chest.comp(Lockable)!.isLocked(), chest.comp(Container)!.filled], [false, 20, true, false])
  })

  it('names pieces that hold state but cannot be reset', () => {
    const goblin = thing('goblin', [{ type: 'inventory', slots: 5 }])
    goblin.comp(Inventory)!.changeGold(3)
    assert.deepEqual(resetPieces(goblin).kept, ['Inventory'])
  })
})
