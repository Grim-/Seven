import { inlineKey, nodeInputs } from '../../graphTypes'
import type { Storyboard } from '../storyboards/types'
import { logicNodeRegistry } from './nodes'
import { FLAG_OF } from './nodes/parts'
import { storyboardToLogicGraphDoc } from './graphDoc'

/**
 * The World's flags a Logic Board's nodes name, sorted. Left out: a flag of one thing (On is wired), and one whose name
 * comes over a wire, only known when it runs.
 */
export function boardFlags(board: Storyboard): string[] {
  const { nodes, edges } = storyboardToLogicGraphDoc(board)
  const wired = new Set(edges.map((e) => `${e.toNodeId}:${e.toPort}`))
  const found = new Set<string>()
  for (const node of nodes) {
    const def = logicNodeRegistry.get(node.kind)
    if (!def) continue
    const inputs = nodeInputs(def, node.params)
    if (inputs.includes(FLAG_OF) && wired.has(`${node.id}:${FLAG_OF.id}`)) continue
    for (const { id, flagKey } of inputs) {
      const name = node.params[inlineKey(id)] ?? node.params[id]
      if (flagKey && !wired.has(`${node.id}:${id}`) && typeof name === 'string' && name.trim()) found.add(name.trim())
    }
  }
  return [...found].sort()
}
