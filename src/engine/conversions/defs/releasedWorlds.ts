import fs from 'node:fs'
import path from 'node:path'
import type { EntityRecord } from '@shared/game/core'
import { cleanMap } from '@shared/maps'
import { isVaultLocked } from '@shared/sealed'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY } from '@shared/world'
import { data } from '../../data/hub'
import { getSheet, setGame, sheetIds } from '../../library/sheets'
import { removeChunks, wholeMapRead, withLayersWhole, type ChunkedMapRead } from '../../maps/chunkFiles'
import { isFlatMap, isMapLayer, storedLayersIn } from '../../maps/flatMap'
import { maps } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, removePath, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { saves } from '../../worlds/saves'
import { storyboards } from '../../worlds/storyboards'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'
import { isNode, type Node } from '../trees/pieceLists'
import { groundLayerId, layeredMap, tallyMap, tallyMissing } from '../trees/releasedMaps'
import { hasRegions } from '../trees/releasedRegions'
import { convertRow, isReleasedRow, needsCells, withCells } from '../trees/releasedRows'
import { layeredSave, layeredSpots, layeredStand, type LayerOfMap } from '../trees/releasedSpots'

/**
 * Maps, worlds and saves written by released versions (1.0, 1.2.0, 1.2.5), whose maps were flat, straight into what is
 * stored today: each map one map layer holding all it had, each world its own copy of its maps, and every position the
 * map layer it is in. It runs before every other conversion, which all read what it writes.
 */

const MAP_ID = /^[a-z0-9_-]+$/
const SAVES = path.join(dataRoot, 'saves')
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const nodes = (v: unknown): Node[] => (Array.isArray(v) ? v.filter(isNode) : [])
const node = (v: unknown): Node => (isNode(v) ? v : {})
const shown = (file: string) => path.relative(dataRoot, file).replace(/\\/g, '/')
const jsonIn = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => path.join(dir, n)) : [])
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** The map layer a position on a map stored before map layers is in: the one everything on that map went into, else the map's first. */
function layerFinder(): LayerOfMap {
  const known = new Map<string, string>()
  const find = (map: string): string => {
    const raw = MAP_ID.test(map) ? readJson<unknown>(maps.file(map), null) : null
    const first = isNode(raw) && !isFlatMap(raw) ? storedLayersIn(raw.layers).find(isMapLayer) : undefined
    return text(first?.id) || groundLayerId(map)
  }
  return (map) => {
    const layer = known.get(map) ?? find(map)
    known.set(map, layer)
    return layer
  }
}

interface FlatMap {
  id: string
  file: string
  raw: Node
}

const flatMaps = (): FlatMap[] =>
  maps.list().flatMap(({ id }) => {
    const file = maps.file(id)
    const raw = readJson<unknown>(file, null)
    return isFlatMap(raw) ? [{ id, file, raw }] : []
  })

interface OldWorld {
  id: string
  name: string
  file: string
  document: Node & { maps: unknown[] }
  /** The rows still as a released version wrote them, by their place in the list. */
  rows: { index: number; map: string; row: Node }[]
}

const isOldRow = (world: string, row: Node): boolean => {
  const map = text(row.map)
  return isReleasedRow(row, !MAP_ID.test(map) || worlds.keepsMapFile(world, map))
}

const oldWorlds = (): OldWorld[] =>
  worlds.list().flatMap(({ id, name }) => {
    const file = worlds.usesFile(id)
    const document = readJson<unknown>(file, null)
    if (!isNode(document) || !Array.isArray(document.maps)) return []
    const rows = document.maps.flatMap((row, index) => (isNode(row) && isOldRow(id, row) ? [{ index, map: text(row.map), row }] : []))
    return rows.length ? [{ id, name, file, document: { ...document, maps: document.maps }, rows }] : []
  })

/** A row that doesn't say which map it was made from: a world held a map under that map's own id. */
const needsTemplate = (world: string, row: unknown): row is Node => isNode(row) && !text(row.template) && Boolean(text(row.map)) && !isOldRow(world, row)

const unnamedTemplates = (): { id: string; name: string; file: string; count: number }[] =>
  worlds.list().flatMap(({ id, name }) => {
    const file = worlds.usesFile(id)
    const count = nodes(node(readJson<unknown>(file, null)).maps).filter((row) => needsTemplate(id, row)).length
    return count ? [{ id, name, file, count }] : []
  })

function nameTemplates(world: { id: string; file: string }): void {
  const document = node(readJson<unknown>(world.file, null))
  const rows = Array.isArray(document.maps) ? document.maps : []
  writeJson(world.file, { ...document, maps: rows.map((row) => (needsTemplate(world.id, row) ? { ...row, template: row.map } : row)) })
}

/** A stored file with positions on maps in it, and what it becomes. */
interface SpotFile {
  file: string
  value: unknown
  count: number
  changed: () => void
  written?: string[]
}

function spotFiles(layerOf: LayerOfMap): SpotFile[] {
  const out: SpotFile[] = []
  const add = (file: string, changed: () => void) => {
    const r = layeredSpots(readJson<unknown>(file, null), layerOf)
    if (r.count) out.push({ file, value: r.value, count: r.count, changed })
  }
  const stores = [path.join(dataRoot, 'mapObjects.json'), ...jsonIn(path.join(dataRoot, 'moduledata', 'game'))]
  for (const file of stores.filter((f) => fs.existsSync(f))) add(file, () => undefined)
  for (const world of ['', ...worlds.list().map((w) => w.id)]) {
    for (const file of jsonIn(path.dirname(storyboards.fileFor(world, 'board')))) add(file, () => storyboards.emit('changed', world))
    if (!world) continue
    for (const file of jsonIn(worlds.folder(world)).filter((f) => f !== worlds.usesFile(world))) add(file, () => worlds.emit('changed', world))
  }
  return out
}

function oldSaves(layerOf: LayerOfMap): SpotFile[] {
  return jsonIn(SAVES).flatMap((file) => {
    const raw = readJson<unknown>(file, null)
    if (!isNode(raw) || typeof raw.world !== 'string') return []
    const { value, count, written } = layeredSave(raw, layerOf)
    return count ? [{ file, value, count, written, changed: () => saves.emit('changed', text(raw.world)) }] : []
  })
}

const oldSheets = (layerOf: LayerOfMap) =>
  sheetIds().flatMap(({ id }) => {
    const sheet = getSheet(id)
    const r = sheet.game ? layeredSpots(sheet.game, layerOf) : { value: null, count: 0 }
    return r.count ? [{ id, title: sheet.title, file: data.pages.fileFor(id), game: r.value as EntityRecord }] : []
  })

/** One map of a world as it was stored, whoever keeps it: what the world's copy has to hold once it is made. */
function worldsOwn(row: Node, blueprint: Node | null): Node | null {
  const flat = isFlatMap(row.instance) ? row.instance : blueprint
  return flat && { ...flat, shapes: { ...node(flat.shapes), ...node(row.shapes) }, triggers: row.triggers ?? flat.triggers }
}

/** What a world's row held that can't be the same once converted, in words. */
function lostOn(world: OldWorld, row: Node, map: string, layerOf: LayerOfMap): string[] {
  const raw = readJson<unknown>(maps.file(map), null)
  const own = worldsOwn(row, isFlatMap(raw) ? raw : null)
  const lost = own ? layeredMap(own, map, { layerOf }).lost : isNode(raw) ? [] : ['the map was already deleted, so it can no longer be shown here']
  const written = layeredStand(row.stand, layerOf(map)).written.map((who) => `${who}: what was written on where they stand`)
  return [...lost, ...written].map((what) => `${world.name} · ${map} · ${what}`)
}

/** A row's blueprint as it is stored now. Regions drawn on the row need cells: it is given some, so it and every copy of it have the same. */
async function blueprintFor(row: Node, map: string): Promise<ChunkedMapRead | null> {
  const read = maps.read(map)
  const celled = read && needsCells(row) ? await withCells(read) : read
  if (celled && celled !== read) maps.replaceWith(map, celled)
  return maps.read(map)
}

const wholeNow = (read: ChunkedMapRead | null): Node => {
  if (!read) throw new Error('it could not be read back.')
  return withLayersWhole(read, new Set(Object.keys(read.layers))) as unknown as Node
}

/** Throws, naming it, for anything a map held that it no longer does. */
function keptAll(before: Node, after: ChunkedMapRead | null): void {
  const missing = tallyMissing(tallyMap(before), tallyMap(wholeNow(after)))
  if (missing.length) throw new Error('it would lose ' + missing.join('; ') + '. It was left as it was.')
}

function convertBlueprint({ id, file, raw }: FlatMap, layerOf: LayerOfMap): void {
  const made = layeredMap(raw, id, { layerOf })
  for (const board of made.boards) storyboards.save('', board)
  try {
    maps.replaceWith(id, wholeMapRead(cleanMap(made.map, id)))
    keptAll(raw, maps.read(id))
  } catch (err) {
    writeJson(file, raw)
    removeChunks(maps.chunkDir(id))
    maps.overviews(id).clear()
    throw err
  }
}

async function convertWorld(world: OldWorld, layerOf: LayerOfMap, issues: string[]): Promise<number> {
  const next: (unknown | null)[] = world.document.maps.slice()
  const written: string[] = []
  const undo = (map: string) => {
    removeChunks(worlds.mapChunkDir(world.id, map))
    worlds.mapOverviews(world.id, map).clear()
    removePath(worlds.mapFile(world.id, map))
  }
  for (const { index, map, row } of world.rows) {
    try {
      if (!MAP_ID.test(map) || nodes(world.document.maps).filter((r) => r.map === map).length !== 1) throw new Error('its map id is missing, invalid or used twice.')
      const released = { row, map, layerOf, places: worlds.rawType(world.id, PLACE_TYPE_KEY, 'template'), regions: worlds.rawType(world.id, REGION_TYPE_KEY, 'template') }
      const made = convertRow(released, isFlatMap(row.instance) ? null : await blueprintFor(row, map))
      // Its map was deleted before: the version that wrote it no longer showed it either.
      if (!made) {
        next[index] = null
        continue
      }
      for (const board of made.boards) storyboards.save(world.id, { ...board, worldId: world.id })
      written.push(map)
      worlds.putMapFile(world.id, map, made.read)
      next[index] = made.row
      keptAll(made.before, worlds.mapFileRead(world.id, map))
    } catch (err) {
      if (isVaultLocked(err)) throw err
      undo(map)
      next[index] = row
      issues.push(`${world.name} · ${map}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  try {
    writeJson(world.file, { ...world.document, maps: next.filter((row) => row !== null) })
    for (const map of written) if (worlds.keepsMapFile(world.id, map) && !worlds.mapOutline(world.id, map, false)) throw new Error(`${world.name} · ${map} could not be read back.`)
  } catch (err) {
    writeJson(world.file, world.document)
    written.forEach(undo)
    throw err
  }
  worlds.emit('changed', world.id)
  return written.length
}

/** Everyone and everything standing in a save, by the map they stand on. */
const standing = (save: unknown): string[] => Object.entries(node(node(save).stand)).flatMap(([map, stand]) => Object.keys(node(stand)).map((who) => map + '/' + who)).sort()

function convertFile(item: SpotFile): void {
  const before = readJson<unknown>(item.file, null)
  writeJson(item.file, item.value)
  const after = readJson<unknown>(item.file, null)
  if (JSON.stringify(after) !== JSON.stringify(item.value) || standing(after).join() !== standing(before).join()) {
    writeJson(item.file, before)
    throw new Error(`${shown(item.file)} could not be verified. It was left as it was.`)
  }
}

registerConversion({
  id: 'released-worlds-v1',
  domain: 'released-worlds',
  title: 'Bring maps, worlds and saves up to date',
  description:
    'Maps made in an earlier Seven are laid out the way maps are now, with everything on them where it was. Each world gets its own copy of its maps, what triggers did becomes Storyboards you can open, and everyone in your saves stays where they stand.',
  blocking: true,
  first: true,
  inspect() {
    const layerOf = layerFinder()
    const flat = flatMaps()
    const old = oldWorlds()
    const files = [...spotFiles(layerOf), ...oldSaves(layerOf)]
    const sheets = oldSheets(layerOf)
    const unnamed = unnamedTemplates()
    if (!flat.length && !old.length && !files.length && !sheets.length && !unnamed.length) return null
    const lost = [
      ...flat.flatMap(({ id, raw }) => layeredMap(raw, id, { layerOf }).lost.map((what) => `${text(raw.name) || id} · ${what}`)),
      ...old.flatMap((world) => world.rows.flatMap(({ row, map }) => lostOn(world, row, map, layerOf))),
      ...files.flatMap(({ file, written }) => (written ?? []).map((who) => `${shown(file)} · ${who}: what was written on where they stand`))
    ]
    return {
      affects: [
        ...(flat.length ? [`${plural(flat.length, 'map')}: ${flat.map((m) => text(m.raw.name) || m.id).join(', ')}`] : []),
        ...old.map((world) => `${world.name}: ${plural(world.rows.length, 'map')}`),
        ...files.map(({ file, count }) => `${shown(file)} (${plural(count, 'position')})`),
        ...sheets.map((s) => `${s.title}: where it leads`),
        ...unnamed.map((w) => `${w.name}: which map ${w.count === 1 ? 'its map was' : `each of its ${w.count} maps was`} made from`),
        ...(old.some((world) => world.rows.some(({ row }) => hasRegions(row))) ? ["Drawn regions follow the map's cells now, so their edges move a little."] : []),
        ...(lost.length ? ['These can’t be kept (they stay in the backup):', ...lost] : [])
      ]
    }
  },
  collectBackup() {
    const layerOf = layerFinder()
    const old = oldWorlds()
    // A world without its own copy may give its blueprint cells for its regions.
    const pointed = old.flatMap((world) => world.rows.filter(({ row }) => row.instance === undefined).map(({ map }) => maps.file(map)))
    const files = [...flatMaps().map((m) => m.file), ...pointed, ...old.map((w) => w.file), ...unnamedTemplates().map((w) => w.file), ...[...spotFiles(layerOf), ...oldSaves(layerOf)].map((f) => f.file), ...oldSheets(layerOf).map((s) => s.file)]
    return [...new Set(files)].filter((f) => fs.existsSync(f)).map((file): ArchiveFileInput => ({ name: shown(file), data: readBytes(file) }))
  },
  async apply() {
    const issues: string[] = []
    const layerOf = layerFinder()
    const attempt = <T>(what: string, run: () => T): T | null => {
      try {
        return run()
      } catch (err) {
        if (isVaultLocked(err)) throw err
        issues.push(`${what}: ${err instanceof Error ? err.message : String(err)}`)
        return null
      }
    }
    // Everything is looked up before anything is written: what listens to a change reads saves and worlds, so saves go first.
    const flat = flatMaps()
    const old = oldWorlds()
    const files = spotFiles(layerOf)
    const sheets = oldSheets(layerOf)
    const played = oldSaves(layerOf)
    for (const item of [...played, ...files]) attempt(shown(item.file), () => convertFile(item))
    saves.evict()
    for (const map of flat) attempt(text(map.raw.name) || map.id, () => convertBlueprint(map, layerOf))
    for (const world of unnamedTemplates()) attempt(world.name, () => nameTemplates(world))
    let copies = 0
    for (const world of old) copies += await convertWorld(world, layerOf, issues)
    for (const sheet of sheets) attempt(sheet.title, () => void setGame(sheet.id, sheet.game))
    for (const item of [...played, ...files]) item.changed()
    const summary = `Brought up to date: ${plural(flat.length, 'map')}, ${plural(copies, 'world map')}, ${plural(played.length, 'save')}.`
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
