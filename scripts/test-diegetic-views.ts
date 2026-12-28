import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'
import type { Catalog } from '../src/shared/game/core/catalog'

await import('../src/shared/game/components')
await import('../src/shared/game/mapObjectRecipes')
const { GameEntity, createComponent } = await import('../src/shared/game/core')
const { isProvidesViews } = await import('../src/shared/game/interfaces')
const { objectLayerFrom } = await import('../src/shared/game/mapObjects')
const { whatYouAre } = await import('../src/shared/game/whatYouAre')
const { mapObjectRecipeRegistry } = await import('../src/shared/extensions/mapObjects/recipes')
const { Inventory, Item } = await import('../src/shared/game/components/Inventory')
const {
  openPieceView,
  pieceViewRegistry,
  useDiegeticViews,
  viewPresentationRegistry
} = await import('../src/renderer/src/components/play/pieceViews')
const { offeredVerbs, runnableVerbs, heldVerbs } = await import('../src/renderer/src/components/play/verbs/registry')
const { usePlayMode } = await import('../src/renderer/src/components/play/state/playModeStore')
const { usePlayWindows } = await import('../src/renderer/src/components/play/screens/playWindowsStore')
const { registerGameScreen } = await import('../src/renderer/src/components/play/screens/registry')

registerGameScreen({ id: 'world_map', label: 'Map', key: 'n', icon: null, order: 55, defaultSize: { w: 640, h: 520 }, Screen: () => null })
registerGameScreen({ id: 'sending_stone', label: 'Communicator', key: 'm', icon: null, order: 50, defaultSize: { w: 420, h: 560 }, Screen: () => null })

const stubCatalog = {
  stat: () => null,
  stats: () => [],
  damageType: () => null,
  collisionType: () => null,
  collisionTypes: () => [],
  terrainType: () => null,
  terrainTypes: () => [],
  formula: () => null,
  ruleset: () => null,
  time: () => null,
  times: () => [],
  check: () => null,
  checks: () => [],
  slot: () => null,
  slots: () => [],
  template: () => null,
  entity: () => null
} as Catalog

function buildEntityFromRecipe(recipeId: string) {
  const built = mapObjectRecipeRegistry.get(recipeId)!.build()
  const placed = objectLayerFrom(built, { x: 64, y: 96 })
  const entity = new GameEntity(placed.id, { kind: 'map_object', id: built.id }, placed.name, stubCatalog)
  entity.description = placed.description ?? ''
  entity.image = placed.image
  for (const def of placed.comps ?? []) {
    const comp = createComponent(def)
    assert.ok(comp)
    assert.equal(entity.add(comp), true)
  }
  return { built, placed, entity }
}

describe('ProvidesViews on pieces and on Map Objects without pieces', () => {
  it('registers all built-in piece view kinds and presentations in Play', () => {
    assert.deepEqual(
      pieceViewRegistry.list().map((v) => v.id).sort(),
      ['command_table', 'communicator', 'container', 'lore_folio', 'rest', 'shop', 'world_map']
    )
    assert.deepEqual(
      viewPresentationRegistry.list().map((p) => p.id).sort(),
      ['overlay', 'stage', 'window']
    )
  })

  it('a piece-less Map Object with a description provides its own LoreFolioView through GameEntity', () => {
    const { placed, entity } = buildEntityFromRecipe('lore_plaque')
    assert.equal(entity.comps.length, 0)
    assert.ok(placed.description && placed.description.length > 0)
    assert.equal(isProvidesViews(entity), true)

    const views = entity.views()
    assert.equal(views.length, 1)
    assert.equal(views[0].kind, 'lore_folio')

    const verbs = runnableVerbs(entity, { world: 'w1', mapId: 'm1', character: 'hero', object: placed })
    assert.equal(verbs.length, 1)
    assert.equal(verbs[0].label, 'Examine Inscribed Plaque')

    usePlayMode.getState().closeLorePlate()
    verbs[0].run()
    const plate = usePlayMode.getState().lorePlate
    assert.ok(plate)
    assert.equal(plate.title, 'Inscribed Plaque')
    assert.equal(plate.markdown, placed.description)

    // Round-trip through EntityRecord preserves description & piece-less view
    const restored = GameEntity.fromRecord(entity.toRecord(), stubCatalog)
    assert.equal(restored.views()[0]?.kind, 'lore_folio')
  })

  it('a blank Map Object with no description and no pieces offers zero views', () => {
    const { entity } = buildEntityFromRecipe('bridge')
    assert.equal(entity.comps.length, 0)
    assert.deepEqual(entity.views(), [])
    assert.deepEqual(offeredVerbs(entity, entity.name), [])
  })

  it('WorldMap and Sending Stone recipes open their diegetic windows directly from the placed Map Object', () => {
    usePlayWindows.getState().closeAll()

    const mapObj = buildEntityFromRecipe('world_map')
    const mapVerbs = runnableVerbs(mapObj.entity, { world: 'w1', mapId: 'keep_hall', character: 'hero', object: mapObj.placed })
    // Primary verb is Read World Map (rank 40), ahead of Examine World Map (rank 85)
    assert.deepEqual(mapVerbs.map((v) => v.label), ['Read World Map', 'Examine World Map'])
    mapVerbs[0].run()
    assert.ok(usePlayWindows.getState().openIds.includes('world_map'))
    const activeMap = useDiegeticViews.getState().activeByScreen['world_map']
    assert.ok(activeMap)
    assert.equal(activeMap.view.kind, 'world_map')
    assert.equal(activeMap.where.kind, 'object')
    if (activeMap.where.kind === 'object') {
      assert.equal(activeMap.where.mapId, 'keep_hall')
      assert.equal(activeMap.where.object.id, mapObj.placed.id)
    }

    const stoneObj = buildEntityFromRecipe('sending_stone')
    const stoneVerbs = runnableVerbs(stoneObj.entity, { world: 'w1', mapId: 'tower', character: 'hero', object: stoneObj.placed })
    assert.deepEqual(stoneVerbs.map((v) => v.label), ['Use Sending Stone', 'Examine Sending Stone'])
    stoneVerbs[0].run()
    assert.ok(usePlayWindows.getState().openIds.includes('sending_stone'))
    const activeStone = useDiegeticViews.getState().activeByScreen['sending_stone']
    assert.ok(activeStone)
    assert.equal(activeStone.view.kind, 'communicator')
  })

  it('the same Communicator and Rest pieces open their views from carried Items, enforcing Device.usable()', () => {
    const hero = new GameEntity('hero', { kind: 'character_template', id: 'hero' }, 'Hero', stubCatalog)
    const bag = new Inventory({})
    assert.equal(hero.add(bag), true)

    const ring = new Item({ id: 'ring_of_sending', label: 'Ring of Sending' })
    const comm = createComponent({ type: 'communicator', deviceTitle: 'Ring of Sending', requiresEquipped: true })!
    assert.equal(ring.add(comm), true)
    assert.equal(bag.add(ring), true)

    assert.equal(isProvidesViews(comm), true)
    const [ringView] = (comm as unknown as { views: () => ReturnType<typeof hero.views> }).views()
    // Carried in pack while requiresEquipped=true -> check() explains why it cannot open
    assert.equal(ringView.check(), 'Must be equipped to use.')

    // Portable camp kit on an item opens the exact same 'rest' view kind as a placed Campfire or Inn Bed
    const campKit = new Item({ id: 'camp_kit', label: 'Bedroll' })
    const campComp = createComponent({ type: 'camp_site', label: 'Field Bedroll', safeForRest: false })!
    assert.equal(campKit.add(campComp), true)
    const held = heldVerbs(campKit.comps, { name: 'Bedroll', body: 'hero', sheet: 'hero' })
    assert.equal(held[0]?.label, 'Rest at Bedroll')
    usePlayMode.getState().closeRestModal()
    held[0].run()
    assert.equal(usePlayMode.getState().restModal?.label, 'Field Bedroll')
    assert.equal(usePlayMode.getState().restModal?.safe, false)

    // Inn Bed (RestPoint) provides the same 'rest' view kind
    const bed = buildEntityFromRecipe('rest_bed')
    assert.equal(bed.entity.views()[0]?.kind, 'rest')
  })

  it('Locked Door stops offering a container/lock view once unlocked, while Chest keeps its container view', () => {
    const door = buildEntityFromRecipe('locked_door')
    assert.equal(door.entity.views().length, 1)
    assert.equal(door.entity.views()[0].kind, 'container')

    // Door unlocks itself
    const res = door.entity.perform('unlock', {
      actor: door.entity,
      args: {},
      rollDie: () => 20,
      rollLoot: () => null,
      setFlag: () => undefined
    })
    assert.equal(res?.ok, true)
    assert.deepEqual(door.entity.views(), [])

    // Chest still offers its Container view whether locked or unlocked
    const chest = buildEntityFromRecipe('chest')
    assert.equal(chest.entity.views().length, 1)
    assert.equal(chest.entity.views()[0].kind, 'container')
  })

  it('whatYouAre describes views offered by both the entity itself and its pieces for agents', () => {
    const stone = buildEntityFromRecipe('sending_stone')
    const mind = createComponent({ type: 'mind' })!
    stone.entity.add(mind)
    const text = whatYouAre(stone.entity, { sort: 'a map object' })
    assert.ok(text.includes('Examine Sending Stone'), text)
    assert.ok(text.includes('Use Sending Stone'), text)
  })

  it('openPieceView safely handles an unregistered view kind without throwing or rendering blank', () => {
    const customEntity = new GameEntity('odd', { kind: 'map_object', id: 'odd' }, 'Odd Relic', stubCatalog)
    customEntity.description = 'Strange markings.'
    const [folio] = customEntity.views()
    // Calling openPieceView with a synthetic unregistered kind never throws
    const fakeView = Object.assign(Object.create(Object.getPrototypeOf(folio)), folio, { kind: 'unregistered_future_view' })
    assert.doesNotThrow(() => openPieceView(fakeView, { kind: 'held', name: 'Odd Relic', body: 'odd' }))
  })
})
