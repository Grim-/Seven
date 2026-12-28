import { isNode, type Converted, type Node } from './pieceLists'

/** Pieces that did the same job as another, each rewritten as the one that stays. */
const MERGED: Readonly<Record<string, (old: Node) => Node>> = {
  world_effects: (old) => ({ ...old, type: 'effects' }),
  'world.resetSpawner': ({ map, spawner, ...rest }) => {
    const id = typeof spawner === 'string' ? spawner.trim() : ''
    const onMap = typeof map === 'string' ? map.trim() : ''
    return { ...rest, type: 'world.controlSpawner', spawner: onMap && id ? `${onMap}:${id}` : id, mode: 'reset' }
  }
}

/** World Effects becomes Effects, and Reset Spawner becomes Control Spawner set to reset, wherever they are stored. */
export function convertMergedPieces(value: unknown): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = convertMergedPieces(v)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const merge = typeof value.type === 'string' && Object.hasOwn(MERGED, value.type) ? MERGED[value.type] : null
  let count = merge ? 1 : 0
  const out: Node = {}
  for (const [k, v] of Object.entries(merge ? merge(value) : value)) {
    const r = convertMergedPieces(v)
    count += r.count
    out[k] = r.value
  }
  return { value: out, count }
}
