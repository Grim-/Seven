import type { ToolDef } from './types'

type ExtraTools = (sessionId: string) => ToolDef[]

const providers = new Set<ExtraTools>()

/**
 * Tools that exist only while something is waiting on this chat, such as a storyboard run asking
 * the agent for an answer. Each one is made for that request and holds its id itself.
 */
export function registerExtraTools(provide: ExtraTools): void {
  providers.add(provide)
}

export function extraToolsFor(sessionId: string): ToolDef[] {
  const out: ToolDef[] = []
  for (const provide of providers) out.push(...provide(sessionId))
  return out
}
