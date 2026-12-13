import { noteFailure } from '../util/report'
import { sessionAgentSheets, type ReasoningStyle } from '@shared/types'
import { characterMindFor } from '../library/sheets'
import type { ModelHost } from '../model/host'
import type { ModelRegistry } from '../model/registry'
import type { AgentRegistry } from '../agents/registry'
import type { SessionStore } from '../sessions/store'
import { ToolError } from '../tools/types'
import { styles } from './styles'

let deps: { host: ModelHost; models: ModelRegistry; agents: AgentRegistry; sessions: SessionStore } | null = null

export function setupReasoner(d: { host: ModelHost; models: ModelRegistry; agents: AgentRegistry; sessions: SessionStore }): void {
  deps = d
}

export function styleNames(): string {
  return styles
    .list()
    .map((s) => s.name)
    .join(', ')
}

/** The style a character sheet thinks in, when the reasoning is being done as that character. */
function sheetStyle(ref: string): string | null {
  return characterMindFor([ref])?.reasoningStyle ?? null
}

export function styleFor(agentId: string, sessionId: string | null, sheetRef?: string | null): ReasoningStyle | null {
  if (!deps) return null
  const agent = deps.agents.getOrDefault(agentId)
  let chosen: string | null = null
  let sessionScene: ReturnType<SessionStore['get']>['scene'] = null
  try {
    const meta = sessionId ? deps.sessions.get(sessionId) : null
    chosen = meta?.reasoningStyle ?? null
    sessionScene = meta?.scene ?? null
  } catch (err) {
    noteFailure(err, 'memory', "Could not read the chat's reasoning style")
    chosen = null
  }
  const sheetStyleOfAgent = characterMindFor(sessionAgentSheets(agent, sessionScene))?.reasoningStyle ?? null
  const ref = (sheetRef ? sheetStyle(sheetRef) : null) ?? chosen ?? sheetStyleOfAgent ?? agent.reasoningStyle ?? null
  // Nothing set means no style, not the first one in the list: a style nobody picked is not this agent's way of thinking.
  if (!ref) return null
  const style = styles.find(ref)
  if (!style)
    throw new ToolError(
      chosen
        ? `The reasoning style "${ref}" picked for this chat no longer exists. Think it through in your own words this time, and ask the user to pick another style for this chat${styleNames() ? ` (${styleNames()})` : ''}.`
        : `The reasoning style "${ref}" no longer exists. Think it through in your own words this time, and ask the user to pick another style${styleNames() ? ` (${styleNames()})` : ''} in Agents.`
    )
  return style
}

/** How to think it through when no style is set anywhere. */
export const PLAIN_THINKING = 'Think it through step by step, then decide.'

export function styleBrief(style: ReasoningStyle | null): string {
  const voices = style?.voices.length ? `\nVoices in the room:\n${style.voices.map((v) => `- ${v.label}: ${v.line}`).join('\n')}` : ''
  const constraints = style?.constraints?.trim() ? `\nOutput & voice constraints (filter your conclusion and reply strictly through these):\n${style.constraints.trim()}` : ''
  return `${style ? `Style: ${style.name}. ` : ''}${style?.instruction ?? PLAIN_THINKING}${voices}${constraints}`
}
