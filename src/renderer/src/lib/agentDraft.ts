import { CORE_MODULES } from '@shared/toolnames'
import { DEFAULT_LIBRARY_ACCESS, type AgentDraft, type AgentProfile } from '@shared/types'

/** A fresh agent, as the Agents view starts one. */
export const BLANK_AGENT: AgentDraft = {
  name: 'New agent',
  description: '',
  modelId: null,
  systemPrompt: '',
  sampling: {},
  workspace: null,
  modules: [...CORE_MODULES, 'ui'],
  permissionMode: 'ask'
}

/** An agent as an editable draft, with every list and record copied so editing one never touches the saved agent. */
export function agentToDraft(agent: AgentProfile): AgentDraft {
  return {
    id: agent.id,
    name: agent.name,
    description: agent.description,
    modelId: agent.modelId,
    systemPrompt: agent.systemPrompt,
    sampling: { ...agent.sampling },
    workspace: agent.workspace,
    modules: [...agent.modules],
    permissionMode: agent.permissionMode,
    context: { ...agent.context },
    look: { ...agent.look },
    toolsets: [...(agent.toolsets ?? [])],
    private: agent.private === true,
    incognito: agent.incognito === true,
    roleplay: agent.roleplay === true,
    theme: agent.theme ?? null,
    voice: agent.voice ?? null,
    readAloud: agent.readAloud === true,
    offTools: [...(agent.offTools ?? [])],
    reasoningStyle: agent.reasoningStyle ?? null,
    thinking: agent.thinking ?? null,
    toolChoice: agent.toolChoice ?? null,
    mindAuto: agent.mindAuto,
    remindEvery: agent.remindEvery,
    maxToolRounds: agent.maxToolRounds,
    sheet: agent.sheet ?? null,
    sheets: agent.sheets ? [...agent.sheets] : undefined,
    player: agent.player ?? null,
    relationships: [...(agent.relationships ?? [])],
    library: { ...DEFAULT_LIBRARY_ACCESS, ...agent.library, hidden: [...(agent.library?.hidden ?? [])] }
  }
}
