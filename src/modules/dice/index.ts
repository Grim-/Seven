import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { roll } from './dice'

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: { add(tool: ToolDef): void }): void {
      tools.add({
        name: 'roll',
        group: 'dice',
        needsWorkspace: false,
        command: true,
        maxRepeats: 20,
        activity: () => 'rolling dice',
        description: 'Roll dice for real. dice is like "1d20", "2d6+3", "4d6kh3" (keep highest), "2d20kl1" (keep lowest), "3d6!" (exploding), "d%". why is shown with the result.',
        params: {
          type: 'object',
          properties: {
            dice: { type: 'string' },
            why: { type: ['string', 'null'], description: 'What the roll is for' }
          }
        },
        execute: async (params) => {
          try {
            const r = roll(sdk.params.str(params, 'dice'))
            const why = sdk.params.optStr(params, 'why')
            return `${why ? `${why}: ` : ''}${r.expr} = ${r.total} (${r.detail})`
          } catch (err) {
            throw new sdk.ToolError(err instanceof Error ? err.message : String(err))
          }
        }
      })
    }
  }

export default factory
