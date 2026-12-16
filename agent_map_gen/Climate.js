import { octavesNoise } from './Noise.js';

/**
 * Climate fields every shaper publishes: `temperature` and `moisture`, both 0..1.
 * Every input is a shaper option (`CLIMATE_FIELDS`), so nothing here is fixed.
 */
export const CLIMATE_FIELDS = [
  { id: 'tempon', group: 'Temperature', label: 'Temperature', kind: 'toggle', description: 'Emit a temperature field (0 cold … 1 hot).' },
  { id: 'tempdir', group: 'Temperature', label: 'Cold side', step: 5, min: 0, max: 355, description: 'Direction of the cold edge in degrees: 0 top, 90 right, 180 bottom, 270 left.' },
  { id: 'templat', group: 'Temperature', label: 'Latitude', step: 0.05, min: 0, max: 1, description: 'How strongly temperature falls toward the cold side. 0 is the same everywhere.' },
  { id: 'templapse', group: 'Temperature', label: 'Lapse', step: 0.05, min: 0, max: 1, description: 'How much colder it gets on high ground.' },
  { id: 'tempnoise', group: 'Temperature', label: 'Noise', step: 0.05, min: 0, max: 1, description: 'Amount of patchy variation.' },
  { id: 'tempscale', group: 'Temperature', label: 'Noise scale', step: 0.005, min: 0.005, max: 0.3, description: 'Size of the patches. Smaller is broader.' },
  { id: 'tempoffset', group: 'Temperature', label: 'Offset', step: 0.05, min: -1, max: 1, description: 'Shifts the whole map warmer (+) or colder (−).' },
  { id: 'tempcontrast', group: 'Temperature', label: 'Contrast', step: 0.05, min: 0.1, max: 3, description: 'Spreads (>1) or flattens (<1) the range.' },
  { id: 'moiston', group: 'Moisture', label: 'Moisture', kind: 'toggle', description: 'Emit a moisture field (0 dry … 1 wet).' },
  { id: 'moistfalloff', group: 'Moisture', label: 'Water reach', step: 1, min: 1, max: 64, description: 'How far, in tiles, moisture spreads inland from water.' },
  { id: 'moistwind', group: 'Moisture', label: 'Wind toward', step: 5, min: 0, max: 355, description: 'Direction the wind blows in degrees (0 top, 90 right). High ground casts a dry rain shadow downwind.' },
  { id: 'moistshadow', group: 'Moisture', label: 'Rain shadow', step: 0.05, min: 0, max: 1, description: 'How much high ground dries the land behind it.' },
  { id: 'moistreach', group: 'Moisture', label: 'Shadow reach', step: 1, min: 2, max: 48, description: 'How far upwind, in tiles, high ground still casts its shadow.' },
  { id: 'moistnoise', group: 'Moisture', label: 'Noise', step: 0.05, min: 0, max: 1, description: 'Amount of patchy variation.' },
  { id: 'moistscale', group: 'Moisture', label: 'Noise scale', step: 0.005, min: 0.005, max: 0.3, description: 'Size of the patches. Smaller is broader.' },
  { id: 'moistoffset', group: 'Moisture', label: 'Offset', step: 0.05, min: -1, max: 1, description: 'Shifts the whole map wetter (+) or drier (−).' },
  { id: 'moistcontrast', group: 'Moisture', label: 'Contrast', step: 0.05, min: 0.1, max: 3, description: 'Spreads (>1) or flattens (<1) the range.' },
];

export const CLIMATE_DEFAULTS = {
  tempon: true,
  tempdir: 0,
  templat: 0.6,
  templapse: 0.5,
  tempnoise: 0.2,
  tempscale: 0.04,
  tempoffset: 0,
  tempcontrast: 1,
  moiston: true,
  moistfalloff: 12,
  moistwind: 90,
  moistshadow: 0.4,
  moistreach: 16,
  moistnoise: 0.3,
  moistscale: 0.04,
  moistoffset: 0,
  moistcontrast: 1,
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const shape = (v, offset, contrast) => clamp01((v - 0.5) * contrast + 0.5 + offset);

function normalizedHeight(height, land, size) {
  const out = new Float32Array(size);
  if (!height) return out;
  let max = 0;
  for (let i = 0; i < size; i++) if (land[i] >= 0.5 && height[i] > max) max = height[i];
  if (max <= 0) return out;
  for (let i = 0; i < size; i++) out[i] = land[i] >= 0.5 ? clamp01(height[i] / max) : 0;
  return out;
}

/** Tile distance (8-neighbour) from every cell to the nearest water or non-land cell. */
function distanceToWater(land, water, width, height) {
  const size = width * height;
  const dist = new Float32Array(size).fill(Infinity);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (land[i] < 0.5 || (water && water[i] > 0)) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % width;
    const y = (i - x) / width;
    const next = dist[i] + 1;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (dist[n] <= next) continue;
        dist[n] = next;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}

/**
 * Computes `temperature` and `moisture` (0..1) for a map from its land, height and water fields.
 * Returns only the fields switched on in `config`.
 */
export function computeClimate({ width, height, seed, land, heightField, water, config = {} }) {
  const c = { ...CLIMATE_DEFAULTS, ...config };
  const size = width * height;
  const hn = normalizedHeight(heightField, land, size);
  const out = {};

  if (c.tempon) {
    const temperature = new Float32Array(size);
    const a = (c.tempdir * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const ux = (x / Math.max(1, width - 1) - 0.5) * 2;
        const uy = (y / Math.max(1, height - 1) - 0.5) * 2;
        const towardCold = ux * dx + uy * dy;
        let t = 0.5 - 0.5 * towardCold * c.templat;
        t -= c.templapse * hn[i];
        t += c.tempnoise * (octavesNoise(seed + 7717, x, y, 3, c.tempscale, 0.5) - 0.5);
        temperature[i] = shape(t, c.tempoffset, c.tempcontrast);
      }
    }
    out.temperature = temperature;
  }

  if (c.moiston) {
    const moisture = new Float32Array(size);
    const dist = distanceToWater(land, water, width, height);
    const a = (c.moistwind * Math.PI) / 180;
    const wx = Math.sin(a);
    const wy = -Math.cos(a);
    const reach = Math.max(1, Math.round(c.moistreach));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (dist[i] === 0) {
          moisture[i] = 1;
          continue;
        }
        let m = Math.exp(-dist[i] / Math.max(1, c.moistfalloff));
        if (c.moistshadow > 0) {
          let upwind = 0;
          for (let k = 1; k <= reach; k++) {
            const sx = Math.round(x - wx * k);
            const sy = Math.round(y - wy * k);
            if (sx < 0 || sy < 0 || sx >= width || sy >= height) break;
            const h = hn[sy * width + sx];
            if (h > upwind) upwind = h;
          }
          m -= Math.max(0, upwind - hn[i]) * c.moistshadow;
        }
        m += c.moistnoise * (octavesNoise(seed + 9187, x, y, 3, c.moistscale, 0.5) - 0.5);
        moisture[i] = shape(m, c.moistoffset, c.moistcontrast);
      }
    }
    out.moisture = moisture;
  }

  return out;
}
