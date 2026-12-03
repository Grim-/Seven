import { t } from '@shared/lang'
import { schemaSources } from '../../engine/tools/schemaSources'
import { fieldGuide } from '../../engine/tools/signature'
import { moduleOnForAgent } from '../../engine/modules/isOn'
import type { JsonObjectSchema } from '../../engine/tools/schema'
import { str, type ToolDef } from '../../engine/tools/types'
import { closestIds, matchById, toolEmpty, toolFail, toolOk } from '../../engine/tools/reply'

const onFor = (agentId: string | null) => (module: string) => moduleOnForAgent(module, agentId)

const scopeIds = (agentId: string | null): string[] => schemaSources().filter((s) => s.entries(onFor(agentId)).length).map((s) => s.id)

const inspectParams = (scopes: string[]): JsonObjectSchema => ({
  type: 'object',
  properties: {
    scope: scopes.length
      ? { enum: scopes, description: 'Schema registry scope to inspect' }
      : { type: 'string', description: 'Schema registry scope to inspect' },
    names: { type: ['array', 'null'], items: { type: 'string' }, description: 'Entry names to inspect in detail; null lists all entries in the scope' }
  },
  required: ['scope']
})

export const INSPECT_SCHEMA: ToolDef = {
  name: 'inspect_schema',
  group: 'core',
  category: 'Search & Read',
  needsWorkspace: false,
  intent: 'Discover available structured schema entries in a scope, or read the exact parameter shape for specific entries before using them.',
  params: inspectParams([]),
  forAgent: (scope) => ({ params: inspectParams(scopeIds(scope.agentId)) }),
  async execute(p, ctx) {
    const rawScope = str(p, 'scope').trim()
    const activeScopes = scopeIds(ctx.agentId)
    const source = matchById(rawScope, schemaSources(), (s) => [s.id])
    if (!source) {
      throw toolFail({
        error: t('tool.error.not_found', { what: 'scope', query: rawScope }),
        closest: closestIds(rawScope, activeScopes),
        valid: activeScopes,
        fix: t('tool.core.schema.scope_fix')
      })
    }
    const entries = source.entries(onFor(ctx.agentId))
    const names = Array.isArray(p.names) ? p.names.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : []
    if (!names.length) {
      if (!entries.length) {
        return toolEmpty({
          empty: t('tool.core.schema.empty', { scope: source.id }),
          fix: t('tool.core.schema.empty_fix')
        })
      }
      return toolOk({
        ok: t('tool.core.schema.listed', { count: entries.length, scope: source.id }),
        body: entries.map((e) => `- ${e.name}: ${e.summary}`).join('\n')
      })
    }
    const entryNames = entries.map((e) => e.name)
    const guides = names.map((n) => {
      const entry = matchById(n, entries, (e) => [e.name])
      if (!entry) {
        throw toolFail({
          error: t('tool.error.not_found', { what: `entry in scope "${source.id}"`, query: n }),
          closest: closestIds(n, entryNames),
          valid: entryNames,
          fix: t('tool.core.schema.entry_fix', { scope: source.id })
        })
      }
      return fieldGuide(entry.name, entry.summary, entry.params)
    })
    return toolOk({
      ok: t('tool.core.schema.detailed', { count: guides.length, scope: source.id }),
      body: guides.join('\n')
    })
  }
}
