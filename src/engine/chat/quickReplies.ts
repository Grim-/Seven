import type { ChatMessage } from '@shared/types'
import { ApiChat } from '../model/apiChat'
import type { ModelHost } from '../model/host'
import type { ModelRegistry } from '../model/registry'
import type { AgentRegistry } from '../agents/registry'
import type { SessionStore } from '../sessions/store'

const MAX_REPLIES = 4
const MAX_REPLY_CHARS = 100
const CONTEXT_MESSAGES = 6
const PER_MESSAGE_CHARS = 900

const SYSTEM_PROMPT = [
  'Suggest 3 short, varied follow-up replies the user could send next in this conversation.',
  'Output ONLY the replies, one per line.',
  'No numbering, no bullets, no quotes, no preamble, no labels.',
  'Each reply should be natural plain text, concise (under 12 words), and directly relevant to the last assistant message.'
].join(' ')

/** Parses plain-text lines returned by the quick-reply generator into 0..4 clean suggestions. */
export function parseQuickReplies(raw: string): string[] {
  const cleaned = raw.replace(/```[\s\S]*?```/g, (m) => m.replace(/^```[\w-]*\s*|\s*```$/g, '')).trim()
  if (!cleaned) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of cleaned.split(/\r?\n/)) {
    let text = line
      .trim()
      .replace(/^(?:[-*•–—]+|\d+[.)\]])\s*/, '')
      .trim()
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
      text = text.slice(1, -1).trim()
    }
    if (!text || text.length < 2 || text.length > MAX_REPLY_CHARS) continue
    if (/^(here are|sure|quick replies|suggestions?)\b/i.test(text) && text.endsWith(':')) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(text)
    if (out.length >= MAX_REPLIES) break
  }
  return out
}

function messageText(m: ChatMessage): string {
  return m.parts
    .map((p) => (p.type === 'text' ? p.text : ''))
    .join('')
    .trim()
}

export interface QuickReplyDeps {
  sessions: SessionStore
  agents: AgentRegistry
  models: ModelRegistry
  host: ModelHost
}

export async function generateQuickReplies(sessionId: string, deps: QuickReplyDeps): Promise<{ messageId: string; replies: string[] }> {
  const { sessions, agents, models, host } = deps
  const session = sessions.get(sessionId)
  const messages = sessions.messages(sessionId)
  const last = messages[messages.length - 1]
  if (!last || last.role !== 'assistant' || last.status !== 'complete') {
    return { messageId: '', replies: [] }
  }
  const lastText = messageText(last)
  if (!lastText) return { messageId: last.id, replies: [] }

  const agent = agents.getOrDefault(session.agentId)
  const agentModel = agent.modelId ? models.list().find((m) => m.id === agent.modelId) ?? null : null
  const hostState = host.getState()
  const fallbackRemote = models
    .list()
    .filter((m) => m.remote && m.remote.category !== 'image' && m.remote.hasKey)
    .sort((a, b) => Number(Boolean(b.favourite)) - Number(Boolean(a.favourite)) || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))[0]

  let target: (() => ReturnType<ModelHost['serverTarget']>) | ReturnType<ModelRegistry['remoteTarget']>
  if (agentModel?.remote && agentModel.remote.category !== 'image' && agentModel.remote.hasKey) {
    target = models.remoteTarget(agentModel.id)
  } else if (hostState.modelId && hostState.status === 'ready') {
    target = () => host.serverTarget()
  } else if (fallbackRemote) {
    target = models.remoteTarget(fallbackRemote.id)
  } else {
    return { messageId: last.id, replies: [] }
  }

  const recent = messages
    .slice(-CONTEXT_MESSAGES)
    .map((m) => {
      const text = messageText(m)
      if (!text) return ''
      const clipped = text.length > PER_MESSAGE_CHARS ? `${text.slice(0, PER_MESSAGE_CHARS)}…` : text
      return `${m.role === 'user' ? 'User' : agent.name}: ${clipped}`
    })
    .filter(Boolean)
    .join('\n\n')

  if (!recent) return { messageId: last.id, replies: [] }

  const chat = new ApiChat(target, SYSTEM_PROMPT)
  if (chat.local) await host.lendSlot()
  const raw = await chat.prompt(`${recent}\n\nSuggest 3 short replies the User could send next:`, {
    maxTokens: 160,
    temperature: 0.7,
    maxRounds: 1
  })
  return { messageId: last.id, replies: parseQuickReplies(raw) }
}
