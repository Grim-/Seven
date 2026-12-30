import assert from 'node:assert/strict'
import type { Catalog, ComponentDef } from '../../src/shared/game/core'
import './viteGlob'

// Loaded after the glob hook: the game pieces load their folders.
await import('../../src/shared/game/components')
const { createComponent, GameEntity } = await import('../../src/shared/game/core')

/** Makes started entities from their pieces. A piece the entity does not take fails the test, so none passes without it. */
export const thingsIn = (cat: Catalog) => (name: string, defs: ComponentDef[]): InstanceType<typeof GameEntity> => {
  const entity = new GameEntity(name, { kind: 'character_template', id: '' }, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    assert.ok(made, `could not build ${def.type}`)
    assert.ok(entity.add(made), `${name} does not take ${def.type}: ${made.canApply(entity)}`)
    assert.equal(made.comps.length, (def.comps as unknown[] | undefined)?.length ?? made.comps.length, `${def.type} did not take all it was given`)
  }
  entity.start()
  return entity
}

/** An entity's own list of traits, holding these. */
export const traits = (...held: ComponentDef[]): ComponentDef => ({ type: 'traits', comps: held })
