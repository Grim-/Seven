import { isDungeonMap, landRatio, renderMapToCanvas } from 'agent_map_gen'
import { materialOfCode } from '@shared/extensions/mapGen/materials'
import { compOver, graphTypeRegistry, isGrid, typeOfValue, type Comp, type GraphValue, type MapValue } from '@shared/graphTypes'
import { withColorReader } from '../../../lib/cssColors'

const formatNum = (n: number) => (Math.abs(n) >= 10 ? n.toFixed(0) : n.toFixed(2))
const tileSizeFor = (width: number, height: number, maxSide = 384) => Math.max(1, Math.min(10, Math.floor(maxSide / Math.max(width, height))))

/** Fills the canvas cell by cell with `rgba(i)` (each 0..255), `cellPx` pixels a cell (else as many as fit `maxSide`). */
function paintCells(canvas: HTMLCanvasElement, width: number, height: number, maxSide: number, rgba: (i: number) => readonly number[], cellPx?: number): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // Downsample oversized grids when drawing thumbnails or unbounded previews so huge images never allocate 50MB canvases on the main thread.
  if (!cellPx && Math.max(width, height) > maxSide) {
    const scale = maxSide / Math.max(width, height)
    const outW = Math.max(1, Math.round(width * scale))
    const outH = Math.max(1, Math.round(height * scale))
    canvas.width = outW
    canvas.height = outH
    const img = ctx.createImageData(outW, outH)
    const data = img.data
    for (let y = 0; y < outH; y++) {
      const sy = Math.min(height - 1, Math.floor((y * height) / outH))
      const rowOffset = sy * width
      for (let x = 0; x < outW; x++) {
        const sx = Math.min(width - 1, Math.floor((x * width) / outW))
        const c = rgba(rowOffset + sx)
        const p = (y * outW + x) * 4
        data[p] = c[0]
        data[p + 1] = c[1]
        data[p + 2] = c[2]
        data[p + 3] = c[3] ?? 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return
  }
  const tileSize = cellPx ?? tileSizeFor(width, height, maxSide)
  canvas.width = width * tileSize
  canvas.height = height * tileSize
  const img = ctx.createImageData(canvas.width, canvas.height)
  const data = img.data
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = rgba(y * width + x)
      for (let py = 0; py < tileSize; py++) {
        for (let px = 0; px < tileSize; px++) {
          const p = ((y * tileSize + py) * canvas.width + (x * tileSize + px)) * 4
          data[p] = c[0]
          data[p + 1] = c[1]
          data[p + 2] = c[2]
          data[p + 3] = c[3] ?? 255
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

/**
 * Renders one continuous field as a theme-token ramp (bg → accent → ink), normalised to its own range.
 * Also used for node/field thumbnails.
 */
export function renderFieldToCanvas(canvas: HTMLCanvasElement, values: Float32Array, width: number, height: number, maxSide = 384, cellPx?: number): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (!Number.isFinite(v)) continue
    if (v < min) min = v
    if (v > max) max = v
  }
  if (!Number.isFinite(min)) {
    min = 0
    max = 0
  }
  const style = getComputedStyle(canvas)
  // Read on a probe canvas of its own: the preview canvas may already hold a tileset picture, which bars reading it back.
  const stops = withColorReader((read) =>
    (['--color-bg', '--color-accent', '--color-ink'] as const).map((name, k) => {
      const rgba = read(style.getPropertyValue(name).trim() || ['Canvas', 'Highlight', 'CanvasText'][k])
      return rgba ? ([rgba[0], rgba[1], rgba[2]] as const) : ([0, 0, 0] as const)
    })
  )
  const span = max - min || 1
  paintCells(canvas, width, height, maxSide, (i) => {
    const raw = values[i]
    const t = Number.isFinite(raw) ? (raw - min) / span : 0
    const seg = t < 0.5 ? 0 : 1
    const local = seg === 0 ? t * 2 : (t - 0.5) * 2
    const a = stops[seg]
    const b = stops[seg + 1]
    return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local, a[2] + (b[2] - a[2]) * local, 255]
  }, cellPx)
  return { min, max }
}

/** Tile codes drawn in their materials' colours; gives how many kinds were drawn. */
function renderCodesToCanvas(canvas: HTMLCanvasElement, codes: ArrayLike<number>, width: number, height: number, maxSide = 384, cellPx?: number): number {
  const colours = new Map<number, number[]>()
  paintCells(canvas, width, height, maxSide, (i) => {
    const code = Math.round(codes[i])
    let c = colours.get(code)
    if (!c) {
      c = (materialOfCode(code)?.color ?? [0, 0, 0, 0]).map((v) => v * 255)
      colours.set(code, c)
    }
    return c
  }, cellPx)
  return colours.size
}

function renderMap(canvas: HTMLCanvasElement, map: MapValue, view: string | null, maxSide = 384, cellPx?: number): string {
  const { width, height } = map
  const channel = view ? map.channels[view] : undefined
  if (channel) {
    const range = renderFieldToCanvas(canvas, channel, width, height, maxSide, cellPx)
    return `${view} · ${formatNum(range.min)}…${formatNum(range.max)} · ${width}×${height}`
  }
  if (map.tiles.some((c) => c !== 0)) return `${renderCodesToCanvas(canvas, map.tiles, width, height, maxSide, cellPx)} tiles · ${width}×${height}`
  const dungeon = isDungeonMap(map)
  if (dungeon || map.channels.land) {
    const tileSize = cellPx ?? Math.max(1, Math.min(8, Math.floor(maxSide / Math.max(width, height))))
    renderMapToCanvas(canvas, map, dungeon ? { tileSize, showRooms: true, showCorridors: true, showLabels: false } : { tileSize })
    const rooms = map.collections.rooms?.items.length ?? 0
    return `${dungeon ? `${rooms} rooms` : `${Math.round(landRatio(map) * 100)}% land`} · ${width}×${height}`
  }
  const first = Object.keys(map.channels)[0]
  return first ? renderMap(canvas, map, first, maxSide, cellPx) : `Blank map · ${width}×${height}`
}

const gridOfLanes = (lanes: readonly Comp[]) => lanes.find(isGrid)

/**
 * Renders any graph value onto a canvas so selecting a node previews what it gives: a Map as its
 * tiles (or one channel, `view`), a number that differs per cell as a ramp (a Color as its picture),
 * Tiles in their colours, `cellPx` pixels a cell when given (else as many as fit `maxSide`). Returns a summary line.
 */
export function renderValueToCanvas(canvas: HTMLCanvasElement, value: GraphValue | null, view?: string | null, maxSide = 384, cellPx?: number): string {
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  if (!value) {
    canvas.width = 0
    canvas.height = 0
    return 'No output'
  }
  if (value.kind === 'map') return renderMap(canvas, value.map, view ?? null, maxSide, cellPx)
  if (value.kind === 'tile' || value.kind === 'biome') {
    const comp = value.kind === 'tile' ? value.code : value.main
    const w = isGrid(comp) ? comp.width : 1
    const h = isGrid(comp) ? comp.height : 1
    return `${renderCodesToCanvas(canvas, compOver(comp, w, h), w, h, maxSide, cellPx)} tiles · ${w}×${h}`
  }
  if (value.kind === 'number') {
    const grid = gridOfLanes(value.lanes)
    const w = grid?.width ?? 1
    const h = grid?.height ?? 1
    if (value.type === 'color') {
      const parts = [0, 1, 2, 3].map((k) => compOver(value.lanes[k] ?? 1, w, h))
      paintCells(canvas, w, h, grid ? maxSide : 64, (i) => parts.map((p) => p[i] * 255), grid ? cellPx : undefined)
      return grid ? `Color · ${w}×${h}` : `Color ${parts.map((p) => formatNum(p[0])).join(', ')}`
    }
    if (grid) {
      const range = renderFieldToCanvas(canvas, grid.values, w, h, maxSide, cellPx)
      return `${value.type} · ${formatNum(range.min)}…${formatNum(range.max)} · ${w}×${h}`
    }
    canvas.width = 256
    canvas.height = 128
    ctx.clearRect(0, 0, 256, 128)
    return `${value.type} ${value.lanes.map((c) => formatNum(compOver(c, 1, 1)[0])).join(', ')}`
  }
  canvas.width = 256
  canvas.height = 128
  ctx.clearRect(0, 0, 256, 128)
  return value.kind === 'enum' ? value.value : (graphTypeRegistry.get(typeOfValue(value).type)?.label ?? '')
}
