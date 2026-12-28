import { setMapGenHost, type PicturePixels } from '@shared/mapGen/host'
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

/** The picture's pixels at `size` (its own size when null), tiled `repeat` times. */
function readPixels(asset: string, size: { width: number; height: number } | null, repeat: number): Promise<PicturePixels | null> {
  const key = `${asset}|${size ? `${size.width}x${size.height}` : 'own'}|${repeat}`
  const cached = pixelCache.get(key)
  if (cached) return cached
  const job = readImage(asset).then((bitmap) => {
    if (!bitmap) return null
    const width = size?.width ?? bitmap.width
    const height = size?.height ?? bitmap.height
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const g = canvas.getContext('2d')
    if (!g) return null
    const tw = width / repeat
    const th = height / repeat
    for (let ty = 0; ty < repeat; ty++) for (let tx = 0; tx < repeat; tx++) g.drawImage(bitmap, tx * tw, ty * th, tw, th)
    return { width, height, data: g.getImageData(0, 0, width, height).data }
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
