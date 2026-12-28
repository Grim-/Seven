/**
 * Writes the data `scripts/test-released-worlds.ts` converts, with a released version's own code: its maps, a world and a
 * save holding every kind of thing that version could keep in them.
 *
 * Only needed to add something to the data. Unpack the release's source into a folder of its own (`git archive <tag>`),
 * link this repo's `node_modules` into it, then:
 *
 *   npx tsx --tsconfig <source>/tsconfig.node.json scripts/support/makeReleaseData.mts <source> <empty folder>
 *
 * and copy the folder's `maps`, `worlds`, `saves`, `storyboards` and `mapObjects.json` to `scripts/baselines/releases/<version>/`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [source, home] = process.argv.slice(2)
if (!source || !home) throw new Error('Give the unpacked release and an empty folder to write its data to.')
fs.mkdirSync(home, { recursive: true })
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')
await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'viteGlob.ts')).href)

type Loose = Record<string, any>
const load = (file: string): Promise<Loose> => import(pathToFileURL(path.join(source, 'src/engine', file)).href)
const has = (file: string) => fs.existsSync(path.join(source, 'src', file))
const { maps } = await load('maps/store.ts')
const { worlds } = await load('worlds/store.ts')
const { saves } = await load('worlds/saves.ts')

/** 1.0 and 1.2.0 triggers have a type and values; 1.2.5's run a storyboard. */
const typed = has('shared/game/triggers/changeMap.ts')
/** 1.2.0 on: npcs of a world, groups of things on a map, links. */
const grouped = has('engine/worlds/npcs.ts')
/** 1.2.5: a world keeps its own copy of each map, with cells, entrances and beings. */
const owned = has('shared/game/interior.ts')

const box = (x: number, y: number, w = 64, h = 64) => ({ kind: 'box', x, y, w, h })
const base = (id: string, name: string, x = 0, y = 0) => ({ id, name, visible: true, opacity: 1, offset: { x, y }, zoom: { min: null, max: null } })
const picture = { image: 'art.png', size: { w: 32, h: 32 }, scale: 1, rotation: 0 }
const board = (id: string, title: string) => ({
  id,
  title,
  description: '',
  trigger: { on: 'manual', once: false },
  entryNodeId: 'line',
  nodes: [{ id: 'line', kind: 'scene_line', title, x: 0, y: 0, data: { text: title, lines: [{ id: 'l', text: title }] } }],
  edges: [],
  updatedAt: 1
})

const gates = { needsItem: '', needsFlag: '', hiddenIfFlag: '', setsFlag: '' }
const trigger = (id: string, more: Loose) => ({ id, name: id, shape: box(64, 64), fires: 'enter', once: false, ...gates, comps: [], ...more })

/** One trigger of every sort the version had. */
const triggers = typed
  ? [
      trigger('note', { type: 'note', values: { text: 'A worn sign.' }, fires: 'interact' }),
      trigger('play', { type: 'play', values: { actions: '- Search the crates', decisions: '- Leave or stay' } }),
      trigger('gift', { type: 'give_item', values: { item: 'rope', count: 2, gold: 5, text: 'A coil of rope.' }, once: true, setsFlag: 'found_rope' }),
      trigger('to-house', { type: 'change_map', values: { map: 'house', place: 'hall' }, needsItem: 'key', needsFlag: 'door_open', hiddenIfFlag: 'burned' }),
      trigger('to-world', { type: 'change_world', values: { world: 'elsewhere', map: 'shore', place: 'pier' } }),
      trigger('check', { type: 'check', values: { question: 'Climb?', check: 'athletics', dc: 14, pass: 'Up you go.', fail: 'You slip.', passFlag: 'climbed', failFlag: 'fell' } }),
      trigger('rolled', { type: 'rolled', values: { question: 'What is there?', die: 2, options: ['Gold', 'A rat'] } }),
      trigger('shop', { type: 'shop', values: { stock: ['rope', 'torch'], buyRate: 1.5, sellRate: 0.25, text: 'Welcome.' } }),
      trigger('trap', { type: 'effects', values: { caster: '', effects: [{ type: 'world.setFlag', flag: 'sprung', value: true }] }, comps: [{ type: 'health', max: 5 }] })
    ]
  : [
      trigger('inline', { graph: board('trig_inline', 'A voice'), setsFlag: 'heard', once: true }),
      trigger('linked', { storyboardId: 'greeting', needsItem: 'key', needsFlag: 'door_open', hiddenIfFlag: 'burned' }),
      trigger('pieces', { comps: [{ type: 'world.setFlag', flag: 'sprung', value: true }] }),
      trigger('bare', {})
    ]

const play = typed ? { actions: '- Pull it hard', decisions: '- Pull or leave' } : { graph: board('lever', 'Pull the lever') }
const object = (id: string, x: number, y: number, more: Loose = {}) => ({ ...base(id, id, x, y), kind: 'object', ...picture, collision: 'solid', ...more })
const ground = (id: string, columns: number, rows: number) => ({
  ...base(id, 'Ground'),
  kind: 'tiles',
  columns,
  rows,
  tiles: Array.from({ length: columns * rows }, (_, i) => i + 1)
})
const make = (name: string, columns: number, rows: number, more: Loose = {}) => {
  const { things = [], ...rest } = more
  return maps.create(name, { size: { w: columns * 32, h: rows * 32 }, tile: { w: 32, h: 32 }, tilesets: [], layers: [ground(name + '-ground-tiles', columns, rows), ...things], shapes: {}, triggers: [], spawners: [], ...rest })
}

const town = make('town', 40, 30, {
  things: [
    { ...base('backdrop', 'Backdrop'), kind: 'image', ...picture },
    {
      ...base('buildings', 'Buildings'),
      kind: 'group',
      layers: [
        object('front-door', 320, 320, { states: [{ id: 'open', flag: 'door_open', image: 'open.png', collision: 'passable' }] }),
        object('lever', 200, 96, play),
        object('chest', 400, 96, { comps: [{ type: 'container' }, { type: 'lockable', locked: true }] })
      ]
    }
  ],
  shapes: { square: box(96, 96, 256, 128) },
  triggers,
  spawners: [
    { id: 'wolf-den', name: 'Wolf den', monsterId: 'wolf', at: { x: 200, y: 200 }, disposition: 'hostile', spawnWhen: 'map_load', resetWhen: 'never', ...(typed ? { actions: '- Growl back', decisions: '' } : {}) },
    { id: 'guard', name: 'Guard', monsterId: 'guard', at: { x: 640, y: 300 }, disposition: 'friendly', spawnWhen: 'flag', spawnFlag: 'alarm', resetWhen: 'long_rest', faction: 'watch' }
  ]
})
const house = make('house', 12, 10, { shapes: { hall: box(64, 64, 160, 96) } })
make('unused', 8, 8, { triggers: [triggers[0]], shapes: { nook: box(0, 0) } })

const world = worlds.create('Vale')
const id: string = world.id
for (const [key, name] of [['square', 'Square'], ['hall', 'Hall'], ['inn', 'The Inn']]) worlds.put(id, 'place', key, { Name: name })
if (grouped) worlds.put(id, 'region', 'north', { Name: 'North' })
if (owned) (await load('worlds/storyboards.ts')).storyboards.save(id, { ...board('greeting', 'Greeting'), worldId: id })
for (const map of [town, house]) worlds.useMap(id, map.id)

// The world changes its own copy: a trigger moved, another added, a place and a region drawn.
const uses: Loose[] = worlds.mapUses(id)
const use = uses.find((u) => u.map === town.id)!
use.triggers = [...(use.triggers ?? []).map((t: Loose) => (t.id === triggers[0].id ? { ...t, shape: box(512, 512) } : t)), { ...triggers[triggers.length - 1], id: 'world-only', name: 'world-only' }]
use.layerGating = { backdrop: { needsFlag: 'dusk' } }
use.propGating = { lever: { hiddenIfFlag: 'burned' } }
if (!owned) use.shapes = { ...use.shapes, inn: box(320, 320, 128, 128) }
if (grouped) {
  use.layers = [{ id: 'festival', name: 'Festival', parent: null, gating: { needsFlag: 'festival' } }]
  use.layerOf = { 'trigger:world-only': 'festival' }
  use.links = owned
    ? [{ id: 'wire', from: 'trigger:linked', to: 'prop:lever', signal: 'OnEnter', act: { type: 'signal', signal: 'OnInteract' } }]
    : [{ id: 'wire', from: 'trigger:trap', to: 'prop:lever' }]
}
if (grouped && !owned) {
  use.regionShapes = { north: box(0, 0, 640, 320) }
  use.spawns = { inn: { x: 384, y: 470 } }
}
if (owned) {
  const cells: { id: string }[] = use.instance.subdivision.cells
  use.cellRegions = Object.fromEntries(cells.slice(0, Math.ceil(cells.length / 3)).map((c) => [c.id, 'north']))
  use.entrances = {
    inn: {
      object: 'front-door',
      unwalkable: true,
      doors: [{ id: 'front', label: 'Front', approach: { type: 'interactionPoint', action: 'front', x: 0, y: 64 }, destination: house.id, arrival: { x: 100, y: 200 }, returnOffset: { x: 0, y: 80 } }]
    }
  }
}
worlds.saveMapUses(id, uses)

const at = (x: number, y: number) => ({ at: { x, y }, actions: '', decisions: '' })
const beast = (uid: string) => ({ uid, name: 'Grey wolf', template: { kind: 'creature_template', id: 'wolf' }, comps: [], tags: [] })
const save = saves.create(id, 'First run', false)
if (typed && !grouped) (await load('worlds/creatures.ts')).spawnCreature(id, town.id, beast('wolf_1'), 'wild', { x: 210, y: 220 })
saves.change(save.id, (s: Loose) => ({
  ...s,
  party: ['hero', 'friend'],
  flags: { door_open: true },
  used: ['gift'],
  stand: { ...s.stand, [town.id]: { ...(s.stand[town.id] ?? {}), hero: at(400, 500) }, [house.id]: { friend: at(120, 130) } },
  thingFlags: { [town.id]: { lit: true } },
  ...(grouped
    ? {
        respawn: { map: town.id, at: { x: 100, y: 110 }, placeKey: 'square', label: 'Square', setAt: 5 },
        mapLayers: { [town.id]: { backdrop: { visible: false, solid: true } } },
        spawnerStates: { [town.id]: { 'wolf-den': { disabled: true } } },
        objects: { [town.id]: { chest: { locked: false, looted: false, gold: 12, items: [], initialized: true } } }
      }
    : {}),
  ...(owned
    ? {
        placeVisit: { map: house.id, place: 'inn', returns: [{ map: town.id, place: null, object: 'front-door', door: 'front', at: { x: 330, y: 400 } }] },
        interior: { host: 'ship', map: house.id, entrance: { map: town.id, at: { x: 700, y: 700 } }, members: ['friend'] },
        voyages: {
          ship: {
            vessel: 'ship',
            name: 'Gull',
            aboard: ['friend'],
            region: null,
            log: [],
            course: { destinationMap: house.id, port: 'p', portLabel: 'Port', map: town.id, start: { x: 700, y: 700 }, end: { x: 10, y: 10 }, mode: 'sail', total: 100, done: 10, departedAt: 1 }
          }
        },
        voyageBeats: [{ id: 'beat', vessel: 'ship', name: 'Gull', map: town.id, at: { x: 650, y: 650 }, port: 'p', region: null, seconds: 1, remaining: 1, encounter: null, lines: ['Wind'], boards: [] }],
        beings: {
          ship: {
            entity: {
              ...beast('ship'),
              name: 'Gull',
              comps: [
                {
                  type: 'vessel',
                  uid: 'v',
                  params: { interior: { map: house.id, at: { x: 50, y: 60 } } },
                  state: {},
                  comps: [{ type: 'vessel.port', uid: 'p', params: { label: 'Port', destination: { map: house.id, at: { x: 10, y: 10 } } }, state: {}, comps: [] }]
                }
              ]
            },
            presence: { type: 'map', map: town.id, at: { x: 700, y: 700 } }
          },
          mate: { entity: { ...beast('mate'), name: 'Mate' }, presence: { type: 'aboard', vessel: 'ship', at: { x: 70, y: 80 } } }
        }
      }
    : {})
}))
process.exit(0)
