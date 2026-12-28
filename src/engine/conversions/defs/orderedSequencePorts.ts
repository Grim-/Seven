import fs from 'node:fs'
import path from 'node:path'
import { inlineKey } from '@shared/graphTypes'
import type { Storyboard, StoryEdge, StoryNode } from '@shared/game/storyboards'
import type { VfxGraph } from '@shared/vfxGraphs'
import { storyboards } from '../../worlds/storyboards'
import { worlds } from '../../worlds/store'
import { vfxStore } from '../../vfx/store'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

interface LegacyPortRule {
  pattern: RegExp
  orderedPort: string
}

const STORYBOARD_RULES: Readonly<Record<string, LegacyPortRule>> = {
  logic_sequence: { pattern: /^then(\d+)$/, orderedPort: 'then' },
  sequence: { pattern: /^step_(\d+)$/, orderedPort: 'then' },
  selector: { pattern: /^try_(\d+)$/, orderedPort: 'try' },
  parallel: { pattern: /^branch_(\d+)$/, orderedPort: 'branches' }
}

const VFX_SEQUENCE_RULE: LegacyPortRule = { pattern: /^step(\d+)$/, orderedPort: 'then' }

/**
 * Pure direct-to-current migration helper for a single Storyboard or Logic Board:
 * rewrites legacy numbered sequence/selector/parallel ports (`then1..3`, `step_1..12`, `try_1..12`, `branch_1..8`)
 * into a single ordered port (`then`, `try`, `branches`) sorted strictly by numeric suffix `1..N`.
 */
export function upgradeStoryboardOrderedPorts(board: Storyboard): { board: Storyboard; converted: number } {
  const kindById = new Map(board.nodes.map((n) => [n.id, String(n.kind)]))
  let converted = 0

  // Group legacy numbered edges per source node so they land in exact 1..N order
  const bucketed = new Map<string, { index: number; order: number; edge: StoryEdge; orderedPort: string }[]>()
  const kept: (StoryEdge | { placeholderFor: string })[] = []
  const placedBucket = new Set<string>()

  board.edges.forEach((edge, idx) => {
    const kind = kindById.get(edge.fromNodeId)
    const rule = kind ? STORYBOARD_RULES[kind] : undefined
    const m = rule ? rule.pattern.exec(edge.fromPort) : null
    if (!rule || !m) {
      kept.push(edge)
      return
    }
    converted += 1
    const key = `${edge.fromNodeId}::${rule.orderedPort}`
    const list = bucketed.get(key) ?? []
    list.push({ index: idx, order: Number(m[1]), edge, orderedPort: rule.orderedPort })
    bucketed.set(key, list)
    if (!placedBucket.has(key)) {
      placedBucket.add(key)
      kept.push({ placeholderFor: key })
    }
  })

  let strippedBranchCount = false
  const nextNodes: StoryNode[] = board.nodes.map((n) => {
    const k = String(n.kind)
    if ((k === 'sequence' || k === 'selector' || k === 'parallel') && n.data.branchCount !== undefined) {
      strippedBranchCount = true
      const nextData = { ...n.data }
      delete nextData.branchCount
      return { ...n, data: nextData }
    }
    return n
  })

  if (converted === 0 && !strippedBranchCount) return { board, converted: 0 }

  const nextEdges: StoryEdge[] = []
  for (const item of kept) {
    if ('placeholderFor' in item) {
      const items = bucketed.get(item.placeholderFor) ?? []
      items.sort((a, b) => (a.order !== b.order ? a.order - b.order : a.index - b.index))
      for (const entry of items) {
        nextEdges.push({ ...entry.edge, fromPort: entry.orderedPort })
      }
    } else {
      nextEdges.push(item)
    }
  }

  return {
    board: { ...board, nodes: nextNodes, edges: nextEdges },
    converted: Math.max(converted, strippedBranchCount ? 1 : 0)
  }
}

/**
 * Pure direct-to-current migration helper for a single saved VFX Graph:
 * rewrites `vfx_sequence` `step1..N` edges into ordered `then` edges sorted by `1..N`,
 * and removes obsolete `steps` / `inline:steps` params on `vfx_sequence`.
 */
export function upgradeVfxOrderedPorts(graph: VfxGraph): { graph: VfxGraph; converted: number } {
  const seqIds = new Set(graph.nodes.filter((n) => n.kind === 'vfx_sequence').map((n) => n.id))
  if (!seqIds.size) return { graph, converted: 0 }

  let converted = 0
  const bucketed = new Map<string, { index: number; order: number; edge: VfxGraph['edges'][number] }[]>()
  const kept: (VfxGraph['edges'][number] | { placeholderFor: string })[] = []
  const placedBucket = new Set<string>()

  graph.edges.forEach((edge, idx) => {
    if (!seqIds.has(edge.fromNodeId)) {
      kept.push(edge)
      return
    }
    const m = VFX_SEQUENCE_RULE.pattern.exec(edge.fromPort)
    if (!m) {
      kept.push(edge)
      return
    }
    converted += 1
    const key = edge.fromNodeId
    const list = bucketed.get(key) ?? []
    list.push({ index: idx, order: Number(m[1]), edge })
    bucketed.set(key, list)
    if (!placedBucket.has(key)) {
      placedBucket.add(key)
      kept.push({ placeholderFor: key })
    }
  })

  let strippedSteps = false
  const nextNodes = graph.nodes.map((n) => {
    if (!seqIds.has(n.id)) return n
    if (!('steps' in n.params) && !(inlineKey('steps') in n.params)) return n
    strippedSteps = true
    const params = { ...n.params }
    delete params.steps
    delete params[inlineKey('steps')]
    return { ...n, params }
  })

  if (converted === 0 && !strippedSteps) return { graph, converted: 0 }

  const nextEdges: VfxGraph['edges'] = []
  for (const item of kept) {
    if ('placeholderFor' in item) {
      const items = bucketed.get(item.placeholderFor) ?? []
      items.sort((a, b) => (a.order !== b.order ? a.order - b.order : a.index - b.index))
      for (const entry of items) {
        nextEdges.push({ ...entry.edge, fromPort: VFX_SEQUENCE_RULE.orderedPort })
      }
    } else {
      nextEdges.push(item)
    }
  }

  return {
    graph: { ...graph, nodes: nextNodes, edges: nextEdges },
    converted: Math.max(converted, strippedSteps ? 1 : 0)
  }
}

interface BoardTarget {
  worldId: string
  label: string
  file: string
  board: Storyboard
}

function boardTargets(): BoardTarget[] {
  const out: BoardTarget[] = []
  for (const b of storyboards.list('')) {
    if (upgradeStoryboardOrderedPorts(b).converted > 0) {
      out.push({ worldId: '', label: `${b.title} (board)`, file: storyboards.fileFor('', b.id), board: b })
    }
  }
  for (const w of worlds.list()) {
    for (const b of storyboards.list(w.id)) {
      if (upgradeStoryboardOrderedPorts(b).converted > 0) {
        out.push({ worldId: w.id, label: `${w.name}: ${b.title}`, file: storyboards.fileFor(w.id, b.id), board: b })
      }
    }
  }
  return out
}

function vfxTargets(): Array<{ label: string; file: string; graph: VfxGraph }> {
  return vfxStore
    .listCustom()
    .filter((g) => upgradeVfxOrderedPorts(g).converted > 0)
    .map((g) => ({ label: `${g.name} (VFX)`, file: vfxStore.file(g.id), graph: g }))
}

registerConversion({
  id: 'ordered-sequence-ports-v1',
  domain: 'ordered-sequence-ports',
  title: 'Sequence, Selector & Parallel nodes move to ordered step ports',
  description:
    'Sequence, Selector, and Parallel nodes now use a single ordered step port (Then / Try in Order / Run Together) instead of fixed numbered ports (Then 1..3, Step 1..N). Existing wires keep their exact 1..N execution order.',
  inspect() {
    const boards = boardTargets()
    const effects = vfxTargets()
    if (!boards.length && !effects.length) return null
    return {
      affects: [
        ...boards.map((b) => `${b.label} → ordered step port`),
        ...effects.map((e) => `${e.label} → ordered Then port`)
      ]
    }
  },
  collectBackup() {
    const files = [...new Set([...boardTargets().map((b) => b.file), ...vfxTargets().map((e) => e.file)])].filter((f) =>
      fs.existsSync(f)
    )
    return files.map((file) => ({ name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) }))
  },
  apply() {
    const boards = boardTargets()
    const effects = vfxTargets()
    let updatedBoards = 0
    let updatedEffects = 0

    for (const item of boards) {
      const { board: upgraded } = upgradeStoryboardOrderedPorts(item.board)
      storyboards.save(item.worldId, upgraded, item.board.id)
      const verified = storyboards.get(item.worldId, upgraded.id)
      if (!verified || upgradeStoryboardOrderedPorts(verified).converted > 0) {
        throw new Error(`Could not verify upgraded ordered ports on "${item.label}".`)
      }
      updatedBoards += 1
    }

    for (const item of effects) {
      const { graph: upgraded } = upgradeVfxOrderedPorts(item.graph)
      vfxStore.save(upgraded)
      const verified = vfxStore.listCustom().find((g) => g.id === upgraded.id)
      if (!verified || upgradeVfxOrderedPorts(verified).converted > 0) {
        throw new Error(`Could not verify upgraded ordered ports on "${item.label}".`)
      }
      updatedEffects += 1
    }

    const parts: string[] = []
    if (updatedBoards) parts.push(`${updatedBoards} ${updatedBoards === 1 ? 'board' : 'boards'}`)
    if (updatedEffects) parts.push(`${updatedEffects} VFX ${updatedEffects === 1 ? 'graph' : 'graphs'}`)
    return { summary: `Upgraded ${parts.join(' and ')} to ordered step ports.` }
  }
})
