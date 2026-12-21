import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Check, ChevronDown, ChevronRight, Copy, RefreshCw } from 'lucide-react'
import { isGameplayScene } from '@shared/almanac'
import {
  cleanWorldPulseConfig,
  renderStandaloneStageCue,
  renderWorldPulseDigest,
  type WorldBeat
} from '@shared/game/worldPulse'
import type { SessionMeta } from '@shared/types'
import { useSessionPlaceStage } from '../backdrop/ChatPlaceStage'
import { GraphCanvasSlate } from '../nodeGraph'
import { StatusBadge, Tooltip } from '../ui'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { formatPromptTokens } from '../../lib/promptSources'
import { useApp } from '../../store/app'
import { noteFailure } from '../../store/problems'

function estimateTokens(text: string): number {
  if (!text) return 0
  return Math.max(1, Math.ceil(text.length / 4))
}

/**
 * Floating, draggable/dockable Slate inspecting exactly what WorldPulse / WorldBeats
 * (or Standalone Stage Cue) will be sent to the agent on the next turn and its token cost
 * (styled like PromptPeek — zero heavy modal dialogs).
 */
export function WorldBeatsSlate({
  open,
  session,
  onClose
}: {
  open: boolean
  session: SessionMeta | null
  onClose: () => void
}) {
  const globalPulse = useApp((s) => s.settings?.worldPulse)
  const pulseConfig = useMemo(() => cleanWorldPulseConfig(globalPulse), [globalPulse])
  const { placeRef, resolved, isLiveWorld } = useSessionPlaceStage(session?.id ?? null)
  const scene = session?.scene ?? null
  const saveId = scene?.saveId ?? null
  const lastBeatSeq = scene?.lastBeatSeq ?? 0

  const [beats, setBeats] = useState<WorldBeat[]>([])
  const [loading, setLoading] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(true)
  const [copied, setCopied] = useState(false)

  const reload = useCallback(() => {
    if (!saveId) {
      setBeats([])
      return
    }
    setLoading(true)
    void engine('worlds.pulse.query', { saveId, limit: 50 })
      .then((rows) => setBeats(rows))
      .catch(noteFailure('worlds', 'Could not read WorldPulse beats'))
      .finally(() => setLoading(false))
  }, [saveId])

  useEffect(() => {
    if (!open) return
    reload()
  }, [open, reload])

  const unreadBeats = useMemo(() => {
    const list = beats.filter((b) => b.seq > lastBeatSeq)
    list.sort((a, b) => a.seq - b.seq)
    return list
  }, [beats, lastBeatSeq])

  const digest = useMemo(() => {
    if (!session || !isLiveWorld || !saveId) return null
    return renderWorldPulseDigest(unreadBeats, pulseConfig, {
      viewerAgentId: session.agentId,
      currentPlaceKey: scene?.placeKey ?? null,
      relevantActors: scene?.characters ?? []
    })
  }, [session, isLiveWorld, saveId, unreadBeats, pulseConfig, scene?.placeKey, scene?.characters])

  const standaloneCue = useMemo(() => {
    if (isLiveWorld || !resolved?.placeName) return null
    return renderStandaloneStageCue(resolved.placeName, pulseConfig, {
      worldId: resolved.worldId,
      worldName: resolved.worldId,
      placeRef: placeRef ?? undefined
    })
  }, [isLiveWorld, resolved, pulseConfig, placeRef])

  const nextTurnText = digest?.text ?? standaloneCue ?? ''
  const nextTurnTokens = estimateTokens(nextTurnText)

  if (!session) return null

  return (
    <GraphCanvasSlate
      open={open}
      storageKey="chat.worldBeats.v1"
      title="WorldPulse & Beats"
      defaultCorner="top-right"
      defaultWidth={460}
      defaultHeight={460}
      minWidth={340}
      onClose={onClose}
    >
      <div className="flex h-full min-h-0 flex-col font-ui text-[11.5px]">
        {/* PromptPeek-style Status & Token Cost Bar */}
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-line/40 tone-panel-35 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={isLiveWorld ? 'ok' : standaloneCue ? 'warn' : 'idle'}>
                {isLiveWorld ? 'Live WorldPulse' : standaloneCue ? 'Stage Cue' : 'Inactive'}
              </StatusBadge>
              <span className="font-data text-[10.5px] text-ink">
                ~{formatPromptTokens(nextTurnTokens)} tok
              </span>
              {nextTurnText && (
                <span className="font-data text-[10px] text-faint">
                  ({nextTurnText.length.toLocaleString()} chars)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {nextTurnText && (
                <button
                  type="button"
                  title="Copy next-turn prompt block"
                  onClick={() => {
                    void navigator.clipboard.writeText(nextTurnText).then(() => {
                      setCopied(true)
                      window.setTimeout(() => setCopied(false), 1200)
                    })
                  }}
                  className="flex h-5 w-5 cursor-pointer items-center justify-center text-dim hover:text-accent"
                >
                  {copied ? <Check className="h-3 w-3 text-ok" /> : <Copy className="h-3 w-3" />}
                </button>
              )}
              {saveId && (
                <button
                  type="button"
                  title="Refresh beats"
                  onClick={reload}
                  className="flex h-5 w-5 cursor-pointer items-center justify-center text-dim hover:text-accent"
                >
                  <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
            <span>Scope: <strong className="text-ink">{pulseConfig.scope}</strong></span>
            <span className="text-faint">·</span>
            <span>Cap: <strong className="text-ink">{pulseConfig.maxBeats}/turn</strong></span>
            {isLiveWorld && (
              <>
                <span className="text-faint">·</span>
                <span>Cursor: <strong className="font-data text-ink">#{lastBeatSeq}</strong></span>
                <span className="text-faint">·</span>
                <span>
                  Queued: <strong className="font-data text-accent">{digest?.included.length ?? 0}</strong>
                  {digest && digest.omittedCount > 0 ? ` (+${digest.omittedCount} omitted)` : ''}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 py-2">
          {/* PromptPeek-style Section Card for Exact Next-Turn Injection */}
          <div className="border border-line/45 tone-panel-45">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-left hover:bg-ink/[0.03]"
            >
              {previewOpen ? <ChevronDown className="h-3 w-3 shrink-0 text-dim" /> : <ChevronRight className="h-3 w-3 shrink-0 text-dim" />}
              <span className="min-w-0 flex-1 truncate font-label text-[10px] font-bold caps-10 text-accent">
                Sent to Agent on Next Turn
              </span>
              <span className="shrink-0 font-data text-[10px] text-faint">
                ~{formatPromptTokens(nextTurnTokens)} tok
              </span>
            </button>
            {previewOpen && (
              <div className="border-t border-line/35 px-2.5 py-2">
                {nextTurnText ? (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink/90">
                    {nextTurnText}
                  </pre>
                ) : (
                  <div className="text-[11.5px] text-dim">
                    {isLiveWorld
                      ? pulseConfig.scope === 'off'
                        ? 'WorldPulse scope is Off — no beats will be sent.'
                        : 'All caught up — no unread beats queued for the next turn.'
                      : 'No World save or active Stage Cue is configured for this chat.'}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Recent Save Beats Feed */}
          {saveId && (
            <div className="flex flex-col gap-1.5">
              <span className="px-0.5 font-label text-[9.5px] font-bold caps-10 text-dim">
                Recent Save Beats ({beats.length})
              </span>
              {beats.length === 0 ? (
                <div className="border border-dashed border-line/45 tone-well-30 px-3 py-4 text-center text-[11.5px] text-dim">
                  No beats recorded on this save yet.
                </div>
              ) : (
                beats.map((b) => {
                  const queued = b.seq > lastBeatSeq
                  return (
                    <div
                      key={b.seq}
                      className={cn(
                        'flex flex-col gap-1 border px-2.5 py-1.5',
                        queued ? 'border-accent/45 tone-panel-55' : 'border-line/35 tone-panel-35 opacity-80'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[10.5px]">
                          <span className="font-data text-faint">#{b.seq}</span>
                          <span className="font-label text-[9.5px] caps-8 text-accent-soft">{b.category}</span>
                          <span className="text-faint">·</span>
                          <span className="truncate font-semibold text-secondary/90">{b.actor.name}</span>
                        </span>
                        <StatusBadge tone={queued ? 'ok' : 'idle'}>{queued ? 'Queued' : 'Sent'}</StatusBadge>
                      </div>
                      <p className={cn('text-[11.5px] leading-snug', queued ? 'text-ink' : 'text-dim')}>
                        {b.summary}
                      </p>
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>
      </div>
    </GraphCanvasSlate>
  )
}

/** Clean borderless top-bar icon button matching PromptPeek & LinksInPrompt. */
export function WorldBeatsButton({
  session,
  open,
  onToggle
}: {
  session: SessionMeta | null
  open: boolean
  onToggle: () => void
}) {
  const scene = session?.scene ?? null
  const { resolved, isLiveWorld } = useSessionPlaceStage(session?.id ?? null)
  const saveId = scene?.saveId ?? null
  const lastBeatSeq = scene?.lastBeatSeq ?? 0
  const [queuedCount, setQueuedCount] = useState(0)

  const relevant = Boolean(session && (isLiveWorld || isGameplayScene(scene) || session.dmMode || resolved?.placeName))

  useEffect(() => {
    if (!saveId) {
      setQueuedCount(0)
      return
    }
    let alive = true
    void engine('worlds.pulse.query', { saveId, sinceSeq: lastBeatSeq, limit: 50 })
      .then((rows) => alive && setQueuedCount(rows.length))
      .catch(noteFailure('worlds', 'Could not check unread WorldPulse beats'))
    return () => {
      alive = false
    }
  }, [saveId, lastBeatSeq, open])

  if (!session || !relevant) return null

  return (
    <Tooltip
      title="WorldPulse & Beats in prompt"
      side="bottom"
      body="Open the WorldPulse slate to see which WorldBeats or Stage Cues are queued for the agent and their token cost."
    >
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'relative flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1 transition-colors',
          queuedCount > 0 ? 'px-1.5 text-accent' : 'w-7',
          open ? 'text-accent' : queuedCount > 0 ? 'hover:text-ink' : 'text-dim hover:text-ink'
        )}
      >
        <Activity className="h-4 w-4 shrink-0" />
        {queuedCount > 0 && <span className="font-data text-[10px] font-bold">{queuedCount}</span>}
      </button>
    </Tooltip>
  )
}
