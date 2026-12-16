import { setMapGenHost, type PicturePixels } from '@shared/mapGen/host'
import { activeUse } from '@shared/mapGen/mapRef'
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

setMapGenHost({
  version: () => version,
  readPixels,
  async findMap(ref) {
    if (ref.kind === 'blueprint') return { data: await engine('maps.get', { id: ref.map }), key: `map:${ref.map}` }
    const uses = await engine('worlds.maps', { id: ref.world })
    if (ref.kind === 'world') return { data: uses.find((u) => u.map === ref.map)?.instance ?? null, key: `world:${ref.world}:${ref.map}` }
    const world = (await engine('worlds.list')).find((w) => w.id === ref.world)
    const use = world ? activeUse(world, uses) : null
    return { data: use?.instance ?? null, key: `world:${ref.world}:${use?.map ?? ''}` }
  }
})
