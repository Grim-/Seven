import { setMapGenHost, type PicturePixels } from '@shared/mapGen/host'
import { draftDimensions } from '@shared/mapGen/boundedCache'
import type { GridArea } from '@shared/graphTypes'
import { activeUse } from '@shared/mapGen/mapRef'
import { readStoredMade } from '@shared/mapGen/storedMap'
import { engine, on } from '../lib/ipc'
import { readImage } from '../lib/assetSource'

let version = 0
for (const event of ['maps.changed', 'worlds.changed', 'saves.changed'] as const)
  on(event, () => {
    version++
  })

const pixelCache = new Map<string, Promise<PicturePixels | null>>()

/** The picture's pixels at `size`, tiled `repeat` times, optionally downscaled to `maxSide` for Draft previews; with `area`, only those. */
function readPixels(
  asset: string,
  size: { width: number; height: number },
  repeat: number,
  maxSide?: number,
  area?: GridArea
): Promise<PicturePixels | null> {
  const key = `${asset}|${size.width}x${size.height}|${repeat}|${maxSide ?? 0}|${area ? `${area.column},${area.row},${area.columns}x${area.rows}` : ''}`
  const cached = pixelCache.get(key)
  if (cached) return cached
  const job = readImage(asset).then((bitmap) => {
    if (!bitmap) return null
    const { width: fullWidth, height: fullHeight } = size
    const scaled = maxSide && Math.max(fullWidth, fullHeight) > maxSide ? draftDimensions(fullWidth, fullHeight, maxSide) : null
    const wholeW = scaled ? scaled.width : fullWidth
    const wholeH = scaled ? scaled.height : fullHeight
    const { column, row, columns: width, rows: height } = area ?? { column: 0, row: 0, columns: wholeW, rows: wholeH }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const g = canvas.getContext('2d')
    if (!g) {
      canvas.width = canvas.height = 0
      return null
    }
    g.translate(-column, -row)
    const tw = wholeW / repeat
    const th = wholeH / repeat
    for (let ty = 0; ty < repeat; ty++) for (let tx = 0; tx < repeat; tx++) g.drawImage(bitmap, tx * tw, ty * th, tw, th)
    const data = g.getImageData(0, 0, width, height).data
    canvas.width = canvas.height = 0
    return {
      width,
      height,
      ...(scaled ? { fullWidth, fullHeight } : {}),
      data
    }
  })
  pixelCache.set(key, job)
  job.then((d) => d ?? pixelCache.delete(key), () => pixelCache.delete(key))
  return job
}

/** The use of the World map the player of a World stands on, its map an outline. */
async function activeOf(world: string) {
  const [worlds, uses] = await Promise.all([engine('worlds.list'), engine('worlds.outlineUses', { id: world })])
  const found = worlds.find((w) => w.id === world)
  return found ? activeUse(found, uses) : null
}

setMapGenHost({
  version: () => version,
  readPixels,
  // Only outlines: they keep every graph and each made map's outline, never the chunks.
  async findMap(ref) {
    if (ref.kind === 'blueprint') return { data: (await engine('maps.outline', { id: ref.map }))?.map ?? null, key: `map:${ref.map}` }
    if (ref.kind === 'world') return { data: (await engine('worlds.mapOutline', { id: ref.world, map: ref.map }))?.use.instance ?? null, key: `world:${ref.world}:${ref.map}` }
    const use = await activeOf(ref.world)
    return { data: use?.instance ?? null, key: `world:${ref.world}:${use?.map ?? ''}` }
  },
  // Only what the generator made for that one complete map over an area: the chunks it reaches, read in the engine.
  async readMade(ref, layer, area) {
    const map = ref.kind === 'blueprint' ? null : ref.kind === 'world' ? ref.map : (await activeOf(ref.world))?.map
    const sent = ref.kind === 'blueprint' ? await engine('maps.made', { id: ref.map, layer, area }) : map ? await engine('worlds.mapMade', { id: ref.world, map, layer, area }) : null
    const made = sent ? readStoredMade(sent.made) : null
    return sent && made ? { column: sent.column, row: sent.row, made } : null
  }
})
