import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Copy, MessageCircle, Play, RefreshCw, Square } from 'lucide-react'
import type { ThinkingLevel } from '@shared/types'
import { useAgents } from '../../../store/agents'
import { useSessions } from '../../../store/sessions'
import { useDialogue } from '../dialogue/dialogueStore'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { chatCanAnswer } from '../../../lib/sendOrQueue'
import { cn } from '../../../lib/cn'
import { BrowsePick, Button, Popover, type BrowseOption } from '../../ui'
import { AgentAvatar } from '../../agents/look'
import { ThinkingSelect } from '../../chat/ThinkingSelect'
import { toast } from '../../../store/toasts'
import { ModelReadyControl } from '../ModelReadyControl'
import {
  DEFAULT_PLAY_DM_PRESET_ID,
  ensurePlayDmSession,
  findGameplaySession,
  rolloverGameplaySession,
  startGameplaySession,
  switchPlayDmAgent
} from '../gameplaySession'

export interface GameplayGmControlProps {
  worldId: string | null
  worldName?: string | null
  saveId: string | null
  saveName?: string | null
  playerSheet: string | null
  playerName: string
  /** Auto-provisions the save-scoped default Play DM session when active. */
  autoEnsure?: boolean
}

export function GameplayGmControl({
  worldId,
  worldName = null,
  saveId,
  saveName = null,
  playerSheet,
  playerName,
  autoEnsure = true
}: GameplayGmControlProps) {
  const agents = useAgents((s) => s.list)
  const sessions = useSessions((s) => s.list)
  const [presets, setPresets] = useState<{ id: string; name: string; description: string; installed: boolean }[]>([])
  const [busy, setBusy] = useState(false)

  const gameplaySession = findGameplaySession(sessions, worldId, saveId)
  const sessionId = gameplaySession?.id ?? null
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))
  const boundAgent = gameplaySession ? (agents.find((a) => a.id === gameplaySession.agentId) ?? null) : null
  const modelReady = boundAgent ? chatCanAnswer(boundAgent) : false

  useEffect(() => {
    void engine('agents.presets', { role: 'gameplay' })
      .then((list) =>
        setPresets(
          list.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            installed: p.installed
          }))
        )
      )
      .catch(noteFailure('play', 'Could not load Play DM presets'))
  }, [agents.length])

  // Auto-provision the save's isolated Play DM session silently so play starts with zero setup clicks
  useEffect(() => {
    if (!autoEnsure || !worldId || !saveId) return
    if (gameplaySession) {
      void useSessions.getState().load(gameplaySession.id).catch(noteFailure('play', 'Could not load Play DM history'))
      return
    }
    void ensurePlayDmSession({
      worldId,
      worldName,
      saveId,
      saveName,
      playerSheet
    }).catch(noteFailure('play', 'Could not prepare Play DM session'))
  }, [autoEnsure, worldId, worldName, saveId, saveName, playerSheet, gameplaySession])

  const dmOptions = useMemo<BrowseOption[]>(() => {
    const out: BrowseOption[] = []
    for (const p of presets) {
      if (agents.some((a) => a.id === p.id)) continue
      out.push({
        value: `preset:${p.id}`,
        label: p.name,
        group: 'Built-in Play DM',
        note: p.description,
        leading: <BookOpen className="h-4 w-4 text-accent" />
      })
    }
    for (const a of agents) {
      const isDefaultDm = a.id === DEFAULT_PLAY_DM_PRESET_ID
      out.push({
        value: a.id,
        label: a.name,
        group: isDefaultDm ? 'Built-in Play DM' : a.roleplay ? 'Roleplay & GM' : 'Agents',
        note: a.description || (a.modelId ? `Model: ${a.modelId}` : 'Uses loaded chat model'),
        leading: <AgentAvatar agent={a} size={18} />
      })
    }
    return out
  }, [agents, presets])

  const handleAgentPick = (val: string | null) => {
    if (!worldId || !val || busy) return
    setBusy(true)
    const run = async () => {
      const targetId = val.startsWith('preset:')
        ? (await engine('agents.ensurePreset', { id: val.slice(7) })).id
        : val
      await switchPlayDmAgent({
        worldId,
        worldName,
        saveId,
        saveName,
        playerSheet,
        agentId: targetId
      })
    }
    void run()
      .catch(failed('Could not switch Play DM agent'))
      .finally(() => setBusy(false))
  }

  const handleThinkingChange = (level: ThinkingLevel | null) => {
    if (!sessionId) return
    void engine('sessions.setThinking', { id: sessionId, thinking: level }).catch(
      failed('Could not update Play DM thinking level')
    )
  }

  const handleNarrateOpening = (close: () => void) => {
    if (!worldId || busy) return
    setBusy(true)
    void startGameplaySession({
      worldId,
      worldName,
      saveId,
      saveName,
      playerSheet,
      playerName,
      sendOpening: true
    })
      .then(() => close())
      .catch(failed('Could not start opening narration'))
      .finally(() => setBusy(false))
  }

  const handleAbort = () => {
    if (!sessionId) return
    void engine('sessions.abort', { id: sessionId }).catch(failed('Could not stop narration'))
  }

  const handleRollover = () => {
    if (!gameplaySession) return
    void rolloverGameplaySession(gameplaySession.id).catch(failed('Could not roll over Play DM session'))
  }

  const handleCopySessionId = () => {
    if (!sessionId) return
    void navigator.clipboard
      .writeText(sessionId)
      .then(() => toast.info('DM Log ID Copied', 'Save-scoped Play DM session ID copied for story review or editing.'))
      .catch(failed('Could not copy session ID'))
  }

  const hasMessages = Boolean(sessionMessages && sessionMessages.length > 0)

  return (
    <Popover
      side="bottom"
      align="end"
      disabled={!worldId}
      title="Play DM & narration controls"
      className="w-80 border border-line tone-panel-95 p-3 font-ui shadow-2xl backdrop-blur-[calc(var(--panel-blur)*1.5)]"
      trigger={
        <span
          className={cn(
            'inline-flex h-6 items-center gap-1.5 border px-2 font-ui text-[10.5px] font-medium transition-colors cursor-pointer',
            sessionRunning
              ? 'border-accent/80 bg-accent/15 text-ink'
              : modelReady
                ? 'border-line/70 tone-well-80 text-ink hover:border-accent/70'
                : 'border-accent/50 bg-accent/10 text-dim hover:border-accent hover:text-ink'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0',
              sessionRunning ? 'bg-accent animate-pulse' : modelReady ? 'bg-ok' : 'bg-accent/70'
            )}
          />
          <BookOpen className="h-3 w-3 shrink-0 text-accent" />
          <span className="max-w-[120px] truncate">{boundAgent?.name ?? 'Game Master'}</span>
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
            <span className="font-label text-[10px] font-bold caps-5 text-dim">PLAY DM · SAVE-SCOPED</span>
            <span
              className={cn(
                'text-[9.5px] font-bold caps',
                sessionRunning ? 'text-accent animate-pulse' : modelReady ? 'text-ok' : 'text-dim'
              )}
            >
              {sessionRunning ? 'Narrating…' : modelReady ? 'Ready' : 'No model'}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-5 text-faint">NARRATOR AGENT</span>
            <BrowsePick
              value={boundAgent?.id ?? `preset:${DEFAULT_PLAY_DM_PRESET_ID}`}
              options={dmOptions}
              onChange={handleAgentPick}
              placeholder="Game Master (Default)"
              className="h-7 text-[11px]"
              popoverClassName="w-72 p-2"
            />
          </div>

          <ModelReadyControl agent={boundAgent} compact />

          {gameplaySession && (
            <ThinkingSelect
              value={gameplaySession.thinking ?? null}
              fallback={boundAgent?.thinking ? boundAgent.thinking : "model's setting"}
              onChange={handleThinkingChange}
            />
          )}

          <div className="flex flex-wrap gap-1.5 border-t border-line/40 pt-2">
            {sessionRunning && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Square className="h-3 w-3 text-alert" />}
                onClick={handleAbort}
                className="h-6 border-alert/60 px-2 text-[10px] text-alert"
              >
                Stop
              </Button>
            )}
            {!hasMessages && (
              <Button
                size="sm"
                variant="primary"
                icon={<Play className="h-3 w-3" />}
                onClick={() => handleNarrateOpening(close)}
                disabled={busy || !modelReady}
                className="h-6 px-2 text-[10px]"
              >
                Narrate Scene
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              icon={<MessageCircle className="h-3 w-3" />}
              onClick={() => {
                useDialogue.getState().openConversation()
                close()
              }}
              title="Open Conversation window inside Play View"
              className="h-6 px-2 text-[10px]"
            >
              Conversation
            </Button>
            {gameplaySession && (
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw className="h-3 w-3" />}
                onClick={handleRollover}
                title="Start a fresh Play DM context keeping live world state + last exchange"
                className="h-6 px-2 text-[10px]"
              >
                Fresh Context
              </Button>
            )}
          </div>

          {sessionId && (
            <div className="flex items-center justify-between gap-2 border-t border-line/30 pt-1.5 text-[9.5px] text-faint">
              <span className="truncate">Isolated from Chat View · Save log ready</span>
              <button
                type="button"
                onClick={handleCopySessionId}
                title="Copy save-scoped Play DM session ID for review by another agent"
                className="inline-flex shrink-0 items-center gap-1 border border-line/40 tone-well-70 px-1.5 py-0.5 text-[9.5px] text-dim hover:border-accent hover:text-ink cursor-pointer"
              >
                <Copy className="h-2.5 w-2.5" />
                <span>Log ID</span>
              </button>
            </div>
          )}
        </div>
      )}
    </Popover>
  )
}
