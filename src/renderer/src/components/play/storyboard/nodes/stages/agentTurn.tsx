import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  CornerDownLeft,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Wrench
} from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import type { ChatMessage, ToolPart } from '@shared/types'
import { cn } from '../../../../../lib/cn'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { useSessions } from '../../../../../store/sessions'
import { Markdown } from '../../../../chat/Markdown'
import { Button } from '../../../../ui'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'
import { useAgentModelReadiness } from './ensureModel'
import { loadingLabel, useModelLoad } from '../../../../models/modelLoad'
import { itemProgress } from '../../../../work/shownWork'
import { InkStroke } from '../../../../play/hud/InkStroke'

const EMPTY_MESSAGES: ChatMessage[] = []

function messageTextOf(m: ChatMessage | null): string {
  if (!m) return ''
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

function toolPartsOf(m: ChatMessage | null): ToolPart[] {
  if (!m) return []
  return m.parts.filter((p): p is ToolPart => p.type === 'tool')
}

/**
 * Live Mid-Board Agent Turn Stage (`agent_turn`).
 * - Shows the model spooling up, the agent's live prose and its real tool calls (e.g. `sheet_write`)
 * - The run itself asks the agent and keeps the answer, so this stage drives nothing: it shows the
 *   turn, and the run carries on by itself the moment the agent has answered
 * - Follow-up and Retry still send into the same chat
 */
function AgentTurnStage({
  node,
  engine: vm,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const d = node.data
  const targetAgentId = d.agentId || vm.activeAgentId || ''
  const {
    agent,
    resolvedAgentId,
    isRemote,
    runnableLocal,
    desiredLocalId,
    ready,
    loading: modelLoading,
    host,
    activeLabel,
    loadModel
  } = useAgentModelReadiness(targetAgentId, d.modelId)

  const sessionId = vm.liveSessionId
  const [errorText, setErrorText] = useState<string | null>(null)
  const [followUp, setFollowUp] = useState('')
  const [pickedModelId, setPickedModelId] = useState('')

  const baselineMsgCountRef = useRef(0)

  const messages = useSessions((s) => (sessionId ? (s.messages[sessionId] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))

  const latestAssistant = useMemo(() => {
    const slice = messages.slice(baselineMsgCountRef.current)
    for (let i = slice.length - 1; i >= 0; i--) {
      if (slice[i].role === 'assistant') return slice[i]
    }
    return null
  }, [messages])

  const assistantText = useMemo(() => messageTextOf(latestAssistant), [latestAssistant])
  const toolParts = useMemo(() => toolPartsOf(latestAssistant), [latestAssistant])
  const selectedModelId =
    pickedModelId && runnableLocal.some((m) => m.id === pickedModelId) ? pickedModelId : desiredLocalId

  const resolvedPrompt = useMemo(
    () => interpolateStoryVars(d.prompt || d.text || 'Respond to the player.', mergedFlags).trim(),
    [d.prompt, d.text, mergedFlags]
  )
  const caption = interpolateStoryVars(d.caption || '', mergedFlags)
  const outputVar = d.outputVar?.trim() || 'agent_reply'

  /** The run asks the agent; this only sends the player's own follow-up or a retry into the same chat. */
  const sendTurn = useCallback(
    async (promptText: string) => {
      if (!promptText.trim() || !sessionId) return
      setErrorText(null)
      try {
        baselineMsgCountRef.current = (useSessions.getState().messages[sessionId] ?? []).length
        await engine('sessions.send', { id: sessionId, text: promptText, attachments: [], elements: [] })
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : String(err))
      }
    },
    [sessionId]
  )

  // Load the model by hand when the node says not to do it automatically
  useEffect(() => {
    if (ready || modelLoading || isRemote) return
    if (d.autoLoadModel === false || !selectedModelId) return
    void loadModel(selectedModelId).catch(failed('Could not load model'))
  }, [ready, modelLoading, isRemote, d.autoLoadModel, selectedModelId, loadModel])

  const phase: 'waiting_model' | 'streaming' | 'done' | 'error' = !ready
    ? 'waiting_model'
    : errorText || latestAssistant?.status === 'error'
      ? 'error'
      : sessionRunning || latestAssistant?.status === 'running'
        ? 'streaming'
        : 'done'

  const handleFollowUp = () => {
    const clean = followUp.trim()
    if (!clean || phase === 'streaming') return
    setFollowUp('')
    void sendTurn(clean)
  }

  const load = useModelLoad(host.modelId)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      darken="medium"
      className="flex h-full w-full items-center justify-center p-5"
    >
      <div className="shell-slate relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden border-l-2 border-l-tint-cyan font-ui shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/45 tone-well-80 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center border',
                phase === 'done'
                  ? 'border-ok/60 bg-ok/15 text-ok'
                  : phase === 'error'
                    ? 'border-alert/60 bg-alert/15 text-alert'
                    : 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
              )}
            >
              {phase === 'done' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : phase === 'error' ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Bot className="h-4 w-4" />
              )}
            </span>
            <div className="flex flex-col">
              <span className="font-label text-[9.5px] font-bold caps-12 text-tint-cyan">
                Live Agent Turn · {agent?.name ?? resolvedAgentId}
              </span>
              <h2 className="font-display text-[17px] font-bold text-ink">{node.title || 'Agent Response'}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {ready && (
              <span className="inline-flex items-center gap-1 border border-line/50 tone-panel-80 px-2 py-0.5 font-ui text-[10px] text-dim">
                <Cpu className="h-3 w-3 text-ok" />
                {activeLabel}
              </span>
            )}
            {phase === 'streaming' && sessionId && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Square className="h-3 w-3 text-alert" />}
                onClick={() => void useSessions.getState().abort(sessionId)}
              >
                Stop
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {caption && <p className="text-[12px] text-dim">{caption}</p>}

          {/* Inline Model Spool-Up Gate if model isn't ready yet */}
          {!ready && (
            <div className="flex flex-col gap-2.5 border border-tint-cyan/45 tone-well-70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-[13px] font-bold text-ink">
                  {modelLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-tint-cyan" />
                  ) : (
                    <Cpu className="h-4 w-4 text-accent" />
                  )}
                  {modelLoading ? `Spooling up model: ${loadingLabel(load)}` : 'Model not loaded yet'}
                </span>
                {selectedModelId && !modelLoading && (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Play className="h-3 w-3" />}
                    onClick={() => void loadModel(selectedModelId).catch(failed('Could not load model'))}
                  >
                    Load Model
                  </Button>
                )}
              </div>
              {modelLoading && (
                <InkStroke value={load ? itemProgress(load) : null} className="w-full" />
              )}
              {!modelLoading && runnableLocal.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {runnableLocal.slice(0, 6).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPickedModelId(m.id)}
                      className={cn(
                        'border px-2 py-1 text-[11px] font-semibold cursor-pointer',
                        m.id === selectedModelId
                          ? 'border-tint-cyan bg-tint-cyan/15 text-ink'
                          : 'border-line/45 tone-panel-80 text-dim hover:text-ink'
                      )}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live Tool Calls (e.g. sheet_write) */}
          {toolParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {toolParts.map((tp) => {
                const running = tp.status === 'running'
                const err = tp.status === 'error'
                return (
                  <span
                    key={tp.id}
                    title={tp.error || tp.result || tp.name}
                    className={cn(
                      'inline-flex items-center gap-1.5 border px-2 py-1 font-data text-[10.5px]',
                      err
                        ? 'border-alert/50 bg-alert/12 text-alert'
                        : running
                          ? 'border-tint-cyan/50 bg-tint-cyan/12 text-tint-cyan'
                          : 'border-ok/50 bg-ok/12 text-ok'
                    )}
                  >
                    {running ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : err ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <Wrench className="h-3 w-3" />
                    )}
                    <span>{tp.name}</span>
                  </span>
                )
              })}
            </div>
          )}

          {/* Streaming / Completed Agent Reply */}
          {ready && (
            <div className="min-h-[120px] border border-line/45 tone-well-60 p-3.5 text-[13px] leading-relaxed text-ink">
              {assistantText ? (
                <Markdown text={assistantText} />
              ) : phase === 'streaming' ? (
                <div className="flex items-center gap-2 text-dim">
                  <Loader2 className="h-4 w-4 animate-spin text-tint-cyan" />
                  <span>{agent?.name ?? 'Agent'} is thinking and working…</span>
                </div>
              ) : phase === 'error' ? (
                <div className="flex flex-col gap-2 text-alert">
                  <span className="font-semibold">Agent turn failed:</span>
                  <span className="text-[12px]">{errorText || 'Unknown error'}</span>
                </div>
              ) : (
                <span className="text-dim">Waiting for response…</span>
              )}
            </div>
          )}

          {/* Optional Follow-up Input before advancing */}
          {phase === 'done' && d.allowFollowUp !== false && sessionId && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleFollowUp()
                  }
                }}
                placeholder="Ask the agent to revise anything before continuing…"
                className="h-8 min-w-0 flex-1 border border-line/55 tone-well-80 px-2.5 text-[12px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!followUp.trim()}
                icon={<CornerDownLeft className="h-3.5 w-3.5" />}
                onClick={handleFollowUp}
              >
                Reply
              </Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line/45 tone-well-80 px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-dim">
            <Sparkles className="h-3.5 w-3.5 text-tint-cyan" />
            {phase === 'done'
              ? `Answer kept in {{${outputVar}}}; the board carries on by itself`
              : phase === 'streaming'
                ? 'Streaming live from agent session…'
                : 'Waiting for the model to spool up'}
          </span>
          <div className="flex items-center gap-2">
            {phase === 'error' && (
              <Button
                size="sm"
                variant="secondary"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => void sendTurn(resolvedPrompt)}
              >
                Retry
              </Button>
            )}
          </div>
        </div>
      </div>
    </StageShell>
  )
}

registerStoryNode({
  kind: 'agent_turn',
  Stage: AgentTurnStage
})
