import { validateMapGraphReferences } from '@shared/mapGen/validateRefs'
import { registerMapGenGraphCheck } from '../registry'

registerMapGenGraphCheck({
  id: 'missing-refs',
  order: 15,
  check: (graph) =>
    // Unknown node kinds are already reported by generic `missing-nodes`, so only surface domain references here.
    validateMapGraphReferences(graph)
      .filter((issue) => issue.kind !== 'node')
      .map((issue) => ({
        key: issue.key,
        severity: issue.severity,
        message: issue.message,
        nodeId: issue.nodeId
      }))
})
