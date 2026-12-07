import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, CornerDownLeft, Loader2, Plus, Sparkles, Square, Wrench } from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { chatCanAnswer } from '../../../lib/sendOrQueue'
import { useAgents } from '../../../store/agents'
import { useSessions } from '../../../store/sessions'
import { toast } from '../../../store/toasts'
import { AgentAvatar } from '../../agents/look'
import { Markdown } from '../../chat/Markdown'
import { AssetMedia } from '../../pictures/AssetMedia'
import { BrowsePick, Button, type BrowseOption } from '../../ui'

function messageText(m: ChatMessage): string {
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

function messageToolLabels(m: ChatMessage): { name: string; done: boolean }[] {
  const out: { name: string; done: boolean }[] = []
  for (const p of m.parts) {
    if (p.type === 'tool') {
      out.push({ name: p.name, done: p.status !== 'running' })
    }
  }
  return out
}

function messageImages(m: ChatMessage): string[] {
  const out: string[] = []
  for (const a of m.attachments ?? []) {
    if (a && !out.includes(a)) out.push(a)
  }
  for (const p of m.parts) {
    if (p.type === 'tool' && p.images?.length) {
      for (const id of p.images) {
        if (id && !out.includes(id)) out.push(id)
      }
    }
  }
  return out
}

const EMPTY_MESSAGES: ChatMessage[] = []

const QUICK_PROMPTS = [
  'Make a happy state for this character',
  'Make an angry battle expression state',
  'Flesh out their personality and backstory',
  'Give them a thematic signature ability'
] as const

/**
 * Dedicated per-character Agent Co-Pilot chat designed to live inside a dockable,
 * stackable, collapsible, fullscreenable `GraphCanvasSlate` inside Character Studio.
 */
export function CharacterStudioAgentSlate({
  sheetId,
  title,
  activeStateKey,
  configuredStates,
  onApplyAssetToActiveState
}: {
  sheetId: string
  title: string
  activeStateKey: string
  configuredStates: readonly string[]
  onApplyAssetToActiveState?: (assetId: string) => void
}) {
  const agents = useAgents((s) => s.list)
  const sessions = useSessions((s) => s.list)
  const defaultAgentId = useSessions((s) => s.defaultAgentId)
  const loadSession = useSessions((s) => s.load)
  const abortSession = useSessions((s) => s.abort)

  const [agentId, setAgentId] = useState<string>(() => defaultAgentId || agents[0]?.id || '')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const contextSentForRef = useRef<string | null>(null)

  const sessionTitle = `Character Studio · ${title}`

  // Keep selected agent valid when agent list loads
  useEffect(() => {
    if (!agentId && agents.length > 0) {
      setAgentId(defaultAgentId || agents[0].id)
    }
  }, [agentId, agents, defaultAgentId])

  // Auto-attach existing Character Studio session for this character if one already exists
  useEffect(() => {
    const existing = sessions.find((s) => s.title === sessionTitle)
    if (existing) {
      setSessionId(existing.id)
      setAgentId(existing.agentId)
      void loadSession(existing.id)
    } else {
      setSessionId(null)
    }
  }, [sheetId, sessionTitle]) // eslint-disable-line react-hooks/exhaustive-deps

  const messages = useSessions((s) => (sessionId ? (s.messages[sessionId] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES))
  const running = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))
  const activeAgent = useMemo(() => agents.find((a) => a.id === agentId) ?? agents[0] ?? null, [agents, agentId])
  const modelReady = activeAgent ? chatCanAnswer(activeAgent) : false

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages.length, running])

  const agentOptions = useMemo<BrowseOption[]>(
    () =>
      agents.map((a) => ({
        value: a.id,
        label: a.name,
        group: 'Agents',
        note: a.description?.trim() || undefined,
        leading: <AgentAvatar agent={a} size={20} />
      })),
    [agents]
  )

  const ensureStudioSession = async (): Promise<string> => {
    if (sessionId) return sessionId
    const chosenAgent = activeAgent?.id || agents[0]?.id
    if (!chosenAgent) throw new Error('Create or enable an Agent first.')
    const created = await engine('sessions.create', { agentId: chosenAgent })
    await engine('sessions.rename', { id: created.id, title: sessionTitle }).catch(() => undefined)
    useSessions.setState((s) => ({
      list: [{ ...created, title: sessionTitle }, ...s.list.filter((x) => x.id !== created.id)],
      messages: { ...s.messages, [created.id]: [] }
    }))
    setSessionId(created.id)
    return created.id
  }

  const startFreshSession = async () => {
    const chosenAgent = activeAgent?.id || agents[0]?.id
    if (!chosenAgent) return
    try {
      const created = await engine('sessions.create', { agentId: chosenAgent })
      await engine('sessions.rename', { id: created.id, title: sessionTitle }).catch(() => undefined)
      useSessions.setState((s) => ({
        list: [{ ...created, title: sessionTitle }, ...s.list.filter((x) => x.id !== created.id)],
        messages: { ...s.messages, [created.id]: [] }
      }))
      contextSentForRef.current = null
      setSessionId(created.id)
    } catch (err) {
      failed('Could not start a fresh Character Studio session')(err)
    }
  }

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim()
    if (!clean || sending || running) return
    if (!activeAgent) {
      toast.info('No Agent Available', 'Select or create an agent to edit characters with AI.')
      return
    }
    if (!modelReady) {
      toast.info('No Model Loaded', `${activeAgent.name} needs a loaded model before replying.`)
      return
    }

    setSending(true)
    setInput('')
    try {
      const sid = await ensureStudioSession()
      const needsContext = contextSentForRef.current !== `${sid}:${sheetId}`
      contextSentForRef.current = `${sid}:${sheetId}`

      const stateSummary = configuredStates.length ? configuredStates.join(', ') : 'none yet'
      const studioPrefix = needsContext
        ? [
            `[Character Studio Context]`,
            `You are co-editing character "${title}" (@sheet:${sheetId}) live inside Seven's Character Studio.`,
            `Currently selected preview state: "${activeStateKey === '__base__' ? 'base' : activeStateKey}".`,
            `Configured expression states: ${stateSummary}.`,
            `To create or update a character expression/mood state (e.g. "happy", "angry", "smirk"), generate artwork with generate_image (if needed) and immediately bind it with character_set_expression(sheet="${sheetId}", state="<state>", asset_id="<asset_id>"). Use update_stats, update_dnd, and sheet tools for bio/stats/abilities.`,
            ``,
            `User request: ${clean}`
          ].join('\n')
        : `[Editing @sheet:${sheetId} · active state: ${activeStateKey === '__base__' ? 'base' : activeStateKey}]\n${clean}`

      await engine('sessions.send', { id: sid, text: studioPrefix })
    } catch (err) {
      setInput(clean)
      failed('Could not send Character Studio message')(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg font-ui text-[11.5px]">
      {/* Agent Picker & Fresh Session Bar */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-line/40 tone-panel-80 px-2.5 py-1.5">
        <Bot className="h-3.5 w-3.5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <BrowsePick
            value={activeAgent?.id ?? null}
            options={agentOptions}
            placeholder="Select agent…"
            onChange={(nextId) => {
              if (!nextId) return
              setAgentId(nextId)
              setSessionId(null)
              contextSentForRef.current = null
            }}
            popoverClassName="w-[min(22rem,90vw)] p-2"
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Plus />}
          title="Start a fresh agent session for this character"
          onClick={() => void startFreshSession()}
        />
      </div>

      {/* Scrollable Live Message Thread */}
      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-2.5 py-2">
            <div className="border border-line/45 tone-well-50 p-2.5 text-[11px] leading-relaxed text-dim">
              <div className="mb-1 flex items-center gap-1.5 font-display text-[12px] font-bold text-ink">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span>Character Studio Co-Pilot</span>
              </div>
              Ask {activeAgent?.name ?? 'an agent'} to generate expression states, refine portraits, write backstory, or update stats for <strong className="text-ink">{title}</strong> — edits appear live on stage.
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-[8.5px] caps-8 text-faint">Quick Requests</span>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="border border-line/45 tone-panel-70 px-2.5 py-1.5 text-left text-[11px] text-ink hover:border-accent hover:text-accent cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const rawText = messageText(m)
            const displayText =
              m.role === 'user'
                ? rawText
                    .replace(/^\[Character Studio Context\][\s\S]*?User request:\s*/i, '')
                    .replace(/^\[Editing @sheet:[^\]]+\]\n?/, '')
                : rawText
            const tools = messageToolLabels(m)
            const imgs = messageImages(m)

            return (
              <div key={m.id} className={cn('flex gap-2', m.role === 'user' && 'justify-end')}>
                {m.role === 'assistant' && <AgentAvatar agent={activeAgent ?? undefined} size={22} />}
                <div
                  className={cn(
                    'flex max-w-[88%] flex-col gap-1.5 border px-2.5 py-1.5',
                    m.role === 'user'
                      ? 'border-accent/45 bg-accent/12 text-ink'
                      : 'border-line/45 tone-panel-75 text-ink'
                  )}
                >
                  {tools.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tools.map((tl, ti) => (
                        <span
                          key={`${tl.name}-${ti}`}
                          className="inline-flex items-center gap-1 border border-tint-cyan/40 bg-tint-cyan/10 px-1.5 py-px font-data text-[9px] text-tint-cyan"
                        >
                          {tl.done ? <Wrench className="h-2.5 w-2.5" /> : <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                          <span>{tl.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {displayText && (
                    m.role === 'assistant' ? (
                      <div className="text-[12px] leading-relaxed">
                        <Markdown text={displayText} />
                      </div>
                    ) : (
                      <span className="whitespace-pre-wrap text-[12px] leading-relaxed">{displayText}</span>
                    )
                  )}
                  {imgs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {imgs.map((aid) => (
                        <div key={aid} className="group relative flex flex-col gap-1 border border-line/50 bg-bg p-1">
                          <div className="h-20 w-20 overflow-hidden">
                            <AssetMedia id={aid} autoPlay className="h-full w-full object-cover object-top" />
                          </div>
                          {onApplyAssetToActiveState && (
                            <button
                              type="button"
                              onClick={() => onApplyAssetToActiveState(aid)}
                              className="border border-accent/55 bg-accent/15 px-1.5 py-0.5 font-ui text-[9px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                            >
                              Use on State
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}

        {running && (
          <div className="flex items-center gap-1.5 px-1 text-[10.5px] text-tint-cyan">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{activeAgent?.name ?? 'Agent'} is working on {title}…</span>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="flex shrink-0 items-end gap-1.5 border-t border-line/45 tone-panel-85 p-2">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void sendMessage(input)
            }
          }}
          placeholder={`Ask ${activeAgent?.name ?? 'agent'} to create a state, portrait, or edit ${title}…`}
          className="min-h-[38px] flex-1 resize-none border border-line/55 tone-well-80 px-2 py-1.5 font-ui text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
        />
        {running && sessionId ? (
          <Button size="sm" variant="danger" icon={<Square />} title="Stop generation" onClick={() => void abortSession(sessionId)} />
        ) : (
          <Button
            size="sm"
            variant="primary"
            icon={<CornerDownLeft />}
            disabled={!input.trim() || sending}
            title="Send (Enter)"
            onClick={() => void sendMessage(input)}
          />
        )}
      </div>
    </div>
  )
}
