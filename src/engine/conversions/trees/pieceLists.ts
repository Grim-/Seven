/** Shared walking for converters that rewrite lists of stored pieces (characters, occupants, forms, templates, map objects). */

export type Node = Record<string, unknown>

const LIST_KEYS = new Set(['comps', 'components'])

export const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
/** A saved piece (`toJSON` shape: uid, params, state, comps) rather than a template definition (flat params). */
export const isRecordNode = (n: Node): boolean => typeof n.uid === 'string' && isNode(n.params)
export const paramsOf = (n: Node): Node => (isRecordNode(n) ? (n.params as Node) : Object.fromEntries(Object.entries(n).filter(([k]) => k !== 'type' && k !== 'comps')))
export const stateOf = (n: Node): Node => (isRecordNode(n) && isNode(n.state) ? (n.state as Node) : {})
export const childrenOf = (n: Node): unknown[] => (Array.isArray(n.comps) ? n.comps : [])
export const isPieceOf = (types: ReadonlySet<string>) => (v: unknown): v is Node => isNode(v) && typeof v.type === 'string' && types.has(v.type)

export interface Converted {
  value: unknown
  count: number
}

/** Walks any stored value; every piece list holding a matching piece goes through `convertList`. */
export function walkPieceLists(value: unknown, matches: (v: unknown) => boolean, convertList: (items: unknown[]) => unknown[]): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = walkPieceLists(v, matches, convertList)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  let count = 0
  const out: Node = {}
  for (const [key, v] of Object.entries(value)) {
    const own = LIST_KEYS.has(key) && Array.isArray(v) && v.some(matches)
    const listed = own ? convertList(v as unknown[]) : v
    if (own) count++
    const r = walkPieceLists(listed, matches, convertList)
    count += r.count
    out[key] = r.value
  }
  return { value: out, count }
}
