import { BARRIER, VOID } from './LandShape.js';
import { bandsOf, isDungeonMap, isLandBand, primaryShapes } from './MapValue.js';
import { resolveDungeonTiles, resolveOverworldTiles } from './WangResolver.js';

export function exportToTmj(map, options = {}) {
  const {
    tileWidth = 32,
    tileHeight = 32,
    tilesetSource = 'terrain-map-v7.tsx',
    firstGid = 1,
    wallGid,
    floorGid,
    waterGid,
    infinite = false,
    chunkSize = 16,
    useWang = true,
  } = options;

  const width = map.width;
  const height = map.height;
  const isDungeon = isDungeonMap(map);
  const floor = isDungeon ? map.channels.floor : null;
  const bands = isDungeon ? null : bandsOf(map);

  let groundData;
  let collisionData;

  const isCustomGid = wallGid !== undefined || floorGid !== undefined || waterGid !== undefined;

  if (useWang && !isCustomGid) {
    if (isDungeon) {
      const resolved = resolveDungeonTiles(map, { firstGid });
      groundData = resolved.groundTiles;
      collisionData = resolved.collisionTiles;
    } else {
      const resolved = resolveOverworldTiles(map, { firstGid });
      groundData = resolved.groundTiles;
      collisionData = resolved.collisionTiles;
    }
  } else {
    const fGid = floorGid ?? 2;
    const wGid = wallGid ?? 1;
    const wtGid = waterGid ?? 3;

    groundData = new Array(width * height);
    collisionData = new Array(width * height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;

        if (isDungeon) {
          if (floor[idx] >= 0.5) {
            groundData[idx] = fGid;
            collisionData[idx] = 0;
          } else {
            groundData[idx] = wGid;
            collisionData[idx] = 1;
          }
        } else {
          const val = bands[idx];
          if (val === BARRIER || val === VOID) {
            groundData[idx] = wtGid;
            collisionData[idx] = 1;
          } else if (isLandBand(val)) {
            groundData[idx] = fGid;
            collisionData[idx] = 0;
          } else {
            groundData[idx] = wGid;
            collisionData[idx] = 0;
          }
        }
      }
    }
  }

  const layers = [];
  let nextLayerId = 1;
  let nextObjectId = 1;

  if (infinite) {
    layers.push({
      id: nextLayerId++,
      name: 'Ground',
      type: 'tilelayer',
      visible: true,
      opacity: 1,
      x: 0,
      y: 0,
      width,
      height,
      startx: 0,
      starty: 0,
      chunks: buildChunks(groundData, width, height, chunkSize),
    });

    layers.push({
      id: nextLayerId++,
      name: 'Collision',
      type: 'tilelayer',
      visible: false,
      opacity: 1,
      x: 0,
      y: 0,
      width,
      height,
      startx: 0,
      starty: 0,
      chunks: buildChunks(collisionData, width, height, chunkSize),
    });
  } else {
    layers.push({
      id: nextLayerId++,
      name: 'Ground',
      type: 'tilelayer',
      visible: true,
      opacity: 1,
      x: 0,
      y: 0,
      width,
      height,
      data: groundData,
    });

    layers.push({
      id: nextLayerId++,
      name: 'Collision',
      type: 'tilelayer',
      visible: false,
      opacity: 1,
      x: 0,
      y: 0,
      width,
      height,
      data: collisionData,
    });
  }

  const rooms = primaryShapes(map);
  if (isDungeon && rooms?.items.length) {
    const objects = [];

    for (const room of rooms.items) {
      const b = room.bounds;
      const roomType = room.data?.type ?? 'normal';
      const props = [
        { name: 'roomId', type: 'int', value: Number(room.id) },
        { name: 'roomType', type: 'string', value: roomType },
        { name: 'tags', type: 'string', value: room.tags.join(',') },
        { name: 'criticalPath', type: 'bool', value: Boolean(room.data?.isOnCriticalPath) },
        { name: 'criticalPathIndex', type: 'int', value: room.data?.criticalPathIndex ?? -1 },
      ];

      objects.push({
        id: nextObjectId++,
        name: `Room_${room.id}`,
        type: roomType === 'start' ? 'entrance' : roomType === 'end' ? 'exit' : 'area',
        x: b.x * tileWidth,
        y: b.y * tileHeight,
        width: b.width * tileWidth,
        height: b.height * tileHeight,
        visible: true,
        properties: props,
      });

      if (roomType === 'start' || roomType === 'end') {
        objects.push({
          id: nextObjectId++,
          name: roomType === 'start' ? 'Dungeon_Entrance' : 'Dungeon_Exit',
          type: 'interactor',
          x: room.center.x * tileWidth,
          y: room.center.y * tileHeight,
          point: true,
          visible: true,
          properties: [
            { name: 'action', type: 'string', value: 'switch_map' },
            { name: 'role', type: 'string', value: roomType },
          ],
        });
      }
    }

    if (rooms.links?.length) {
      for (const conn of rooms.links) {
        objects.push({
          id: nextObjectId++,
          name: `Corridor_${conn.a}_${conn.b}`,
          type: 'corridor',
          point: true,
          visible: true,
          properties: [
            { name: 'roomA', type: 'int', value: Number(conn.a) },
            { name: 'roomB', type: 'int', value: Number(conn.b) },
            { name: 'length', type: 'int', value: conn.length },
          ],
        });
      }
    }

    layers.push({
      id: nextLayerId++,
      name: 'Structures',
      type: 'objectgroup',
      draworder: 'topdown',
      visible: true,
      opacity: 1,
      x: 0,
      y: 0,
      objects,
    });
  }

  const tmj = {
    compressionlevel: -1,
    height,
    width,
    infinite,
    layers,
    nextlayerid: nextLayerId,
    nextobjectid: nextObjectId,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.10.2',
    tileheight: tileHeight,
    tilewidth: tileWidth,
    type: 'map',
    version: '1.10',
    tilesets: [
      {
        firstgid: firstGid,
        source: tilesetSource,
      },
    ],
  };

  return tmj;
}

export function exportToTmjString(mapResult, options = {}) {
  return JSON.stringify(exportToTmj(mapResult, options), null, 2);
}

function buildChunks(data, mapWidth, mapHeight, chunkSize) {
  const chunks = [];
  const chunksX = Math.ceil(mapWidth / chunkSize);
  const chunksY = Math.ceil(mapHeight / chunkSize);

  for (let cy = 0; cy < chunksY; cy++) {
    for (let cx = 0; cx < chunksX; cx++) {
      const chunkX = cx * chunkSize;
      const chunkY = cy * chunkSize;
      const chunkData = new Array(chunkSize * chunkSize).fill(0);

      for (let y = 0; y < chunkSize; y++) {
        for (let x = 0; x < chunkSize; x++) {
          const mx = chunkX + x;
          const my = chunkY + y;
          if (mx < mapWidth && my < mapHeight) {
            chunkData[y * chunkSize + x] = data[my * mapWidth + mx];
          }
        }
      }

      chunks.push({
        x: chunkX,
        y: chunkY,
        width: chunkSize,
        height: chunkSize,
        data: chunkData,
      });
    }
  }

  return chunks;
}
