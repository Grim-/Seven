import { BARRIER, VOID } from './LandShape.js';
import { BAND_BEACH, BAND_SHALLOWS, bandsOf, isDungeonMap, isLandBand, primaryShapes, shapeById } from './MapValue.js';

export const DEFAULT_PALETTE = {
  void: [15, 23, 42],
  barrier: [30, 41, 59],
  rim: [51, 65, 85],
  floor: [34, 197, 94],
  floorDark: [22, 163, 74],
  wall: [15, 23, 42],
  water: [14, 116, 144],
  shallows: [56, 189, 248],
  sand: [234, 179, 8],
  stone: [180, 140, 90],
  mudstone: [120, 53, 15],
  rock: [148, 163, 184],
  river: [125, 211, 252],
  startRoom: '#22c55e',
  endRoom: '#ef4444',
  criticalRoom: '#eab308',
  normalRoom: '#38bdf8',
  roomBorder: 'rgba(255, 255, 255, 0.4)',
  corridorLine: 'rgba(250, 204, 21, 0.6)',
  text: '#ffffff',
};

export function renderMapToCanvas(canvas, layers, options = {}) {
  if (!canvas || !layers) return;

  const {
    tileSize = null,
    palette = DEFAULT_PALETTE,
    showRooms = true,
    showCorridors = true,
    showLabels = true,
  } = options;

  const width = layers.width;
  const height = layers.height;
  const isDungeon = isDungeonMap(layers);
  const floor = layers.channels.floor;
  const bands = isDungeon ? null : bandsOf(layers);
  const elevation = layers.channels.height;
  const water = layers.channels.water;
  const road = layers.channels.road;
  const rooms = primaryShapes(layers);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const actualTileSize = tileSize ?? Math.max(1, Math.floor(Math.min(canvas.width / width, canvas.height / height)));
  canvas.width = width * actualTileSize;
  canvas.height = height * actualTileSize;

  const imgData = ctx.createImageData(width * actualTileSize, height * actualTileSize);
  const pixels = imgData.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      let color;

      if (isDungeon) {
        color = floor[idx] >= 0.5 ? palette.floor : palette.wall;
      } else {
        const val = bands[idx];
        if (val === BARRIER || val === VOID) color = palette.water;
        else if (val === BAND_SHALLOWS) color = palette.shallows;
        else if (val === BAND_BEACH) color = palette.sand;
        else if (isLandBand(val)) {
          if (elevation && elevation[idx] > 7) {
            const el = elevation[idx];
            color = el > 18 ? palette.rock : (el > 12 ? palette.mudstone : palette.stone);
          } else if (road && road[idx] >= 0.5) {
            color = palette.stone;
          } else {
            color = palette.floor;
          }
        } else {
          color = palette.rim;
        }

        if (water && water[idx] > 50) color = palette.river;
      }

      for (let py = 0; py < actualTileSize; py++) {
        for (let px = 0; px < actualTileSize; px++) {
          const pixelIdx = ((y * actualTileSize + py) * (width * actualTileSize) + (x * actualTileSize + px)) * 4;
          pixels[pixelIdx] = color[0];
          pixels[pixelIdx + 1] = color[1];
          pixels[pixelIdx + 2] = color[2];
          pixels[pixelIdx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (rooms?.items.length && showRooms) {
    if (showCorridors && rooms.links?.length) {
      ctx.lineWidth = Math.max(1, Math.floor(actualTileSize * 0.75));
      ctx.strokeStyle = palette.corridorLine;

      for (const link of rooms.links) {
        const a = shapeById(layers, link.a);
        const b = shapeById(layers, link.b);
        if (!a?.center || !b?.center) continue;
        ctx.beginPath();
        ctx.moveTo(a.center.x * actualTileSize, a.center.y * actualTileSize);
        ctx.lineTo(b.center.x * actualTileSize, b.center.y * actualTileSize);
        ctx.stroke();
      }
    }

    for (const room of rooms.items) {
      const rx = room.bounds.x * actualTileSize;
      const ry = room.bounds.y * actualTileSize;
      const rw = room.bounds.width * actualTileSize;
      const rh = room.bounds.height * actualTileSize;
      const type = room.data?.type;

      let roomColor = palette.normalRoom;
      if (type === 'start') roomColor = palette.startRoom;
      else if (type === 'end') roomColor = palette.endRoom;
      else if (room.data?.isOnCriticalPath) roomColor = palette.criticalRoom;

      ctx.strokeStyle = roomColor;
      ctx.lineWidth = Math.max(1, Math.floor(actualTileSize * 0.5));
      ctx.strokeRect(rx, ry, rw, rh);

      if (showLabels && actualTileSize >= 3) {
        ctx.fillStyle = roomColor;
        ctx.font = `${Math.max(10, Math.floor(actualTileSize * 2))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = type === 'start' ? 'START' : type === 'end' ? 'END' : `R${room.id}`;
        ctx.fillText(label, (room.bounds.x + room.bounds.width / 2) * actualTileSize, (room.bounds.y + room.bounds.height / 2) * actualTileSize);
      }
    }
  }
}

export function pickRoomAtCanvas(canvas, layers, clientX, clientY, tileSize = null) {
  const rooms = layers ? primaryShapes(layers) : null;
  if (!canvas || !rooms?.items.length) return null;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const actualTileSize = tileSize ?? Math.max(1, Math.floor(Math.min(canvas.width / layers.width, canvas.height / layers.height)));
  const tileX = Math.floor(((clientX - rect.left) * scaleX) / actualTileSize);
  const tileY = Math.floor(((clientY - rect.top) * scaleY) / actualTileSize);

  return rooms.items.find((room) => {
    const b = room.bounds;
    return tileX >= b.x && tileX < b.x + b.width && tileY >= b.y && tileY < b.y + b.height;
  }) ?? null;
}
