import { isNode, type Converted, type Node } from './pieceLists'

/** Where each group keeps what it holds now: All and Any a list, Not one condition. The old key was `of` for all three. */
const GROUP_KEYS: Readonly<Record<string, string>> = { all: 'conditions', any: 'conditions', not: 'condition' }

/** Every All / Any / Not condition anywhere in a stored value, with its `of` moved to the key the checks read. */
export function convertConditionGroups(value: unknown): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = convertConditionGroups(v)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const key = typeof value.type === 'string' && Object.hasOwn(GROUP_KEYS, value.type) && 'of' in value ? GROUP_KEYS[value.type] : null
  let count = key ? 1 : 0
  const base: Node = key ? (({ of, ...rest }) => (key in rest ? rest : { ...rest, [key]: of }))(value) : value
  const out: Node = {}
  for (const [k, v] of Object.entries(base)) {
    const r = convertConditionGroups(v)
    count += r.count
    out[k] = r.value
  }
  return { value: out, count }
}
