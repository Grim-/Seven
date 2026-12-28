import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { MapData, MapLayerData } from '../src/shared/maps'
import type { ProblemReport } from '../src/shared/problems'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-arrivals-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: they reach the engine, which picks its data folder when loaded.
await import('../src/shared/game/components')
await import('../src/modules/game/characters')
await import('../src/engine/worlds/sheetTokens')
const { completeMapLayer, mapMiddle } = await import('../src/shared/mapLayers/completeMap')
const { chunkedTiles } = await import('../src/shared/mapLayers/tileGrid')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { saveSheet } = await import('../src/engine/library/sheets')
const { setProblemSink } = await import('../src/engine/util/report')
const { addMap } = await import('./support/addMap')
const { cleanProblemReport } = await import('../src/shared/problems')
const { arrivalSpot, reportStranded, standAtArrival } = await import('../src/engine/worlds/arrivals')

const COLUMNS = 300
const ROWS = 40
const tileset = { id: 'ts', name: 'Ground', image: 'g.png', first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0, collision: { 1: 'never' } }

/** A map whose tiles `at` gives: 0 nothing, 1 ground, 2 water nobody walks on. */
function made(name: string, at: (column: number, row: number) => number): MapData {
  const layer = completeMapLayer(name, COLUMNS, ROWS)
  const chunks = chunkedTiles(COLUMNS, ROWS, Array.from({ length: COLUMNS * ROWS }, (_, i) => at(i % COLUMNS, Math.floor(i / COLUMNS))))
  return maps.create(name, { tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [{ ...layer, layers: layer.layers.map((l) => (l.kind === 'tiles' ? { ...l, chunks } : l)) }] })
}

// Two islands with nothing between them, the left one's near shore water.
const islands = made('Islands', (c) => (c < 60 ? 1 : c < 80 ? 2 : c > 290 ? 1 : 0))
const bare = made('Bare', () => 0)
const world = worlds.create('Arrivals').id
for (const map of [islands, bare]) await addMap(world, map.id)
const hero = saveSheet({ id: null, title: 'Hero', fields: [], values: {} }).id
const layer = (islands.layers[0] as MapLayerData).id

test('arrivals stand on the open ground nearest the middle, never on nothing or water', () => {
  assert.deepEqual(arrivalSpot(world, islands.id, null), { layer, at: { x: 59.5 * 16, y: 19.5 * 16 } })
})

test('a map with no ground at all is arrived at in its middle', () => {
  assert.deepEqual(arrivalSpot(world, bare.id, null), mapMiddle(bare))
})

test('someone left off a map is reported by name with a way back, and not moved until it is used', () => {
  const save = saves.create(world, 'Run', false)
  const off = { layer, at: { x: 5000 * 16, y: 0 } }
  saves.write({ ...save, characters: { [hero]: { game: null, where: '' } }, party: [hero], stand: { [islands.id]: { [hero]: off } } })
  const told: ProblemReport[] = []
  setProblemSink((report) => told.push(report))
  reportStranded(world, islands.id)
  const report = told.find((r) => r.fix)
  assert.match(report?.message ?? '', /^hero stands outside Islands/i)
  assert.deepEqual(saves.get(save.id).stand[islands.id][hero].at, off.at, 'nobody is moved')
  const { id, map, token } = report!.fix!.args
  assert.deepEqual(standAtArrival(id, map, token).stand[islands.id][hero].at, { x: 59.5 * 16, y: 19.5 * 16 })
  told.length = 0
  reportStranded(world, islands.id)
  assert.equal(told.filter((r) => r.fix).length, 0)
})

test('a fix is only ever offered by the engine: one sent by a window or device is dropped', () => {
  assert.equal(cleanProblemReport({ severity: 'warning', message: 'x', fix: { id: 'stand-at-arrival', args: {} } }).fix, undefined)
})

process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }))
