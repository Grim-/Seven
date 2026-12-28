import { isNode, type Converted, type Node } from './pieceLists'

/** The object fields the board piece replaced: a storyboard binding, and a link to any page. */
export const OLD_OBJECT_FIELDS: readonly string[] = ['storyboardId', 'subInputs', 'graph', 'entry']
/** The board-running piece (`OpenStoryboard`), by its stored type. */
export const BOARD_PIECE = 'world.openStoryboard'

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const hasOld = (o: Node): boolean => OLD_OBJECT_FIELDS.some((f) => f in o)

function inputs(v: unknown): Record<string, string> | null {
  if (!isNode(v)) return null
  const out = Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (k.trim() ? [[k.trim(), typeof x === 'string' ? x : String(x ?? '')]] : [])))
  return Object.keys(out).length ? out : null
}

/** One object without the old fields; a bound storyboard (by id or inline) becomes a board piece in its piece list. */
export function movedObjectBoard(o: Node): Node {
  const { storyboardId, subInputs, graph, entry: _entry, ...rest } = o
  const id = text(storyboardId)
  const inline = isNode(graph) && Array.isArray(graph.nodes) && graph.nodes.length > 0 ? graph : null
  if (!id && !inline) return rest
  const given = inputs(subInputs)
  const piece: Node = { type: BOARD_PIECE, storyboardId: id, ...(given ? { subInputs: given } : {}), ...(inline && !id ? { graph: inline } : {}) }
  return { ...rest, comps: [...(Array.isArray(rest.comps) ? rest.comps : []), piece] }
}

/** Every object layer (`kind: 'object'`) anywhere in a stored map or map document, moved over. */
export function convertObjectLayers(value: unknown): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = convertObjectLayers(v)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const own = value.kind === 'object' && hasOld(value)
  let count = own ? 1 : 0
  const base = own ? movedObjectBoard(value) : value
  const out: Node = {}
  for (const [key, v] of Object.entries(base)) {
    const r = convertObjectLayers(v)
    count += r.count
    out[key] = r.value
  }
  return { value: out, count }
}

/** The stored map object library: a list of objects, each moved over. */
export function convertStoredObjects(value: unknown): Converted {
  if (!Array.isArray(value)) return { value, count: 0 }
  let count = 0
  const out = value.map((o) => {
    if (!isNode(o) || !hasOld(o)) return o
    count++
    return movedObjectBoard(o)
  })
  return { value: out, count }
}
