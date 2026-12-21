import path from 'node:path'
import { cleanVfxPrefab } from '@shared/vfx'
import { runVfxGraph, upgradedPrefab, vfxGraphOf } from '@shared/vfx/graph/prefab'
import { vfxStore } from '../../vfx/store'
import { readBytes } from '../../util/fs'
import { registerConversion } from '../registry'

/** Plain JSON, as a prefab is stored, so the comparison sees what a save keeps. */
const asStored = <T>(value: T): string => JSON.stringify(sortKeys(value))

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .flatMap((k) => ((value as Record<string, unknown>)[k] === undefined ? [] : [[k, sortKeys((value as Record<string, unknown>)[k])]]))
  )
}

registerConversion({
  id: 'vfx-prefabs-to-graphs',
  domain: 'vfx-prefabs',
  title: 'Turn saved VFX prefabs into VFX graphs',
  description:
    'VFX prefabs are now node graphs, edited in the VFX Studio like Map Graphs. Each saved prefab becomes its graph: every layer, behaviour and sub-emitter a node, every event a wire. Each graph is run and checked to play the same as the prefab before the old file is replaced.',
  inspect() {
    const legacy = vfxStore.listLegacy()
    if (!legacy.length) return null
    return { affects: legacy.map((f) => `vfx/${path.basename(f.file)} → VFX graph`) }
  },
  collectBackup() {
    return vfxStore.listLegacy().map((f) => ({ name: `vfx/${path.basename(f.file)}`, data: readBytes(f.file) }))
  },
  async apply() {
    const legacy = vfxStore.listLegacy()
    const graphs = await Promise.all(
      legacy.map(async ({ id, raw }) => {
        const prefab = cleanVfxPrefab(raw, id)
        if (!prefab) throw new Error(`The VFX prefab in vfx/${id}.json is damaged.`)
        const saved = { ...prefab, id, builtin: undefined }
        const graph = vfxGraphOf(saved)
        const { prefab: played } = await runVfxGraph(JSON.parse(JSON.stringify(graph)))
        if (asStored(played) !== asStored(upgradedPrefab(saved))) throw new Error(`Verification failed for VFX prefab "${prefab.name}": its graph does not play the same.`)
        return graph
      })
    )
    for (const graph of graphs) vfxStore.replace(graph)
    return { summary: `Turned ${graphs.length} saved VFX ${graphs.length === 1 ? 'prefab' : 'prefabs'} into VFX graphs.` }
  }
})
