import '@shared/game/components'
import { createComponent, type ComponentDef, type ComponentRecord } from '@shared/game/core'
import { childrenOf, isNode, isPieceOf, isRecordNode, paramsOf, stateOf, walkPieceLists, type Converted, type Node } from './pieceLists'

const MERGED = new Set(['classes', 'skills'])
const isMerged = isPieceOf(MERGED)
const isProgression = isPieceOf(new Set(['progression']))
/** A Progression from before the merge: it still names an XP curve. */
const isOldProgression = (v: unknown): boolean => isProgression(v) && 'curve' in paramsOf(v)
const isOld = (v: unknown): boolean => isMerged(v) || isOldProgression(v)

const count = (v: unknown, fallback: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
const numbers = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(isNode(v) ? v : {}).flatMap(([k, n]) => (Number.isFinite(Number(n)) && Number(n) !== 0 ? [[k, Number(n)]] : [])))
const without = (n: Node, ...keys: string[]): Node => Object.fromEntries(Object.entries(n).filter(([k]) => !keys.includes(k)))

/** A held class keeps its level, rewards state and id; its own XP goes (levels come from the one pool now). */
function classChild(child: unknown): unknown {
  if (!isNode(child)) return child
  return isRecordNode(child) ? { ...child, params: without(child.params as Node, 'xp') } : without(child, 'xp')
}

const recordOf = (def: ComponentDef): ComponentRecord => {
  const made = createComponent(def)
  if (!made) throw new Error('Could not build the ' + def.type + ' piece.')
  return made.toJSON()
}

/** One list of pieces: Progression, Classes and Skills become one Progression at the first one's place. */
function convertList(items: unknown[]): unknown[] {
  const old = items.filter((v) => isOld(v) || isProgression(v)) as Node[]
  const find = (type: string) => old.find((n) => n.type === type)
  const progression = find('progression')
  const classes = find('classes')
  const skills = find('skills')
  const held = classes ? childrenOf(classes).map(classChild) : []
  const spent = held.reduce<number>((n, c) => n + (isNode(c) ? Math.max(1, Math.floor(count(paramsOf(c).level, 1))) : 0), 0)
  const p = progression ? paramsOf(progression) : {}
  const params: Node = {
    level: Math.max(1, Math.floor(count(p.level, 1)), spent),
    xp: Math.max(0, Math.floor(count(p.xp, 0))),
    bonuses: skills ? numbers(paramsOf(skills).ranks) : {}
  }
  const asRecords = old.some(isRecordNode)
  const merged = (): unknown => {
    if (!asRecords) return { type: 'progression', ...params, ...(held.length ? { comps: held } : {}) }
    const record = recordOf({ type: 'progression', ...params })
    const uid = [progression, classes, skills].find((n) => n && isRecordNode(n))?.uid
    return {
      ...record,
      uid: typeof uid === 'string' ? uid : record.uid,
      state: { ...record.state, ...(classes ? without(stateOf(classes), 'intervals') : {}) },
      comps: held
    }
  }
  let placed = false
  return items.flatMap((item) => {
    if (!old.includes(item as Node)) return [item]
    if (placed) return []
    placed = true
    return [merged()]
  })
}

/** Walks any stored value and merges Progression, Classes and Skills in every piece list. */
export function convertProgressionPieces(value: unknown): Converted {
  return walkPieceLists(value, isOld, convertList)
}

/** Class definitions drop their XP curve: classes no longer level on their own. */
export function dropClassCurves(defs: Record<string, unknown>[]): Converted {
  let n = 0
  const value = defs.map((def) => {
    if (!isNode(def.values) || !('curve' in def.values)) return def
    n++
    return { ...def, values: without(def.values, 'curve') }
  })
  return { value, count: n }
}
