import test from 'node:test'
import assert from 'node:assert/strict'
import type { BlendTable } from '../src/shared/tilesetBlend'
import { tileNumber } from '../src/shared/mapLayers/chunk'
import { tileAt, TileWriter, type TileGrid } from '../src/shared/mapLayers/tileGrid'
import { applyWangPaint, terrainIndexOfGid } from '../src/renderer/src/components/maps/wangAutoTile'

test('applyWangPaint inserts a go-between terrain when painting next to a non-blending terrain', () => {
  // Terrain 0 = Dirt, Terrain 1 = Sand (bridge), Terrain 2 = ShallowWater.
  // Dirt blends with Sand; Sand blends with ShallowWater; Dirt does NOT blend directly with ShallowWater.
  const table: BlendTable = {
    colors: ['Dirt', 'Sand', 'ShallowWater'],
    solid: { '0': [0], '1': [1], '2': [2] },
    byCorners: {
      '0,0,0,0': [0],
      '1,1,1,1': [1],
      '2,2,2,2': [2],
      // Dirt <-> Sand transitions
      '0,1,0,1': [10],
      '1,0,1,0': [11],
      '0,0,1,1': [12],
      '1,1,0,0': [13],
      '0,1,1,1': [14],
      '1,0,1,1': [15],
      '1,1,0,1': [16],
      '1,1,1,0': [17],
      // Sand <-> ShallowWater transitions
      '1,2,1,2': [20],
      '2,1,2,1': [21],
      '1,1,2,2': [22],
      '2,2,1,1': [23],
      '1,2,2,2': [24],
      '2,1,2,2': [25],
      '2,2,1,2': [26],
      '2,2,2,1': [27]
    },
    coast: null
  }

  const area = { column: 0, row: 0, columns: 6, rows: 6 }
  let layer: TileGrid = { chunks: {} }
  const w = new TileWriter(layer, area)
  // Fill entire 6x6 map with ShallowWater (gid 3 = tileId 2 + firstGid 1)
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) w.set(c, r, 3)
  layer = w.done(layer)

  // Paint Dirt (gid 1 = tileId 0 + firstGid 1) at (2, 2)
  const painted = applyWangPaint({
    layer,
    area,
    firstGid: 1,
    tiles: [tileNumber(2, 2)],
    paintGid: 1,
    table,
    islandCollar: true
  })

  // Painted cell is Dirt (0), adjacent cell (3, 2) was bridged to Sand (1), far cell (5, 5) stays ShallowWater (2)
  assert.equal(terrainIndexOfGid(table, tileAt(painted, 2, 2), 1), 0, 'painted cell is Dirt')
  assert.equal(terrainIndexOfGid(table, tileAt(painted, 3, 2), 1), 1, 'neighbouring ShallowWater bridged to Sand go-between')
  assert.equal(terrainIndexOfGid(table, tileAt(painted, 5, 5), 1), 2, 'far ShallowWater stays untouched')
})

test('applyWangPaint uses direct Wangset blend instead of forcing a coast collar when terrains already blend', () => {
  // Terrain 0 = Snow, Terrain 1 = Sand (coast), Terrain 2 = WaterSea.
  // Snow directly blends with WaterSea — painting Snow next to WaterSea must NOT overwrite WaterSea with Sand.
  const table: BlendTable = {
    colors: ['Snow', 'Sand', 'WaterSea'],
    solid: { '0': [0], '1': [1], '2': [2] },
    byCorners: {
      '0,0,0,0': [0],
      '1,1,1,1': [1],
      '2,2,2,2': [2],
      // Direct Snow <-> WaterSea transitions
      '0,2,0,2': [30],
      '2,0,2,0': [31],
      '0,0,2,2': [32],
      '2,2,0,0': [33],
      '0,2,2,2': [34],
      '2,0,2,2': [35],
      '2,2,0,2': [36],
      '2,2,2,0': [37]
    },
    coast: { terrain: 1, against: [2] }
  }

  const area = { column: 0, row: 0, columns: 5, rows: 5 }
  let layer: TileGrid = { chunks: {} }
  const w = new TileWriter(layer, area)
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) w.set(c, r, 3)
  layer = w.done(layer)

  const painted = applyWangPaint({
    layer,
    area,
    firstGid: 1,
    tiles: [tileNumber(2, 2)],
    paintGid: 1,
    table,
    islandCollar: true
  })

  assert.equal(terrainIndexOfGid(table, tileAt(painted, 2, 2), 1), 0, 'painted cell is Snow')
  assert.equal(terrainIndexOfGid(table, tileAt(painted, 3, 2), 1), 2, 'adjacent WaterSea stays WaterSea via direct blend (no forced Sand collar)')
})
