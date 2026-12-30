import type { LogicRuntimeServices } from '../../extensions/logicBoards/nodes'
import { destinationClass } from '../crossing'
import { sentenceWords } from '../effectWords'
import { explainOne } from '../rules/conditions'

const MOCK_MINUTES = 1200
const MOCK_ROUND_SECONDS = 6

export interface MockLogicEntity {
  name?: string
  /** The map it is on, as a map reference. */
  map?: string
  position?: [number, number]
  hp?: number
  maxHp?: number
  components?: string[]
  items?: string[]
  stats?: Record<string, number>
  tags?: string[]
}

export interface MockLogicWorld {
  flags?: Record<string, string | number | boolean>
  playerId?: string
  partyIds?: string[]
  /** Every check passes, or every one fails; left out, dice and chances are rolled. */
  passChecks?: boolean
  /** The minutes on the world's clock. */
  minutes?: () => number
  entities?: Record<string, MockLogicEntity>
  /** Tags of referenced things, keyed `<port type>:<id>` (`item:silver_dagger`). */
  tags?: Record<string, string[]>
}

/** Side-effect-free runtime services for the Dry-Run Test Bench and tests: they say what would happen and change only their own flags. */
export function createMockLogicServices(opts: MockLogicWorld = {}): { services: LogicRuntimeServices; flags: Record<string, string | number | boolean>; log: string[] } {
  const flags: Record<string, string | number | boolean> = { ...(opts.flags ?? {}) }
  const log: string[] = []
  const playerId = opts.playerId ?? 'player_hero'
  const partyIds = opts.partyIds ?? [playerId, 'companion_lyra']
  const passChecks = opts.passChecks !== false
  const entities = opts.entities ?? {}

  const record = (msg: string) => {
    log.push(msg)
    return msg
  }

  /** Something that would be done. */
  const does = (msg: string) => ({ ok: true, summary: record(msg) })
  /** A thing's own flags are kept apart from the World's. */
  const flagKey = (key: string, of?: string) => (of ? `${of}:${key}` : key)
  /** Where a map layer or a spawner is: the map it was picked with, else the one given. */
  const placed = (map: string, id: string) => (id.includes(':') ? id : `${id}" on "${map}`)

  const services: LogicRuntimeServices = {
    getPlayer: () => ({ kind: 'entity', id: playerId, name: entities[playerId]?.name ?? 'Player', hp: entities[playerId]?.hp ?? 40, maxHp: entities[playerId]?.maxHp ?? 40 }),
    getParty: () => ({ kind: 'entityList', ids: [...partyIds] }),
    getEntitiesInRadius: () => ({ kind: 'entityList', ids: Object.keys(entities).length ? Object.keys(entities) : [playerId] }),
    getEntityInfo: (id) => ({
      id,
      name: entities[id]?.name ?? (id || 'Unknown'),
      map: entities[id]?.map ?? null,
      position: entities[id]?.position ?? [0, 0],
      hp: entities[id]?.hp ?? 30,
      maxHp: entities[id]?.maxHp ?? 30
    }),
    hasComponent: (id, comp) => Boolean(entities[id]?.components?.includes(comp) ?? passChecks),
    hasItem: (id, { item }) => Boolean((item ? entities[id]?.items?.includes(item) : undefined) ?? passChecks),
    testCondition: (def, target) => ({ ok: true, passed: passChecks, summary: `${explainOne(def)}${target ? ` for ${target}` : ''}` }),
    tagsOf: (thing) =>
      thing.kind === 'entity' ? (entities[thing.id]?.tags ?? []) : thing.kind === 'ref' ? (opts.tags?.[`${thing.refType}:${thing.id}`] ?? []) : null,
    getStat: (id, stat) => entities[id]?.stats?.[stat] ?? 12,
    getFlag: (key, of) => flags[flagKey(key, of)],
    setFlag: (key, value, of) => {
      const on = of ? ` on ${of}` : ''
      if (value === undefined) {
        delete flags[flagKey(key, of)]
        return { ok: true, summary: `Cleared "${key}"${on}` }
      }
      flags[flagKey(key, of)] = value
      return { ok: true, summary: `Set "${key}" = ${String(value)}${on}` }
    },
    getFactionStanding: () => ({ power: passChecks ? 25 : 5, stance: passChecks ? 'friendly' : 'neutral' }),
    getWorldTime: () => ({ dayPhase: passChecks ? 'night' : 'day', weather: 'clear', minutes: MOCK_MINUTES }),
    clockMinutes: () => opts.minutes?.() ?? MOCK_MINUTES,
    roundSeconds: () => MOCK_ROUND_SECONDS,
    simulatedCheck: () => opts.passChecks,
    runPieces: ({ defs, target, user, hears, fails }) => ({
      ok: true,
      heard: hears.filter((event) => fails.includes(event) !== passChecks),
      // What a piece's Amount would do to someone nothing protects.
      results: defs.map((def) => ({
        effect: def.type,
        target: target || null,
        values: { from: 0, to: (Number(def.amount) || 0) * Math.max(1, Number(def.times) || 1) },
        line: sentenceWords(def)
      })),
      summary: record([defs.map(sentenceWords).join('; '), ...(target ? [`target ${target}`] : []), ...(user ? [`user ${user}`] : [])].join(' · '))
    }),
    pay: (targetId, { gold, item, count }) => {
      const price = [...(gold ? [`${gold} gold`] : []), ...(item ? [`${count}x "${item}"`] : [])].join(' and ')
      return { ...does(passChecks ? `${targetId} paid ${price}` : `${targetId} does not have ${price}`), paid: passChecks }
    },
    moveEntity: (targetId, mapRef, layer, pos) => ({ ok: true, summary: record(`Moved ${targetId} to ${mapRef}${layer ? ` (map layer ${layer})` : ''} (${pos[0]}, ${pos[1]})`) }),
    sendTo: (targetId, to) => ({ ok: true, summary: record(`Sent ${targetId}: ${destinationClass(to.type)?.LABEL ?? to.type}`) }),
    startArenaBattle: ({ enemies, creatureId, count, arenaRecipe, floor, title }) => ({
      ok: true,
      dryRun: true,
      summary: record(
        `Started Arena Battle${floor ? ` (Floor ${floor})` : ''}: ${enemies?.length ? `${enemies.length} enemy(s)` : `${count}x "${creatureId || 'challenger'}"`} in ${arenaRecipe || 'arena'}${title ? ` — ${title}` : ''}`
      )
    }),
    runMapGraph: ({ targetMap, layer, graphId, weatherOverride, seed }) => ({
      ok: true,
      summary: record(
        `Ran Map Graph "${graphId || 'assigned'}" on ${targetMap}` +
          (layer ? ` (map layer ${layer})` : '') +
          (weatherOverride ? ` [weather=${weatherOverride}]` : '') +
          (seed !== undefined ? ` [seed=${seed}]` : '')
      )
    }),
    setMapWeather: ({ targetMap, wholeWorld, weather, mood, intensity }) =>
      does(`Set weather="${weather}"${mood ? ` mood="${mood}"` : ''} (x${intensity}) ${wholeWorld ? 'in the whole World' : `on ${targetMap}`}`),
    followWorldWeather: (targetMap) => does(`${targetMap} has the World's weather again`),
    toggleMapLayer: (targetMap, layerId, visible) => does(`Layer "${placed(targetMap, layerId)}" → ${visible ? 'visible' : 'hidden'}`),
    controlSpawner: (targetMap, spawner, mode) => does(`Spawner "${placed(targetMap, spawner)}" → ${mode}`),
    spawnEntity: ({ map, position, creature, count, faction }) =>
      creature
        ? {
            ids: Array.from({ length: count }, (_, i) => `${creature}_${i + 1}`),
            ...does(`Spawned ${count}x "${creature}"${faction ? ` of ${faction}` : ''} on ${map} at (${position[0]}, ${position[1]})`)
          }
        : { ids: [], ok: false, summary: 'Nothing was spawned: no Creature is picked.' },
    factionShift: (factionId, powerDelta, stance, notice) =>
      does(`Faction "${factionId}" power ${powerDelta >= 0 ? '+' : ''}${powerDelta}${stance ? ` (${stance})` : ''}${notice ? `, notice: ${notice}` : ''}`),
    advanceClock: (minutes) => does(`Advanced world clock by ${minutes}m`),
    logAlmanac: (text) => (text ? does(`Almanac: ${text}`) : { ok: false, summary: 'Nothing was written: Entry Text is empty.' }),
    playVfx: (targetMap, pos, prefab, intensity) =>
      prefab
        ? does(`Played VFX "${prefab}" (x${intensity}) on ${targetMap} at (${pos[0]}, ${pos[1]})`)
        : { ok: false, summary: 'Nothing was played: no effect is picked.' },
    emitSignal: (signal, payload) => does(`Emitted signal "${signal}"${payload ? ` (${payload})` : ''}`),
    callLogicBoard: (boardId) => does(`Called Logic Board "${boardId}"`),
    invokeStoryboard: (storyboardId) => does(`Invoked Storyboard "${storyboardId}"`),
    openShop: ({ title, tableId }) => does(`Opened Shop "${title || 'Shop'}"${tableId ? ` (table=${tableId})` : ''}`),
    openRest: ({ title, mode }) => does(`Opened ${mode} Rest "${title || 'Rest'}"`),
    skillCheck: (targetId, checkId, dc) => ({
      passed: passChecks,
      total: passChecks ? dc + 3 : Math.max(1, dc - 3),
      summary: record(`${targetId} rolled ${checkId} vs DC ${dc} → ${passChecks ? 'Pass' : 'Fail'}`)
    })
  }

  return { services, flags, log }
}
