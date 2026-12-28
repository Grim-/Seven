import { octavesNoise } from './Noise.js';

/**
 * Climate fields every shaper publishes: `temperature` and `moisture`, both 0..1.
 * Every input is a shaper option (`CLIMATE_FIELDS`), so nothing here is fixed.
 */
export const CLIMATE_FIELDS = [
  { id: 'tempon', group: 'Temperature', label: 'Temperature', kind: 'toggle', description: 'Emit a temperature field (0 cold … 1 hot).' },
  { id: 'tempdir', group: 'Temperature', common: true, label: 'Cold side', step: 5, min: 0, max: 355, description: 'Direction of the cold edge in degrees: 0 top, 90 right, 180 bottom, 270 left.' },
  { id: 'templat', group: 'Temperature', common: true, label: 'Latitude', step: 0.05, min: 0, max: 1, description: 'How strongly temperature falls toward the cold side. 0 is the same everywhere.' },
  { id: 'templapse', group: 'Temperature', common: true, label: 'Lapse', step: 0.05, min: 0, max: 1, description: 'How much colder it gets on high ground.' },
  { id: 'tempnoise', group: 'Temperature', label: 'Noise', step: 0.05, min: 0, max: 1, description: 'Amount of patchy variation.' },
  { id: 'tempscale', group: 'Temperature', label: 'Noise scale', step: 0.005, min: 0.005, max: 0.3, description: 'Size of the patches. Smaller is broader.' },
  { id: 'tempoffset', group: 'Temperature', label: 'Offset', step: 0.05, min: -1, max: 1, description: 'Shifts the whole map warmer (+) or colder (−).' },
  { id: 'tempcontrast', group: 'Temperature', label: 'Contrast', step: 0.05, min: 0.1, max: 3, description: 'Spreads (>1) or flattens (<1) the range.' },
  { id: 'moiston', group: 'Moisture', label: 'Moisture', kind: 'toggle', description: 'Emit a moisture field (0 dry … 1 wet).' },
  { id: 'moistfalloff', group: 'Moisture', common: true, label: 'Water reach', step: 1, min: 1, max: 64, description: 'How far, in tiles, moisture spreads inland from water.' },
  { id: 'moistwind', group: 'Moisture', common: true, label: 'Wind toward', step: 5, min: 0, max: 355, description: 'Direction the wind blows in degrees (0 top, 90 right). High ground casts a dry rain shadow downwind.' },
  { id: 'moistshadow', group: 'Moisture', common: true, label: 'Rain shadow', step: 0.05, min: 0, max: 1, description: 'How much high ground dries the land behind it.' },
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

/** The highest height on land among some cells: heights are spread 0..1 against it over all of a map. */
export function landPeak(height, land) {
  let max = 0;
  if (!height) return max;
  for (let i = 0; i < height.length; i++) if (land[i] >= 0.5 && height[i] > max) max = height[i];
  return max;
}

/** How far upwind, in tiles, the rain shadow reads (0 with no shadow). */
export function climateReach(config = {}) {
  const c = { ...CLIMATE_DEFAULTS, ...config };
  return c.moiston && c.moistshadow > 0 ? Math.max(1, Math.round(c.moistreach)) : 0;
}

/**
 * Computes `temperature` and `moisture` (0..1) over `area` of a map (`width` × `height`) from its land and height over
 * `around` (the area grown by `climateReach`, kept to the map), the highest height on land anywhere (`peak`), and each
 * cell's tile distance to water over `area` (`dist`). Returns only the fields switched on in `config`.
 */
export function climateOver({ width, height, area, around, seed, land, heightField, peak, dist, config = {} }) {
  const c = { ...CLIMATE_DEFAULTS, ...config };
  const hn = new Float32Array(around.columns * around.rows);
  if (heightField && peak > 0) for (let i = 0; i < hn.length; i++) hn[i] = land[i] >= 0.5 ? clamp01(heightField[i] / peak) : 0;
  const near = (x, y) => hn[(y - around.row) * around.columns + x - around.column];
  const size = area.columns * area.rows;
  const out = {};

  if (c.tempon) {
    const temperature = new Float32Array(size);
    const a = (c.tempdir * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    for (let y = area.row; y < area.row + area.rows; y++) {
      for (let x = area.column; x < area.column + area.columns; x++) {
        const ux = (x / Math.max(1, width - 1) - 0.5) * 2;
        const uy = (y / Math.max(1, height - 1) - 0.5) * 2;
        const towardCold = ux * dx + uy * dy;
        let t = 0.5 - 0.5 * towardCold * c.templat;
        t -= c.templapse * near(x, y);
        t += c.tempnoise * (octavesNoise(seed + 7717, x, y, 3, c.tempscale, 0.5) - 0.5);
        temperature[(y - area.row) * area.columns + x - area.column] = shape(t, c.tempoffset, c.tempcontrast);
      }
    }
    out.temperature = temperature;
  }

  if (c.moiston) {
    const moisture = new Float32Array(size);
    const a = (c.moistwind * Math.PI) / 180;
    const wx = Math.sin(a);
    const wy = -Math.cos(a);
    const reach = Math.max(1, Math.round(c.moistreach));
    for (let y = area.row; y < area.row + area.rows; y++) {
      for (let x = area.column; x < area.column + area.columns; x++) {
        const i = (y - area.row) * area.columns + x - area.column;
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
            const h = near(sx, sy);
            if (h > upwind) upwind = h;
          }
          m -= Math.max(0, upwind - near(x, y)) * c.moistshadow;
        }
        m += c.moistnoise * (octavesNoise(seed + 9187, x, y, 3, c.moistscale, 0.5) - 0.5);
        moisture[i] = shape(m, c.moistoffset, c.moistcontrast);
      }
    }
    out.moisture = moisture;
  }

  return out;
}
