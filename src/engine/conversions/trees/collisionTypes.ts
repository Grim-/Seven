import { isNode, type Converted, type Node } from './pieceLists'

/** The old fixed object collisions, by the collision type each became ('' leaves the ground under it alone). */
const OLD_OBJECT_COLLISION: Readonly<Record<string, string>> = { solid: 'when_allowed', water: 'when_allowed', bridge: 'always', passable: '' }
const blocking = (on: boolean): string => (on ? 'when_allowed' : '')

const oldCollision = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(OLD_OBJECT_COLLISION, v)

function convertedStates(states: unknown): { value: unknown; count: number } {
  if (!Array.isArray(states)) return { value: states, count: 0 }
  let count = 0
  const value = states.map((s) => {
    if (!isNode(s) || !oldCollision(s.collision)) return s
    count++
    return { ...s, collision: OLD_OBJECT_COLLISION[s.collision] }
  })
  return { value, count }
}

/** One map object (placed or stored) with its own collision and its states' collisions named as collision types. */
function convertedObject(o: Node): Converted {
  let count = 0
  let next: Node = o
  if (oldCollision(o.collision)) {
    next = { ...next, collision: OLD_OBJECT_COLLISION[o.collision] }
    count++
  }
  const states = convertedStates(o.states)
  if (states.count) next = { ...next, states: states.value }
  return { value: next, count: count + states.count }
}

/** A node changed in place by what it is: an object layer, a place entrance, a storyboard node's data, or a save's map layer overrides. */
function convertedNode(n: Node): Converted {
  if (n.kind === 'object') return convertedObject(n)
  if (typeof n.unwalkable === 'boolean' && Array.isArray(n.doors)) {
    const { unwalkable, ...rest } = n
    return { value: { ...rest, collision: blocking(unwalkable) }, count: 1 }
  }
  if (typeof n.layerSolid === 'boolean') {
    const { layerSolid, ...rest } = n
    return { value: { ...rest, layerCollision: blocking(layerSolid) }, count: 1 }
  }
  return { value: n, count: 0 }
}

function convertedMapLayers(v: unknown): Converted {
  if (!isNode(v)) return { value: v, count: 0 }
  let count = 0
  const value = Object.fromEntries(
    Object.entries(v).map(([map, layers]) => {
      if (!isNode(layers)) return [map, layers]
      return [
        map,
        Object.fromEntries(
          Object.entries(layers).map(([layer, state]) => {
            if (!isNode(state) || typeof state.solid !== 'boolean') return [layer, state]
            count++
            const { solid, ...rest } = state
            return [layer, { ...rest, collision: blocking(solid) }]
          })
        )
      ]
    })
  )
  return { value, count }
}

/** Every old collision anywhere inside a stored file: object layers, entrances, storyboard nodes, and a save's `mapLayers` overrides. */
export function convertCollisionTypes(value: unknown): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = convertCollisionTypes(v)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  const own = convertedNode(value)
  let count = own.count
  const out: Node = {}
  for (const [key, v] of Object.entries(own.value as Node)) {
    const r = key === 'mapLayers' ? convertedMapLayers(v) : convertCollisionTypes(v)
    count += r.count
    out[key] = r.value
  }
  return { value: out, count }
}

/** The stored map object library: a list of objects, each converted (with anything inside it). */
export function convertStoredObjectCollisions(value: unknown): Converted {
  if (!Array.isArray(value)) return { value, count: 0 }
  let count = 0
  const out = value.map((o) => {
    if (!isNode(o)) return o
    const own = convertedObject(o)
    const inner = convertCollisionTypes(own.value)
    count += own.count + inner.count
    return inner.value
  })
  return { value: out, count }
}
