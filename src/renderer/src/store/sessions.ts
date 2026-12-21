import { failed } from '../lib/notify'
import { noteFailure } from './problems'
import { create } from 'zustand'
import type { AssetMeta, ChatMessage, ContextSummary, ContextUsage, PermissionMode, SessionMeta, ThinkingLevel, ToolChoiceMode, TodoItem, TodoList, ToolPart } from '@shared/types'
import { engine } from '../lib/ipc'
import { DEFAULT_AGENT_ID } from './agents'
import { importPaths } from '../lib/importFiles'
import type { Conversation } from '../lib/conversation'
import { dropSendOffer } from '../lib/composer'
import type { ChatElement } from '@shared/chatElements'
import { usePanel } from './panel'
import { appendText, createSessionGuard, pendingFrom, upsertPart } from './sessionStateHelpers'

const PENDING_ID = '__pending__'
const guard = createSessionGuard()
const NO_FILES: AssetMeta[] = []
const NO_ELEMENTS: ChatElement[] = []

/** True while a locally-created session has not yet appeared in an engine `sessions.changed` broadcast. */
export function isNewlyCreatedSession(id: string | null): boolean {
  return guard.isNewlyCreated(id)
}

export interface ChatDraft {
  agentId: string
  style: string | null
  thinking: ThinkingLevel | null
  toolChoice: ToolChoiceMode | null
  files: AssetMeta[]
  elements: ChatElement[]
  usage: ContextUsage | null
}

interface SessionsState {
  list: SessionMeta[]
  drafts: Record<string, ChatDraft>
  defaultAgentId: string
  messages: Record<string, ChatMessage[]>
  running: Record<string, boolean>
  stopping: Record<string, boolean>
  pendingUi: Record<string, string>
  outputs: Record<string, string>
  usage: Record<string, ContextUsage | null>
  instructionsChanged: Record<string, boolean>
  setDraftStyle: (key: string, style: string | null) => void
  setDraftThinking: (key: string, thinking: ThinkingLevel | null) => void
  setDraftToolChoice: (key: string, toolChoice: ToolChoiceMode | null) => void
  attach: (key: string, paths: string[]) => Promise<void>
  detach: (key: string, id: string) => void
  attachElements: (key: string, elements: ChatElement[]) => void
  detachElement: (key: string, index: number) => void
  summaries: Record<string, ContextSummary[]>
  todos: Record<string, TodoList | null>
  setTodos: (sessionId: string, items: TodoItem[]) => Promise<void>
  compacting: Record<string, boolean>
  compact: (sessionId: string) => Promise<void>
  onCompacting: (sessionId: string, active: boolean) => void
  recheckContext: (conv: Conversation) => Promise<void>
  onUsage: (sessionId: string, usage: ContextUsage) => void
  checkContext: (sessionId: string) => Promise<void>
  refreshInstructions: (sessionId: string) => Promise<void>
  setList: (list: SessionMeta[]) => void
  refresh: (open?: string[]) => Promise<void>
  load: (id: string, opts?: { force?: boolean }) => Promise<void>
  startNew: (conv: Conversation, agentId?: string) => Promise<string | null>
  setDraftAgent: (key: string, agentId: string) => void
  setSessionAgent: (id: string, agentId: string) => Promise<void>
  ensureSession: (conv: Conversation) => Promise<string>
  send: (conv: Conversation, text: string, elements?: ChatElement[]) => Promise<string>
  abort: (sessionId: string) => Promise<void>
  rename: (id: string, title: string) => Promise<void>
  remove: (id: string) => Promise<void>
  removeMany: (ids: string[]) => Promise<number>
  onTurnStart: (sessionId: string, user: ChatMessage, assistant: ChatMessage) => void
  onDelta: (sessionId: string, messageId: string, type: 'text' | 'thought', text: string) => void
  onPart: (sessionId: string, messageId: string, part: ToolPart) => void
  onElement: (sessionId: string, messageId: string, element: ChatElement) => void
  onOutput: (partId: string, chunk: string) => void
  setMode: (id: string, mode: PermissionMode | null) => Promise<void>
  setIncognito: (id: string, incognito: boolean) => Promise<void>
  onTurnFinish: (sessionId: string, message: ChatMessage) => void
}

export function draftOf(s: Pick<SessionsState, 'drafts' | 'defaultAgentId'>, key: string): ChatDraft {
  return s.drafts[key] ?? { agentId: s.defaultAgentId, style: null, thinking: null, toolChoice: null, files: NO_FILES, elements: NO_ELEMENTS, usage: null }
}

export const useSessions = create<SessionsState>((set, get) => {
  const patchDraft = (key: string, patch: Partial<ChatDraft>) => set((s) => ({ drafts: { ...s.drafts, [key]: { ...draftOf(s, key), ...patch } } }))
  return {
  list: [],
  drafts: {},
  defaultAgentId: DEFAULT_AGENT_ID,
  messages: {},
  running: {},
  stopping: {},
  pendingUi: {},
  outputs: {},
  usage: {},
  instructionsChanged: {},
  setDraftStyle: (key, style) => patchDraft(key, { style }),
  setDraftThinking: (key, thinking) => patchDraft(key, { thinking }),
  setDraftToolChoice: (key, toolChoice) => patchDraft(key, { toolChoice }),

  attach: async (key, paths) => {
    if (!paths.length) return
    const added = await importPaths(paths)
    const files = draftOf(get(), key).files
    patchDraft(key, { files: [...files, ...added.filter((a) => !files.some((d) => d.id === a.id))] })
  },

  detach: (key, id) => patchDraft(key, { files: draftOf(get(), key).files.filter((f) => f.id !== id) }),
  attachElements: (key, elements) => patchDraft(key, { elements: [...draftOf(get(), key).elements, ...elements] }),
  detachElement: (key, index) => patchDraft(key, { elements: draftOf(get(), key).elements.filter((_, i) => i !== index) }),
  summaries: {},
  todos: {},
  setTodos: async (sessionId, items) => {
    set((s) => ({ todos: { ...s.todos, [sessionId]: { items, updatedAt: Date.now(), editedByUser: true } } }))
    await engine('todos.set', { sessionId, items })
  },
  compacting: {},

  compact: async (sessionId) => {
    await engine('sessions.compact', { id: sessionId })
  },

  onCompacting: (sessionId, active) => set((s) => ({ compacting: { ...s.compacting, [sessionId]: active } })),

  recheckContext: async (conv) => {
    if (conv.sessionId) return get().checkContext(conv.sessionId)
    const agentId = draftOf(get(), conv.key).agentId
    const usage = await engine('agents.contextUsage', { agentId }).catch((err: unknown) => (noteFailure('chat', 'Could not read the context usage')(err), null))
    if (draftOf(get(), conv.key).agentId === agentId) patchDraft(conv.key, { usage })
  },

  onUsage: (sessionId, usage) => set((s) => ({ usage: { ...s.usage, [sessionId]: usage } })),

  checkContext: async (sessionId) => {
    const ctx = await engine('sessions.context', { id: sessionId }).catch((err: unknown) => (noteFailure('chat', 'Could not read the context usage')(err), null))
    if (!ctx) return
    set((s) => ({ usage: { ...s.usage, [sessionId]: ctx.usage }, instructionsChanged: { ...s.instructionsChanged, [sessionId]: ctx.instructionsChanged } }))
  },

  refreshInstructions: async (sessionId) => {
    await engine('sessions.refreshInstructions', { id: sessionId })
    await get().checkContext(sessionId)
  },

  setList: (list) => {
    guard.ackList(list.map((item) => item.id))
    set({ list })
  },

  refresh: async (open = []) => {
    const list = await engine('sessions.list')
    guard.ackList(list.map((item) => item.id))
    set({ list })
    await Promise.all(open.filter((id) => list.some((s) => s.id === id)).map((id) => get().load(id)))
  },

  load: async (id, opts) => {
    const reqRev = guard.beginLoad(id, Boolean(opts?.force))
    if (reqRev === null) return
    const snapshot = await engine('sessions.open', { id })
    if (!guard.isCurrent(id, reqRev)) return
    set((s) => ({
      messages: { ...s.messages, [id]: snapshot.messages },
      running: { ...s.running, [id]: snapshot.running },
      pendingUi: pendingFrom(id, snapshot.messages, s.pendingUi),
      usage: { ...s.usage, [id]: snapshot.usage },
      instructionsChanged: { ...s.instructionsChanged, [id]: snapshot.instructionsChanged },
      summaries: { ...s.summaries, [id]: snapshot.summaries },
      compacting: { ...s.compacting, [id]: snapshot.compacting },
      todos: { ...s.todos, [id]: snapshot.todos }
    }))
  },

  startNew: async (conv, agentId) => {
    const targetAgentId = agentId ?? draftOf(get(), conv.key).agentId
    patchDraft(conv.key, { agentId: targetAgentId, style: null, thinking: null, toolChoice: null })
    if (agentId) set({ defaultAgentId: agentId })
    try {
      const meta = await engine('sessions.create', { agentId: targetAgentId })
      guard.markCreated(meta.id, false)
      set((s) => ({
        list: [meta, ...s.list.filter((x) => x.id !== meta.id)],
        messages: { ...s.messages, [meta.id]: [] }
      }))
      conv.go(meta.id)
      void get().recheckContext({ ...conv, sessionId: meta.id })
      return meta.id
    } catch (err) {
      failed('Could not create a new chat')(err)
      return null
    }
  },

  setDraftAgent: (key, agentId) => {
    patchDraft(key, { agentId })
    set({ defaultAgentId: agentId })
    void get().recheckContext({ key, sessionId: null, go: () => undefined })
  },

  setSessionAgent: async (id, agentId) => {
    const meta = await engine('sessions.setAgent', { id, agentId })
    set((s) => ({
      defaultAgentId: agentId,
      list: s.list.map((x) => (x.id === id ? meta : x))
    }))
  },

  ensureSession: async (conv) => {
    if (conv.sessionId) return conv.sessionId
    const draft = draftOf(get(), conv.key)
    const created = await engine('sessions.create', { agentId: draft.agentId })
    const meta = { ...created, ...(draft.style ? { reasoningStyle: draft.style } : {}), ...(draft.thinking ? { thinking: draft.thinking } : {}), ...(draft.toolChoice ? { toolChoice: draft.toolChoice } : {}) }
    if (draft.style) await engine('sessions.setStyle', { id: meta.id, style: draft.style }).catch(failed('Could not set the reasoning style'))
    if (draft.thinking) await engine('sessions.setThinking', { id: meta.id, thinking: draft.thinking }).catch(failed('Could not set thinking'))
    if (draft.toolChoice) await engine('sessions.setToolChoice', { id: meta.id, toolChoice: draft.toolChoice }).catch(failed('Could not set the tool choice'))
    patchDraft(conv.key, { style: null, thinking: null, toolChoice: null })
    guard.markCreated(meta.id, true)
    set((s) => ({ list: [meta, ...s.list.filter((x) => x.id !== meta.id)], messages: { ...s.messages, [meta.id]: [] } }))
    conv.go(meta.id)
    void usePanel.getState().promoteDraft(conv.key, meta.id)
    return meta.id
  },

  send: async (conv, text, extra = []) => {
    dropSendOffer(conv.key)
    const { files, elements: drafted } = draftOf(get(), conv.key)
    const elements = [...drafted, ...extra]
    const sessionId = await get().ensureSession(conv)
    const attachments = files.map((f) => f.id)
    const pending: ChatMessage = {
      id: PENDING_ID,
      role: 'user',
      parts: [{ type: 'text', text }],
      createdAt: Date.now(),
      status: 'complete',
      ...(attachments.length ? { attachments } : {}),
      ...(elements.length ? { elements } : {})
    }
    patchDraft(conv.key, { files: [], elements: [] })
    guard.bump(sessionId)
    set((s) => ({
      messages: { ...s.messages, [sessionId]: [...(s.messages[sessionId] ?? []), pending] },
      running: { ...s.running, [sessionId]: true }
    }))
    try {
      await engine('sessions.send', { id: sessionId, text, attachments, elements })
    } catch (err) {
      patchDraft(conv.key, { files, elements: drafted })
      guard.bump(sessionId)
      set((s) => ({
        messages: { ...s.messages, [sessionId]: (s.messages[sessionId] ?? []).filter((m) => m.id !== PENDING_ID) },
        running: { ...s.running, [sessionId]: false }
      }))
      throw err
    }
    return sessionId
  },

  abort: async (id) => {
    set((s) => ({ stopping: { ...s.stopping, [id]: true } }))
    await engine('sessions.abort', { id })
  },

  rename: async (id, title) => {
    await engine('sessions.rename', { id, title })
  },

  remove: async (id) => {
    await engine('sessions.delete', { id })
    guard.clear(id)
    set((s) => {
      const messages = { ...s.messages }
      delete messages[id]
      return { messages }
    })
  },

  removeMany: async (ids) => {
    if (!ids.length) return 0
    const removed: string[] = []
    for (const id of ids) {
      await engine('sessions.delete', { id })
      guard.clear(id)
      removed.push(id)
    }
    const removedSet = new Set(removed)
    set((s) => {
      const messages = { ...s.messages }
      const running = { ...s.running }
      const stopping = { ...s.stopping }
      const usage = { ...s.usage }
      const summaries = { ...s.summaries }
      const todos = { ...s.todos }
      const pendingUi = { ...s.pendingUi }
      for (const id of removed) {
        delete messages[id]
        delete running[id]
        delete stopping[id]
        delete usage[id]
        delete summaries[id]
        delete todos[id]
      }
      for (const [uiId, sid] of Object.entries(pendingUi)) {
        if (removedSet.has(sid)) delete pendingUi[uiId]
      }
      return {
        list: s.list.filter((item) => !removedSet.has(item.id)),
        messages,
        running,
        stopping,
        usage,
        summaries,
        todos,
        pendingUi
      }
    })
    return removed.length
  },

  onTurnStart: (sessionId, user, assistant) => {
    guard.bump(sessionId)
    set((s) => ({
      messages: {
        ...s.messages,
        // A reply written again keeps its own id, so the pair replaces itself instead of appearing twice.
        [sessionId]: [...(s.messages[sessionId] ?? []).filter((m) => m.id !== PENDING_ID && m.id !== user.id && m.id !== assistant.id), user, assistant]
      },
      running: { ...s.running, [sessionId]: true },
      stopping: { ...s.stopping, [sessionId]: false }
    }))
  },

  onDelta: (sessionId, messageId, type, text) => {
    guard.bump(sessionId)
    set((s) => {
      const list = s.messages[sessionId]
      if (!list) return s
      return {
        messages: {
          ...s.messages,
          [sessionId]: list.map((m) => (m.id === messageId ? { ...m, parts: appendText(m.parts, type, text) } : m))
        }
      }
    })
  },

  onOutput: (partId, chunk) =>
    set((s) => {
      const current = s.outputs[partId] ?? ''
      const next = current.length > 60000 ? current.slice(-50000) + chunk : current + chunk
      return { outputs: { ...s.outputs, [partId]: next } }
    }),

  setMode: async (id, mode) => {
    await engine('sessions.setMode', { id, mode })
  },

  setIncognito: async (id, incognito) => {
    const meta = await engine('sessions.setIncognito', { id, incognito })
    set((s) => ({ list: s.list.map((x) => (x.id === meta.id ? meta : x)) }))
  },

  onPart: (sessionId, messageId, part) => {
    guard.bump(sessionId)
    set((s) => {
      const pendingUi = { ...s.pendingUi }
      const outputs = part.status === 'running' ? s.outputs : { ...s.outputs }
      if (part.status !== 'running') delete outputs[part.id]
      if (part.ui?.status === 'pending') pendingUi[part.ui.id] = sessionId
      else if (part.ui) delete pendingUi[part.ui.id]
      const list = s.messages[sessionId]
      if (!list) return { pendingUi, outputs }
      return {
        pendingUi,
        outputs,
        messages: {
          ...s.messages,
          [sessionId]: list.map((m) => (m.id === messageId ? { ...m, parts: upsertPart(m.parts, part) } : m))
        }
      }
    })
  },

  onElement: (sessionId, messageId, element) => {
    guard.bump(sessionId)
    set((s) => {
      const list = s.messages[sessionId]
      if (!list) return s
      return {
        messages: {
          ...s.messages,
          [sessionId]: list.map((m) => (m.id === messageId ? { ...m, elements: [...(m.elements ?? []), element] } : m))
        }
      }
    })
  },

  onTurnFinish: (sessionId, message) => {
    guard.bump(sessionId)
    set((s) => {
      const list = s.messages[sessionId] ?? []
      const exists = list.some((m) => m.id === message.id)
      const pendingUi = { ...s.pendingUi }
      for (const [id, sid] of Object.entries(pendingUi)) if (sid === sessionId) delete pendingUi[id]
      return {
        pendingUi,
        messages: { ...s.messages, [sessionId]: exists ? list.map((m) => (m.id === message.id ? message : m)) : [...list, message] },
        running: { ...s.running, [sessionId]: false }
      }
    })
  }
  }
})
