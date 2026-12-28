import '@shared/game/logicBoards/recipes'
import '@shared/game/storyboards/recipes'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import { CRUCIBLE_ARENA_RECIPES } from '@shared/game/crucibleSpire'
import { cleanTrigger } from '@shared/game/triggers'
import {
  type MapSpawnPoint
} from '@shared/maps'
import { cleanWorldNpc } from '@shared/worldNpcs'
import type { WorldMeta } from '@shared/world'
import { outlineEdit } from '@shared/mapLayers'
import { changeMapSpace, completeMapLayer } from '@shared/mapLayers/completeMap'
import { maps } from '../../maps/store'
import { applyMapGraph } from '../../mapGraphs/applyGraph'
import { defaultCharacterGameRecord } from '../defaultGame'
import { npcs } from '../npcs'
import { worlds } from '../store'
import { addWorldMap } from '../worldMaps'
import { storyboards } from '../storyboards'

const CELL = 32
const FLOOR_RECIPE_ID = 'crucible_tower_floor'
const REST_RECIPE_ID = 'sanctuary_rest_hearth'
const SHOP_RECIPE_ID = 'quartermaster_shop'
const WELCOME_RECIPE_ID = 'crucible_spire_welcome'

/**
 * Creates a complete, 100% data-driven Proof-of-Concept World:
 * "The Crucible Spire" — a 100-Floor Battle Tower & Tournament Arena assembled purely from
 * Seven's real reusable `.maprecipe`, `.logicrecipe`, `.storyrecipe`, ECS (`camp_site`, `world.longRest`, `world.openShop`), and NPC primitives.
 */
export async function createCrucibleSpireWorld(customName?: string): Promise<WorldMeta> {
  const title = customName?.trim() || 'The Crucible Spire'
  const world = worlds.create(title)

  worlds.setTags(world.id, ['Battle Tower', 'Tournament', '100 Floors', 'POC'])
  worlds.setLaunch(world.id, {
    premise:
      'You stand in the Sanctuary Hall at the base of the Crucible Spire. Quartermaster Vex tends the armory, the Hearthfire offers full restoration, and Herald Kael waits beside the Ascension Gate to launch your next trial.',
    incitingIncident:
      'Climb Floors 1–100 through procedurally generated Arenas with live spectators. Rest and trade at Sanctuary Stop-Offs every 5 floors; face named Champion Bosses every 10 floors.',
    tone: 'High-stakes anime battle tower & tournament spectacle'
  })
  worlds.setFlags(world.id, {
    spire_floor: 1,
    spire_best_floor: 0,
    spire_streak: 0
  })

  // 1. Generate the Sanctuary Hall Hub Map using the Colosseum Arena .maprecipe via applyMapGraph
  const cols = 36
  const rows = 22
  const mapName = `${title} — Sanctuary Hall`
  const hall = completeMapLayer(mapName, cols, rows)
  const sanctuaryMap = maps.create(mapName, {
    layers: [hall],
    tile: { w: CELL, h: CELL }
  })

  await applyMapGraph(CRUCIBLE_ARENA_RECIPES[0].id, { kind: 'blueprint', map: sanctuaryMap.id }, { width: cols, height: rows, seed: 1001 })
  // Spawn points and triggers are in the map's outline: the generated tiles stay in their chunks, unread.
  const populated = maps.outline(sanctuaryMap.id)
  if (!populated) throw new Error(`The generated map ${sanctuaryMap.id} could not be read.`)

  // Sanctuary Hub center coordinates for Spawn Point, Trigger Zones, and NPCs
  const centerX = Math.round((cols * CELL) / 2)
  const centerY = Math.round((rows * CELL) / 2)

  const spawnPoints: MapSpawnPoint[] = [
    {
      id: 'spawn_sanctuary_center',
      label: 'Sanctuary Arrival',
      at: { x: centerX, y: centerY + 60 },
      isDefault: true
    }
  ]

  const gateTrigger = cleanTrigger(
    {
      id: 'trig_ascension_gate',
      name: 'Ascension Gate · Enter Next Floor',
      fires: 'interact',
      once: false,
      conditions: [],
      targets: [
        {
          id: 'target_launch_floor',
          kind: 'board',
          boardId: FLOOR_RECIPE_ID,
          boardKind: 'logic'
        }
      ]
    },
    { kind: 'box', x: centerX - 56, y: centerY - 152, w: 112, h: 72 }
  )

  const hearthTrigger = cleanTrigger(
    {
      id: 'trig_sanctuary_hearthfire',
      name: 'Sanctuary Hearthfire · Rest & Restore',
      fires: 'interact',
      once: false,
      conditions: [],
      targets: [
        {
          id: 'target_hearth_rest',
          kind: 'board',
          boardId: REST_RECIPE_ID,
          boardKind: 'logic'
        }
      ]
    },
    { kind: 'box', x: centerX - 216, y: centerY - 12, w: 88, h: 88 }
  )

  const shopTrigger = cleanTrigger(
    {
      id: 'trig_quartermaster_armory',
      name: 'Quartermaster Vex · Buy & Sell',
      fires: 'interact',
      once: false,
      conditions: [],
      targets: [
        {
          id: 'target_armory_shop',
          kind: 'board',
          boardId: SHOP_RECIPE_ID,
          boardKind: 'logic'
        }
      ]
    },
    { kind: 'box', x: centerX + 148, y: centerY - 12, w: 96, h: 88 }
  )

  const triggers = [gateTrigger, hearthTrigger, shopTrigger].filter((t): t is NonNullable<typeof t> => t !== null)

  const finalMap = maps.saveParts(outlineEdit(populated, changeMapSpace(populated.map, hall.id, (space) => ({ ...space, spawnPoints, triggers }))))

  const sanctuary = await addWorldMap(world.id, finalMap.id)
  if (!sanctuary) throw new Error('Making the Crucible Spire was stopped.')

  // 2. Create Sanctuary NPCs & Spectators
  const npcSpecs = [
    {
      id: 'herald_kael',
      title: 'Herald Kael',
      role: 'Tournament Announcer & Gatekeeper',
      faction: 'spire_wardens',
      disposition: 'friendly' as const,
      bio: 'Calls every bout from the northern rail and opens the Ascension Gate for challengers.',
      at: { x: centerX - 64, y: centerY - 96 }
    },
    {
      id: 'quartermaster_vex',
      title: 'Quartermaster Vex',
      role: 'Armory Merchant',
      faction: 'spire_wardens',
      disposition: 'friendly' as const,
      bio: 'Buys arena spoils and stocks potions, blades, and charms for climbing higher floors.',
      at: { x: centerX + 180, y: centerY - 24 }
    },
    {
      id: 'rival_lyra',
      title: 'Lyra Ashblade',
      role: 'Rival Contender (Floor 42 Veteran)',
      faction: 'challengers',
      disposition: 'neutral' as const,
      bio: 'A fiery duelist who watches bouts from the stands and trades tips between gauntlets.',
      at: { x: centerX - 140, y: centerY - 40 }
    },
    {
      id: 'rival_toren',
      title: 'Toren Ironhand',
      role: 'Heavyweight Brawler',
      faction: 'challengers',
      disposition: 'neutral' as const,
      bio: 'A scarred veteran who cheers loudest whenever a devastating critical strike lands.',
      at: { x: centerX + 96, y: centerY + 84 }
    },
    {
      id: 'rival_sera',
      title: 'Sera Dawnwhisper',
      role: 'Arcane Tactician',
      faction: 'challengers',
      disposition: 'friendly' as const,
      bio: 'Studies every procedural arena layout from the eastern stands and applauds clever recoveries.',
      at: { x: centerX - 88, y: centerY + 96 }
    }
  ]

  const npcRecords = npcSpecs
    .map((spec) =>
      cleanWorldNpc(
        {
          id: spec.id,
          title: spec.title,
          role: spec.role,
          faction: spec.faction,
          disposition: spec.disposition,
          bio: spec.bio,
          game: defaultCharacterGameRecord(spec.title)
        },
        spec.id
      )
    )
    .filter((n): n is NonNullable<typeof n> => n !== null)
  npcs.writeWorld(world.id, npcRecords)

  const use = worlds.outlineUse(world.id, sanctuary)
  if (use) {
    const stand = { ...use.stand }
    for (const spec of npcSpecs) {
      stand[`npc:${world.id}:${spec.id}`] = { layer: hall.id, at: spec.at }
    }
    worlds.saveUseOnly(world.id, { ...use, stand })
  }

  // 3. Instantiate all 3 real reusable .logicrecipe boards + welcome .storyrecipe into this World
  for (const recipeId of [FLOOR_RECIPE_ID, REST_RECIPE_ID, SHOP_RECIPE_ID]) {
    const recipe = logicRecipeRegistry.get(recipeId)
    if (recipe) {
      const board = recipe.build(world.id)
      storyboards.save(world.id, { ...board, id: recipeId })
    }
  }
  const welcomeRecipe = storyRecipeRegistry.get(WELCOME_RECIPE_ID)
  if (welcomeRecipe) {
    const board = welcomeRecipe.build(world.id)
    storyboards.save(world.id, { ...board, id: WELCOME_RECIPE_ID })
  }

  return worlds.meta(world.id)
}
