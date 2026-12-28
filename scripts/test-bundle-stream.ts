import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { TileLayerData } from '../src/shared/maps'
import { TileWriter } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-bundle-stream-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

test('a zip is written and read a file at a time, past the 65,535 files plain zips hold', async () => {
  const { ZipReader, writeZipFile } = await import('../src/engine/portability/archive')
  const file = path.join(home, 'many.zip')
  const count = 70_000
  writeZipFile(file, (zip) => {
    for (let i = 0; i < count; i++) zip.add(`f/${i}.json`, Buffer.from(String(i)))
  })
  const zip = ZipReader.open(file, 10 * 1024 * 1024)
  try {
    assert.equal(zip.names().length, count, 'every file is listed (ZIP64)')
    assert.equal(zip.read('f/69999.json')?.toString(), '69999')
    assert.equal(zip.read('missing.json'), null)
  } finally {
    zip.close()
  }
  const small = ZipReader.open(file, 4)
  try {
    assert.throws(() => small.read('f/12345.json'), /maximum unpack size/, 'unpacking stops at the limit')
  } finally {
    small.close()
  }
})

test('a map leaves in a bundle a chunk per file and comes back the same, written a batch at a time', async () => {
  await import('../src/engine/library/defs/ops')
  const { syncModuleKinds } = await import('../src/engine/library/moduleKinds')
  syncModuleKinds(new Set(['world', 'game']), [])
  const { maps } = await import('../src/engine/maps/store')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { portabilityExport, portabilityImport } = await import('../src/engine/portability/index')
  const { ZipReader } = await import('../src/engine/portability/archive')
  const base = completeMapLayer('Land', 3 * C, 2 * C)
  const ground = base.layers[0] as TileLayerData
  const writer = new TileWriter(ground, base.area)
  writer.set(1, 1, 3)
  writer.set(2 * C + 6, C + 8, 5)
  const made = maps.create('Far', { tile: { w: 16, h: 16 }, layers: [{ ...base, layers: [writer.done(ground)] }] })
  for (const protection of ['none', 'password'] as const) {
    const out = path.join(home, `far-${protection}.sevenpack`)
    portabilityExport({ items: [{ kind: 'map', id: made.id }], includeDependencies: false, format: 'bundle', splitMode: 'single', protection, password: 'pw', outputPath: out })
    const zip = ZipReader.open(out, 1 << 30)
    try {
      const chunkFiles = zip.names().filter((n) => n.startsWith('entries/0/'))
      assert.equal(chunkFiles.length, 2, 'each chunk travels as a file of its own')
      if (protection === 'none') {
        const manifest = JSON.parse(zip.read('manifest.json')!.toString()) as { version: number; entries: { value: { parts?: unknown; chunks?: unknown } }[] }
        assert.equal(manifest.version, 4, 'the bundle states its format')
        assert.equal(manifest.entries[0].value.parts, undefined, 'no chunk is inside the entry')
      }
    } finally {
      zip.close()
    }
    const res = await portabilityImport({ source: { path: out }, password: 'pw' })
    const back = maps.read(res.imported[0].id)!
    const layer = Object.keys(back.layers).find((id) => back.layers[id].chunks.length)!
    assert.deepEqual(back.layers[layer].chunks.sort(), ['0,0', '2,1'], `the chunks arrive as they left (${protection})`)
    assert.equal((back.part(layer, '2,1') as number[])[8 * C + 6], 5)
  }
})

test('a Tiled layer is read a band of chunk rows at a time, from base64 compressed or not', async () => {
  const { deflateSync } = await import('node:zlib')
  const { base64Bands, listBands } = await import('../src/engine/maps/tileBands')
  const columns = C + 8
  const rows = 2 * C + 6
  const tiles = new Uint32Array(columns * rows)
  tiles[0] = 2
  tiles[columns * rows - 1] = 9
  const raw = Buffer.from(tiles.buffer)
  const seen = async (bands: (visit: (key: string, part: readonly number[]) => void) => Promise<void>) => {
    const got: Record<string, readonly number[]> = {}
    await bands((key, part) => (got[key] = part))
    return got
  }
  for (const read of [base64Bands(columns, rows, raw.toString('base64'), ''), base64Bands(columns, rows, deflateSync(raw).toString('base64'), 'zlib'), listBands(columns, rows, [...tiles])]) {
    const got = await seen(read)
    assert.deepEqual(Object.keys(got).sort(), ['0,0', '1,2'], 'only chunks holding tiles are given')
    assert.equal(got['0,0'][0], 2)
    assert.equal(got['1,2'][5 * C + 7], 9, 'a chunk at the edge is whole too')
  }
})

test('an infinite Tiled map comes in whole, ground left of and above 0,0 too', async () => {
  const { importMap } = await import('../src/engine/maps/importMap')
  const { maps } = await import('../src/engine/maps/store')
  const chunk = (x: number, y: number, gid: number) => ({ x, y, width: 16, height: 16, data: Array.from({ length: 256 }, (_, i) => (i === 0 ? gid : 0)) })
  const layer = { type: 'tilelayer', name: 'Ground', width: 32, height: 32, chunks: [chunk(-160, -16, 3), chunk(0, 0, 4), chunk(144, 16, 5)] }
  const file = path.join(home, 'endless.tmj')
  fs.writeFileSync(file, JSON.stringify({ type: 'map', orientation: 'orthogonal', infinite: true, width: 32, height: 32, tilewidth: 16, tileheight: 16, tilesets: [], layers: [{ type: 'group', name: 'All', layers: [layer] }] }))
  const back = maps.read((await importMap(file, null)).id)!
  const [space] = back.outline.layers as { id: string; area?: unknown }[]
  assert.deepEqual(space.area, { column: -160, row: -16, columns: 320, rows: 48 })
  const id = Object.keys(back.layers).find((l) => l !== space.id && back.layers[l].chunks.includes('-2,-1'))!
  assert.equal((back.part(id, '-2,-1') as number[])[(C - 16) * C + (2 * C - 160)], 3)
  assert.equal((back.part(id, '0,0') as number[])[0], 4)
  assert.equal((back.part(id, '1,0') as number[])[16 * C + 16], 5)
})
