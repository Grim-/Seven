import { inlineKey, nodeInputs } from '../../graphTypes'
import { readMapRef, writeMapRef } from '../../mapGen/mapRef'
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
        const val = rawData[key]
        if (typeof val !== 'string' || !val.trim()) continue

        if (inp.type.type === 'mapRef') {
          const ref = readMapRef(val)
          if (ref?.kind === 'blueprint') {
            const nextId = visit({ kind: 'map', id: ref.map })
            if (nextId && nextId !== ref.map) {
              nextData ??= { ...rawData }
              nextData[key] = writeMapRef({ kind: 'blueprint', map: nextId })
            }
          }
          continue
        }

        const exportKind = LOGIC_PORT_KIND[inp.type.type]
        if (exportKind) {
          const nextId = visit({ kind: exportKind, id: val.trim() })
          if (nextId && nextId !== val.trim()) {
            nextData ??= { ...rawData }
            nextData[key] = nextId
          }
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
  return changed ? { ...board, nodes } : board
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
