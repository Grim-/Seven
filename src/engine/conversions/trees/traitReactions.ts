import '@shared/game/components'
import { createComponent, type ComponentDef, type ComponentRecord } from '@shared/game/core'
import type { DefType } from '@shared/game/defs'
import { childrenOf, isNode, isRecordNode, paramsOf, stateOf, type Converted, type Node } from './pieceLists'

/** What a trait held for its one signal before it could hold reactions; these move into a reaction. */
const MOVED = ['signal', 'when', 'target', 'chance', 'cooldown']
/** Pieces that hold reactions; a reaction anywhere else gets a trait of its own. */
const HOLDERS = new Set(['trait', 'buff'])

const without = (n: Node, keys: string[]): Node => Object.fromEntries(Object.entries(n).filter(([k]) => !keys.includes(k)))
const isPiece = (v: unknown, type: string): v is Node => isNode(v) && v.type === type
const isOldTrait = (v: unknown): v is Node => isPiece(v, 'trait') && MOVED.some((k) => k in paramsOf(v))
/** An effect on a lane (runs when its holder fires), as opposed to a passive part. */
const onLane = (v: unknown): boolean => isNode(v) && typeof paramsOf(v).on === 'string'

const recordOf = (def: ComponentDef): ComponentRecord => {
  const made = createComponent(def)
  if (!made) throw new Error('Could not build the ' + def.type + ' piece.')
  return made.toJSON()
}

function reactionOf(asRecord: boolean, params: Node, effects: unknown[], state: Node): unknown {
  const def = { type: 'reaction', id: String(params.id || params.signal || ''), ...params }
  if (!asRecord) return { ...def, comps: effects }
  const record = recordOf(def)
  return { ...record, state: { ...record.state, ...state }, comps: effects }
}

/** A trait with its own signal: the signal and what it ran become one reaction inside it. */
function convertTrait(trait: Node): Node {
  const params = paramsOf(trait)
  const asRecord = isRecordNode(trait)
  const children = childrenOf(trait)
  const effects = children.filter(onLane)
  const parts = children.filter((c) => !onLane(c))
  const consume = params.consume === 'cooldown' ? 'none' : params.consume
  const kept = { ...without(params, MOVED), ...(consume !== undefined ? { consume } : {}) }
  const signal = String(params.signal || '').trim()
  const moved = Object.fromEntries(MOVED.filter((k) => k in params).map((k) => [k, params[k]]))
  const cooldownLeft = stateOf(trait).cooldownLeft
  const reaction = signal ? [reactionOf(asRecord, moved, effects, typeof cooldownLeft === 'number' ? { cooldownLeft } : {})] : effects
  const comps = [...parts, ...reaction]
  if (!asRecord) return { ...without(trait, MOVED), ...kept, comps }
  return { ...trait, params: kept, state: without(stateOf(trait), ['cooldownLeft']), comps }
}

/** A reaction that stood on its own on a character or object goes into a trait named after it. */
function wrapReaction(reaction: Node): Node {
  const params = paramsOf(reaction)
  const id = String(params.id || params.signal || 'reaction')
  const def = { type: 'trait', id, label: id }
  return isRecordNode(reaction) ? { ...recordOf(def), comps: [reaction] } : { ...def, comps: [reaction] }
}

function walk(value: unknown, holder: string | null): Converted {
  if (Array.isArray(value)) {
    let count = 0
    const out = value.map((v) => {
      const r = walk(v, holder)
      count += r.count
      return r.value
    })
    return { value: out, count }
  }
  if (!isNode(value)) return { value, count: 0 }
  let count = 0
  let node = value
  if (isOldTrait(node)) {
    node = convertTrait(node)
    count++
  }
  if (holder !== null && isPiece(node, 'reaction') && !HOLDERS.has(holder)) {
    node = wrapReaction(node)
    count++
  }
  const type = typeof node.type === 'string' ? node.type : ''
  const out: Node = {}
  for (const [key, v] of Object.entries(node)) {
    const r = walk(v, key === 'comps' || key === 'components' ? type : null)
    count += r.count
    out[key] = r.value
  }
  return { value: out, count }
}

/** One definition: its `values` are its root piece's params and pieces, so a trait definition with its own signal gets a reaction too. */
function convertDef(def: unknown, root: string): Converted {
  if (!isNode(def) || !isNode(def.values)) return walk(def, null)
  const asPiece = { type: root, ...def.values }
  const old = isOldTrait(asPiece)
  const r = walk(old ? convertTrait(asPiece) : asPiece, null)
  return { value: { ...def, values: without(r.value as Node, ['type']) }, count: r.count + (old ? 1 : 0) }
}

/** Walks any stored value: traits with their own signal get a reaction, and loose reactions get a trait. */
export function convertTraitReactions(value: unknown, defType?: DefType): Converted {
  const root = (defType?.params.comps as { host?: string } | undefined)?.host
  if (!root || !Array.isArray(value)) return walk(value, null)
  let count = 0
  const out = value.map((def) => {
    const r = convertDef(def, root)
    count += r.count
    return r.value
  })
  return { value: out, count }
}
