import { inlineKey, nodeInputs } from '../../graphTypes'
import { readMapRef, writeMapRef } from '../../mapGen/mapRef'
import { cleanDestination, repointDestination } from '../crossing'
import { logicNodeRegistry } from '../logicBoards/nodes'
import { BUFF_TEMPLATES, CREATURE_TEMPLATES, DAMAGE_TYPES, ITEM_TEMPLATES } from '../templateKinds'
import { STORY_NODE_BY_KIND } from './catalog'
import { mapExports, type ExportContext, type ExportRef, type ExportVisit } from './exports'
import type { Storyboard } from './types'

const LOGIC_PORT_KIND: Record<string, string> = {
  item: ITEM_TEMPLATES,
  buff: BUFF_TEMPLATES,
  damageType: DAMAGE_TYPES,
  creature: CREATURE_TEMPLATES,
  lootTable: 'loot_table',
  faction: 'faction',
  mapGraph: 'mapgraph',
  storyboardRef: 'storyboard'
}

/** A Logic Board value of a port type as stored, pointing at what `visit` answers for the entry it names; the same value when it names none or stays. */
function repointed(type: string, value: unknown, visit: ExportVisit): unknown {
  if (type === 'destination') {
    const to = cleanDestination(value)
    const next = to && repointDestination(to, (id, kind) => (id ? visit({ kind, id }) : id))
    return next === to ? value : next
  }
  if (typeof value !== 'string' || !value.trim()) return value
  if (type === 'mapRef') {
    const ref = readMapRef(value)
    if (ref?.kind !== 'blueprint') return value
    const map = visit({ kind: 'map', id: ref.map })
    return map && map !== ref.map ? writeMapRef({ ...ref, map }) : value
  }
  const kind = LOGIC_PORT_KIND[type]
  const id = value.trim()
  const next = kind ? visit({ kind, id }) : null
  return next && next !== id ? next : value
}

/** Runs `visit` over every reference the board's nodes declare (both Storyboard `exports` and typed Logic Board ports), returning the re-pointed board. */
export function mapBoardExports(board: Storyboard, ctx: ExportContext, visit: ExportVisit): Storyboard {
  let changed = false
  const nodes = board.nodes.map((node) => {
    // 1. Typed Logic Board nodes (`logicNodeRegistry`) — walk every Kind-typed inline port value
    const logicDef = logicNodeRegistry.get(node.kind)
    if (logicDef) {
      const rawData = (node.data ?? {}) as Record<string, unknown>
      let nextData: Record<string, unknown> | null = null
      for (const inp of nodeInputs(logicDef, rawData)) {
        const key = inlineKey(inp.id)
        const next = repointed(inp.type.type, rawData[key], visit)
        if (next !== rawData[key]) {
          nextData ??= { ...rawData }
          nextData[key] = next
        }
      }
      if (nextData) {
        changed = true
        return { ...node, data: nextData as typeof node.data }
      }
      return node
    }

    // 2. Storyboard nodes (`STORY_NODE_BY_KIND`) — unchanged
    const fields = STORY_NODE_BY_KIND[node.kind]?.exports
    if (!fields) return node
    const data = mapExports(node.data, fields, ctx, visit)
    if (data === node.data) return node
    changed = true
    return { ...node, data }
  })
  const properties = board.properties?.map((p) => {
    const value = repointed(p.type, p.value, visit)
    if (value === p.value) return p
    changed = true
    return { ...p, value }
  })
  return changed ? { ...board, nodes, ...(properties ? { properties } : {}) } : board
}

/** Every entry the board's nodes need, by Kind and id, once each. */
export function boardExportRefs(board: Storyboard, ctx: ExportContext): ExportRef[] {
  const out: ExportRef[] = []
  const seen = new Set<string>()
  mapBoardExports(board, ctx, (ref) => {
    const key = `${ref.kind}/${ref.id}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(ref)
    }
    return ref.id
  })
  return out
}
