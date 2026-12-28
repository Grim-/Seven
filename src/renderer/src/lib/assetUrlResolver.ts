import { parseSpriteRef } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'

export interface AssetUrlDeps {
  getCached(id: string): AssetMeta | undefined
  isMissing(id: string): boolean
  urlFor(meta: AssetMeta): string
  find(id: string): Promise<AssetMeta | null>
  onFound(meta: AssetMeta): void
  onMissing(id: string): void
  onError(id: string, err: unknown): void
}

export function createAssetUrlResolver(deps: AssetUrlDeps): (id: string) => Promise<string | null> {
  const pending = new Map<string, Promise<string | null>>()
  return function assetUrlOf(id: string): Promise<string | null> {
    if (!id) return Promise.resolve(null)
    if (id.startsWith('data:')) return Promise.resolve(id)
    const { assetId } = parseSpriteRef(id)
    if (!assetId) return Promise.resolve(null)
    const cached = deps.getCached(assetId)
    if (cached) return Promise.resolve(deps.urlFor(cached))
    if (deps.isMissing(assetId)) return Promise.resolve(null)
    const inflight = pending.get(assetId)
    if (inflight) return inflight
    const req = deps
      .find(assetId)
      .then(
        (a) => {
          if (!a) {
            deps.onMissing(assetId)
            return null
          }
          deps.onFound(a)
          return deps.urlFor(a)
        },
        (err: unknown) => {
          deps.onError(id, err)
          return null
        }
      )
      .finally(() => {
        pending.delete(assetId)
      })
    pending.set(assetId, req)
    return req
  }
}
