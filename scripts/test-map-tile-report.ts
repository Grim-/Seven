/** Tests for the generator's tile checks and the worker that feeds them: `npx tsx --tsconfig tsconfig.node.json --test scripts/test-map-tile-report.ts`. */
import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUNDLED_SHEET } from './support/bakedMap'
import type { TileReportJob, TileReportPort } from '../src/renderer/src/components/maps/generator/TileReporter'

await import('../src/shared/mapGen')
const { mapTileReport } = await import('../src/shared/mapGen/tileReport')
const { drawnTerrains, graphResultTiles } = await import('../src/shared/mapGen/writeMap')
const { pictureBlendTable } = await import('../src/shared/tilesetBlend')
const { blankMap } = await import('../src/shared/graphTypes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { bundledAtlas } = await import('../src/engine/maps/bundledAtlas')
const { TileReporter } = await import('../src/renderer/src/components/maps/generator/TileReporter')

const sheet = bundledAtlas(BUNDLED_SHEET)
const table = pictureBlendTable(sheet)
const code = (id: string) => mapGenMaterialRegistry.get(id)!.code
const look = (goBetween: boolean) => ({ terrainOf: drawnTerrains(mapGenMaterialRegistry.list(), sheet, undefined), goBetween })

function mixed() {
  const map = blankMap(24, 24, 7)
  const kinds = ['grass', 'rock', 'sea_water', 'sunlit_grass'].map(code)
  for (let i = 0; i < map.tiles.length; i++) map.tiles[i] = kinds[(Math.floor(i / 24 / 6) + Math.floor((i % 24) / 6)) % 4]
  return map
}

test('the report lists the same meetings and materials as drawing the whole map', () => {
  const map = mixed()
  for (const goBetween of [false, true]) {
    const report = mapTileReport(map, look(goBetween), table)
    const { unblended } = graphResultTiles({ map, anchors: null, terrains: {}, goBetween, name: 'Test' }, sheet)
    assert.ok(unblended.length > 0)
    assert.equal(report.unblended.reduce((n, p) => n + p.count, 0), unblended.length)
    for (const p of report.unblended) {
      const met = unblended.filter((m) => [m.a, m.b].sort().join() === [p.a, p.b].join())
      assert.equal(met.length, p.count)
      assert.deepEqual(p.at, { x: met[0].x, y: met[0].y })
    }
    assert.deepEqual([...report.codes].sort(), [...new Set(map.tiles)].sort())
  }
})

test('a sheet with no blend tiles still gives the codes, and no meetings', () => {
  const report = mapTileReport(mixed(), look(false), null)
  assert.deepEqual(report.unblended, [])
  assert.equal(report.codes.length, 4)
})

/** A worker that answers only when told to, holding what it was sent as a real one gets it. */
function heldWorker() {
  const sent: any[] = []
  const port: TileReportPort = { postMessage: (m: unknown) => void sent.push(structuredClone(m)), terminate: () => undefined, onmessage: null, onerror: null }
  return { port, sent, reply: (data: unknown) => (port.onmessage as (e: unknown) => void)({ data }) }
}

test('jobs given while one runs collapse to the newest, and the table is sent once', () => {
  const w = heldWorker()
  const reporter = new TileReporter(() => w.port)
  const heard: string[] = []
  const job = (name: string): TileReportJob => ({ map: mixed(), look: look(false), table, done: () => heard.push(name), failed: () => heard.push(`${name} failed`) })
  reporter.report(job('first'))
  reporter.report(job('second'))
  reporter.report(job('third'))
  assert.deepEqual(w.sent.map((m) => m.kind), ['table', 'report'])
  w.reply({ kind: 'done', report: { codes: [], unblended: [] } })
  assert.deepEqual(w.sent.map((m) => m.kind), ['table', 'report', 'report'])
  w.reply({ kind: 'done', report: { codes: [], unblended: [] } })
  assert.deepEqual(heard, ['third'])
})

test('the part of the map sent to the worker gives the same report', () => {
  const w = heldWorker()
  const map = mixed()
  map.attachments.edgeTile = code('sea_water')
  map.attachments.uncopyable = () => undefined
  new TileReporter(() => w.port).report({ map, look: look(false), table, done: () => undefined, failed: () => undefined })
  const [first, second] = w.sent
  assert.deepEqual(mapTileReport(second.map, second.look, first.table), mapTileReport(map, look(false), table))
})

test('a failed report is told, and the next one still runs', () => {
  const w = heldWorker()
  const reporter = new TileReporter(() => w.port)
  const heard: string[] = []
  const job = { map: mixed(), look: look(false), table, done: () => heard.push('done'), failed: (e: Error) => heard.push(e.message) }
  reporter.report(job)
  w.reply({ kind: 'error', message: 'broke' })
  reporter.report(job)
  w.reply({ kind: 'done', report: { codes: [], unblended: [] } })
  assert.deepEqual(heard, ['broke', 'done'])
})
