import { Forms, Trait, Traits } from '@shared/game/components'
import { componentClass, createComponent, ENTITY_HOST } from '@shared/game/core'
import type { DefType } from '@shared/game/defs'
import { childrenOf, isNode, isPieceOf, isRecordNode, stateOf, type Converted, type Node } from './pieceLists'

/** Where whatever holds pieces keeps them. The pieces are an entity's own unless the holder is itself a piece. */
const HELD = new Set(['comps', 'components'])
/** Where a form or a bond keeps an entity's pieces, whatever holds the form or bond. */
const KEPT_FOR_ENTITY = new Set(['overlay', 'stash', 'waiting', 'inner', 'held'])

const isTrait = isPieceOf(new Set([Trait.type]))
const isTraitList = isPieceOf(new Set([Traits.type]))
const isForms = isPieceOf(new Set([Forms.type]))
const isPiece = (n: Node): boolean => typeof n.type === 'string' && componentClass(n.type) !== null

function traitList(held: Node[]): Node {
  if (!held.some(isRecordNode)) return { type: Traits.type, comps: held }
  const made = createComponent({ type: Traits.type })
  if (!made) throw new Error('Could not build the ' + Traits.type + ' piece.')
  return { ...made.toJSON(), comps: held }
}

/** An entity's pieces with its loose traits in its trait list: the one it has, or a new one where the first loose trait was. */
function gather(items: unknown[]): unknown[] {
  const loose = items.filter(isTrait)
  if (!loose.length) return items
  const own = items.find(isTraitList)
  const list = own ? { ...own, comps: [...childrenOf(own), ...loose] } : traitList(loose)
  const at = own ?? loose[0]
  return items.flatMap((item) => (item === at ? [list] : isTrait(item) ? [] : [item]))
}

interface Shifted {
  items: unknown[]
  layers: Node[]
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/**
 * An entity saved while in a form. A form's traits stand in for the body's until it reverts, so the form's go in a list
 * that is on, and the body's in the list that waits to come back.
 */
function gatherShifted(items: unknown[], layers: Node[]): Shifted {
  const top = layers.at(-1)
  if (!top) return { items: gather(items), layers }
  const worn = new Set(listOf(top.overlay))
  const isWorn = (v: unknown): boolean => isNode(v) && worn.has(v.uid)
  const asideTraits: unknown[] = listOf(top.displaced).filter((v) => isTrait(v) || isTraitList(v))
  const under = gatherShifted([...items.filter((v) => !isWorn(v)), ...asideTraits], layers.slice(0, -1))
  const over = gather(items.filter(isWorn))
  const formTraits = over.find(isTraitList)
  const aside: unknown[] = formTraits ? under.items.filter(isTraitList) : []
  const gone = new Set(items.filter((v) => isWorn(v) && isTrait(v)).map((v) => (v as Node).uid))
  const layer: Node = {
    ...top,
    overlay: [...listOf(top.overlay).filter((uid) => !gone.has(uid)), ...(formTraits && !worn.has(formTraits.uid) ? [formTraits.uid] : [])],
    displaced: [...listOf(top.displaced).filter((v) => !asideTraits.includes(v)), ...aside]
  }
  return { items: [...under.items.filter((v) => !aside.includes(v)), ...over], layers: [...under.layers, layer] }
}

const layersOf = (forms: Node): Node[] => listOf(stateOf(forms).layers).filter(isNode)

/** One entity's own pieces, or null when none of its traits is loose. */
function gathered(items: unknown[]): unknown[] | null {
  const forms = items.find((v): v is Node => isForms(v) && layersOf(v).length > 0)
  if (![...items, ...(forms ? layersOf(forms).flatMap((l) => listOf(l.displaced)) : [])].some(isTrait)) return null
  if (!forms) return gather(items)
  const next = gatherShifted(items, layersOf(forms))
  return next.items.map((item) => (item === forms ? { ...forms, state: { ...stateOf(forms), layers: next.layers } } : item))
}

function walk(value: unknown): Converted {
  let count = 0
  const down = (v: unknown): unknown => {
    const r = walk(v)
    count += r.count
    return r.value
  }
  if (Array.isArray(value)) return { value: value.map(down), count }
  if (!isNode(value)) return { value, count: 0 }
  const out: Node = {}
  for (const [key, v] of Object.entries(value)) {
    const own = Array.isArray(v) && (KEPT_FOR_ENTITY.has(key) || (HELD.has(key) && !isPiece(value))) ? gathered(v) : null
    if (own) count++
    out[key] = down(own ?? v)
  }
  return { value: out, count }
}

/** Traits standing loose among a character's, creature's or object's pieces go into its own list of traits, wherever it is stored. */
export function gatherLooseTraits(value: unknown, defType?: DefType): Converted {
  const root = (defType?.params.comps as { host?: string } | undefined)?.host
  if (!root || root === ENTITY_HOST || !Array.isArray(value)) return walk(value)
  // The pieces of these definitions belong to the piece each one makes, which its values don't say.
  let count = 0
  const out = value.map((def) => {
    if (!isNode(def) || !isNode(def.values)) return def
    const r = walk({ ...def.values, type: root })
    count += r.count
    const { type: _root, ...values } = r.value as Node
    return { ...def, values: 'type' in def.values ? { ...values, type: def.values.type } : values }
  })
  return { value: out, count }
}

/** A conversion that makes traits, with those it made put in their holder's list; what it didn't change is left as it is. */
export const withTraitsListed =
  (convert: (value: unknown, defType?: DefType) => Converted) =>
  (value: unknown, defType?: DefType): Converted => {
    const r = convert(value, defType)
    return r.count ? { value: gatherLooseTraits(r.value, defType).value, count: r.count } : r
  }
