import type { FrozenTool } from '../sessions/store'
import { extraToolsFor } from './extra'
import { findTool } from './registry'
import { ToolError, toolIntent, type ToolDef } from './types'

export function freezeTool(tool: ToolDef): FrozenTool {
  return { name: tool.name, group: tool.group, description: toolIntent(tool), params: tool.params }
}

/** The tool as it was frozen, run by whatever does that job in this chat now. */
export function thawTool(frozen: FrozenTool, sessionId: string): ToolDef {
  const now = findTool(frozen.name) ?? extraToolsFor(sessionId).find((t) => t.name === frozen.name)
  return {
    ...(now ?? {
      needsWorkspace: false,
      execute: async () => {
        throw new ToolError(`${frozen.name} is no longer available.`)
      }
    }),
    name: frozen.name,
    group: frozen.group,
    intent: frozen.description,
    params: frozen.params
  }
}
