import { mapGenCodeConflicts } from '@shared/extensions/mapGen/materials'
import { registerMapGenGraphCheck } from '../registry'

registerMapGenGraphCheck({
  id: 'code-conflicts',
  order: 5,
  check: () =>
    mapGenCodeConflicts().map((c) => ({
      key: `code:${c.registry}:${c.id}`,
      severity: 'error' as const,
      message: `“${c.id}” was not added: code ${c.code} already belongs to “${c.takenBy}”.`
    }))
})
