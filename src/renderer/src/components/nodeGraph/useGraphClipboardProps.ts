import { useCallback } from 'react'
import { toast } from '../../store/toasts'
import type { Point2D } from '../canvasEditor'
import { buildGraphPaste, copyGraphNodes, useGraphClipboard, type ClipboardEdge, type ClipboardNode } from './graphClipboard'

/** What `NodeGraphEditor`'s `clipboard` prop takes. */
export interface GraphClipboardProps {
  onCopyNodes: (ids: readonly string[]) => void
  onPasteNodes: (atWorld?: Point2D | null) => readonly string[]
  onDuplicateNodes: (ids: readonly string[]) => readonly string[]
  canPaste: boolean
}

const plural =(n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Copy / paste / duplicate for a node editor: spread the result onto `NodeGraphEditor`.
 * `insert` adds the fresh copies to the editor's graph (as one undo step) and returns the new node ids to select.
 */
export function useGraphClipboardProps<N extends ClipboardNode, E extends ClipboardEdge>({
  scope,
  nodes,
  edges,
  insert
}: {
  scope: string
  nodes: readonly N[]
  edges: readonly E[]
  insert: (pasted: { nodes: N[]; edges: E[]; idMap: Map<string, string> }) => readonly string[]
}): GraphClipboardProps {
  const canPaste = useGraphClipboard((s) => s.payload?.scope === scope)

  const onCopyNodes = useCallback(
    (ids: readonly string[]) => {
      const { nodeCount, edgeCount } = copyGraphNodes(scope, nodes, edges, ids)
      if (nodeCount) toast.info('Copied', `${plural(nodeCount, 'node')}${edgeCount ? ` & ${plural(edgeCount, 'wire')}` : ''}`)
    },
    [scope, nodes, edges]
  )

  const onPasteNodes = useCallback(
    (atWorld?: Point2D | null): readonly string[] => {
      const built = buildGraphPaste<N, E>(scope, atWorld)
      if (!built) return []
      return insert(built)
    },
    [scope, insert]
  )

  const onDuplicateNodes = useCallback(
    (ids: readonly string[]): readonly string[] => (copyGraphNodes(scope, nodes, edges, ids).nodeCount ? onPasteNodes(null) : []),
    [scope, nodes, edges, onPasteNodes]
  )

  return { onCopyNodes, onPasteNodes, onDuplicateNodes, canPaste }
}
