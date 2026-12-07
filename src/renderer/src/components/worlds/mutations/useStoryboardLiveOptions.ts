import { useMemo } from 'react'
import { componentTypes } from '@shared/game/core'
import { BUFF_TEMPLATES, ITEM_TEMPLATES, type CatalogData } from '@shared/game/defs'
import type { StoredFaction } from '@shared/game/factions'
import type { StoredLootTable } from '@shared/game/lootTables'
import {
  DYNAMIC_ACTOR_DEFS,
  extractStoryboardVars,
  type Storyboard
} from '@shared/game/storyboards'
import { showName } from '@shared/ids'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, type WorldEntity } from '@shared/world'
import type { WorldNpc } from '@shared/worldNpcs'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { useData } from '../../../store/data'
import { noteFailure } from '../../../store/problems'
import { useKindEntries } from '../../../views/data/useKindEntries'
import { useCompendiumList } from '../../dnd/useCompendiumList'
import type { BrowseOption } from '../../ui'

export interface StoryboardLiveOptions {
  flags: BrowseOption[]
  checks: BrowseOption[]
  items: BrowseOption[]
  buffs: BrowseOption[]
  damageTypes: BrowseOption[]
  stats: BrowseOption[]
  components: BrowseOption[]
  places: BrowseOption[]
  regions: BrowseOption[]
  maps: BrowseOption[]
  worlds: BrowseOption[]
  npcs: BrowseOption[]
  actors: BrowseOption[]
  actorsMulti: BrowseOption[]
  factions: BrowseOption[]
  events: BrowseOption[]
  lootTables: BrowseOption[]
  monsters: BrowseOption[]
  repos: BrowseOption[]
  decks: BrowseOption[]
  audio: BrowseOption[]
}

function loadOr<T>(promise: Promise<T>, what: string, fallback: T): Promise<T> {
  return promise.catch((err: unknown) => {
    noteFailure('storyboard', what)(err)
    return fallback
  })
}

/**
 * Loads live Seven catalog, ECS component, asset, repo, and per-world options once
 * so every Storyboard node & WorldMutation uses real searchable pickers (with `allowCustom`).
 */
export function useStoryboardLiveOptions(worldId: string, board: Storyboard): StoryboardLiveOptions {
  const catalogData =
    useLive<CatalogData | null>(
      () => loadOr(engine('game.catalog'), 'Could not load game catalog', null),
      'game.changed',
      []
    ) ?? null
  const assets = useData((s) => s.assets)
  const pages = useData((s) => s.pages)
  const kindSheets = useKindEntries('sheet') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const worldFlags =
    useLive<Record<string, unknown>>(
      () => (worldId ? loadOr(engine('worlds.flags', { id: worldId }), 'Could not load world flags', {}) : Promise.resolve({})),
      'worlds.changed',
      [worldId]
    ) ?? {}

  const placesRec =
    useLive<Record<string, WorldEntity>>(
      () =>
        worldId
          ? loadOr(engine('worlds.records', { id: worldId, type: PLACE_TYPE_KEY, layer: 'template' }), 'Could not load world places', {})
          : Promise.resolve({}),
      'worlds.changed',
      [worldId]
    ) ?? {}

  const regionsRec =
    useLive<Record<string, WorldEntity>>(
      () =>
        worldId
          ? loadOr(engine('worlds.records', { id: worldId, type: REGION_TYPE_KEY, layer: 'template' }), 'Could not load world regions', {})
          : Promise.resolve({}),
      'worlds.changed',
      [worldId]
    ) ?? {}

  const worldMaps =
    useLive(
      () => (worldId ? loadOr(engine('worlds.maps', { id: worldId }), 'Could not load world maps', []) : Promise.resolve([])),
      'worlds.changed',
      [worldId]
    ) ?? []

  const allWorlds =
    useLive(
      () => loadOr(engine('worlds.list'), 'Could not load worlds', []),
      'worlds.changed',
      []
    ) ?? []

  const worldNpcs =
    useLive<WorldNpc[]>(
      () => (worldId ? loadOr(engine('npcs.list', { world: worldId, layer: 'template' }), 'Could not load world NPCs', []) : Promise.resolve([])),
      'npcs.changed',
      [worldId]
    ) ?? []

  const factions =
    useLive<StoredFaction[]>(
      () => (worldId ? loadOr(engine('factions.list', { world: worldId, layer: 'template' }), 'Could not load world factions', []) : Promise.resolve([])),
      'factions.changed',
      [worldId]
    ) ?? []

  const worldEvents =
    useLive(
      () => (worldId ? loadOr(engine('worldEvents.list', { worldId }), 'Could not load world events', []) : Promise.resolve([])),
      'worldEvents.changed',
      [worldId]
    ) ?? []

  const lootTables =
    useLive<StoredLootTable[]>(
      () => loadOr(engine('lootTables.list'), 'Could not load loot tables', []),
      'lootTables.changed',
      []
    ) ?? []

  const repos =
    useLive(
      () => loadOr(engine('repos.list'), 'Could not load repos', []),
      'page.changed',
      []
    ) ?? []

  const graphVars = useMemo(() => extractStoryboardVars(board), [board])

  return useMemo<StoryboardLiveOptions>(() => {
    const flagMap = new Map<string, BrowseOption>()
    for (const v of [...graphVars.reads, ...graphVars.writes]) {
      flagMap.set(v, { value: v, label: v, group: 'Graph Vars' })
    }
    for (const inp of board.inputs ?? []) {
      if (inp.key.trim()) {
        flagMap.set(inp.key.trim(), { value: inp.key.trim(), label: inp.label || inp.key, group: 'Graph Inputs' })
      }
    }
    for (const k of Object.keys(worldFlags)) {
      flagMap.set(k, { value: k, label: k, group: 'World Flags', note: String(worldFlags[k]) })
    }
    const builtinActorVars: BrowseOption[] = [
      { value: 'player.name', label: 'Player Name (Live)', group: 'Player & Party (Live)', note: '{{player.name}}' },
      { value: 'party.companion.name', label: 'First Companion Name (Live)', group: 'Player & Party (Live)', note: '{{party.companion.name}}' },
      { value: 'party.1.name', label: 'Party Slot 1 Name (Live)', group: 'Player & Party (Live)', note: '{{party.1.name}}' },
      { value: 'party.2.name', label: 'Party Slot 2 Name (Live)', group: 'Player & Party (Live)', note: '{{party.2.name}}' },
      { value: 'party.count', label: 'Party Size (Live)', group: 'Player & Party (Live)', note: '{{party.count}}' }
    ]
    for (const bv of builtinActorVars) {
      if (!flagMap.has(bv.value)) flagMap.set(bv.value, bv)
    }

    const checks: BrowseOption[] = Object.values(catalogData?.checks ?? {}).map((c) => ({
      value: c.id,
      label: c.label,
      group: 'Catalog Checks',
      note: c.id
    }))

    const items: BrowseOption[] = Object.entries(catalogData?.templates?.[ITEM_TEMPLATES] ?? {}).map(([id, def]) => ({
      value: id,
      label: typeof def.name === 'string' && def.name.trim() ? def.name : id,
      group: 'Catalog Items',
      note: id
    }))

    const buffs: BrowseOption[] = Object.entries(catalogData?.templates?.[BUFF_TEMPLATES] ?? {}).map(([id, def]) => ({
      value: id,
      label: typeof def.name === 'string' && def.name.trim() ? def.name : id,
      group: 'Catalog Buffs',
      note: typeof def.description === 'string' && def.description.trim() ? def.description.trim() : id
    }))

    const damageTypes: BrowseOption[] = Object.values(catalogData?.damageTypes ?? {}).map((dt) => ({
      value: dt.id,
      label: dt.label,
      group: 'Damage Types',
      note: dt.id
    }))

    const stats: BrowseOption[] = [
      { value: 'hp_pct', label: 'HP %', group: 'Built-In' },
      { value: 'gold', label: 'Gold', group: 'Built-In' },
      { value: 'level', label: 'Level', group: 'Built-In' },
      { value: 'xp', label: 'XP', group: 'Built-In' },
      ...Object.values(catalogData?.stats ?? {}).map((s) => ({
        value: s.id,
        label: s.label,
        group: s.domain === 'resource' ? 'Resources' : 'Catalog Stats',
        note: s.id
      }))
    ]

    const components: BrowseOption[] = componentTypes()
      .map((C) => ({
        value: C.type,
        label: C.type,
        group: 'ECS Components',
        note: C.DESCRIPTION.slice(0, 48)
      }))
      .sort((a, b) => a.label.localeCompare(b.label))

    const places: BrowseOption[] = Object.entries(placesRec).map(([key, rec]) => ({
      value: key,
      label: String(rec.Name || key),
      group: 'Places',
      note: key
    }))

    const regions: BrowseOption[] = Object.entries(regionsRec).map(([key, rec]) => ({
      value: key,
      label: String(rec.Name || key),
      group: 'Regions',
      note: key
    }))

    const maps: BrowseOption[] = worldMaps.map((m) => ({
      value: m.map,
      label: showName(m.map),
      group: 'World Maps'
    }))

    const worldsOpts: BrowseOption[] = allWorlds.map((w) => ({
      value: w.id,
      label: w.name,
      group: 'Worlds',
      note: w.id
    }))

    const npcs: BrowseOption[] = worldNpcs.map((n) => ({
      value: n.id,
      label: showName(n.title),
      group: n.archetype ? 'Archetypes' : 'World NPCs',
      note: n.id
    }))

    const seenSheets = new Set<string>()
    const sheetActors: BrowseOption[] = []
    for (const s of kindSheets) {
      if (seenSheets.has(s.id)) continue
      seenSheets.add(s.id)
      sheetActors.push({
        value: s.id,
        label: showName(s.title),
        group: 'Characters',
        note: s.id
      })
    }
    for (const p of pages) {
      if (p.type !== 'sheet' || seenSheets.has(p.id)) continue
      seenSheets.add(p.id)
      sheetActors.push({
        value: p.id,
        label: showName(p.title),
        group: 'Characters',
        note: p.id
      })
    }

    const dynamicSingleActors: BrowseOption[] = DYNAMIC_ACTOR_DEFS.filter((d) => !d.multiTarget).map((d) => ({
      value: d.token,
      label: d.label,
      group: 'Player & Party (Live)',
      note: d.hint
    }))

    const dynamicAllActors: BrowseOption[] = DYNAMIC_ACTOR_DEFS.map((d) => ({
      value: d.token,
      label: d.label,
      group: 'Player & Party (Live)',
      note: d.hint
    }))

    const actors: BrowseOption[] = [...dynamicSingleActors, ...npcs, ...sheetActors]
    const actorsMulti: BrowseOption[] = [...dynamicAllActors, ...npcs, ...sheetActors]

    const factionOpts: BrowseOption[] = factions.map((f) => ({
      value: f.id,
      label: f.name,
      group: 'Factions',
      note: f.id
    }))

    const eventOpts: BrowseOption[] = worldEvents.map((ev) => ({
      value: ev.id,
      label: ev.title,
      group: 'World Events',
      note: ev.id
    }))

    const lootOpts: BrowseOption[] = lootTables.map((lt) => ({
      value: lt.id,
      label: lt.name,
      group: 'Loot Tables',
      note: lt.id
    }))

    const monsterOpts: BrowseOption[] = [
      ...worldNpcs.map((n) => ({ value: n.id, label: showName(n.title), group: 'World NPCs', note: n.id })),
      ...monsters.slice(0, 80).map((m) => ({
        value: m.id,
        label: m.name,
        group: 'Bestiary',
        note: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : m.id
      }))
    ]

    const repoOpts: BrowseOption[] = repos.map((r) => ({
      value: r.id,
      label: r.title,
      group: 'Repos',
      note: r.id
    }))

    const deckOpts: BrowseOption[] = pages
      .filter((p) => p.type === 'deck')
      .map((p) => ({
        value: p.id,
        label: showName(p.title),
        group: 'Card Decks',
        note: p.id
      }))

    const audioOpts: BrowseOption[] = assets
      .filter((a) => a.kind === 'audio')
      .map((a) => ({ value: a.id, label: a.name, group: 'Audio Assets', note: a.id }))

    return {
      flags: [...flagMap.values()],
      checks,
      items,
      buffs,
      damageTypes,
      stats,
      components,
      places,
      regions,
      maps,
      worlds: worldsOpts,
      npcs,
      actors,
      actorsMulti,
      factions: factionOpts,
      events: eventOpts,
      lootTables: lootOpts,
      monsters: monsterOpts,
      repos: repoOpts,
      decks: deckOpts,
      audio: audioOpts
    }
  }, [
    graphVars,
    board.inputs,
    worldFlags,
    catalogData,
    placesRec,
    regionsRec,
    worldMaps,
    allWorlds,
    worldNpcs,
    factions,
    worldEvents,
    lootTables,
    monsters,
    repos,
    assets,
    pages,
    kindSheets
  ])
}
