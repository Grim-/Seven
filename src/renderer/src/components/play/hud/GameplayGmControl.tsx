import { useEffect, useState } from 'react'
import { BookOpen, MessageCircle, Play, RefreshCw, Square, Unlink } from 'lucide-react'
import { useAgents } from '../../../store/agents'
import { useSessions } from '../../../store/sessions'
import { useDialogue } from '../dialogue/dialogueStore'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { cn } from '../../../lib/cn'
import { Button, Popover } from '../../ui'
import { ModelReadyControl } from '../ModelReadyControl'
import {
  detachGameplaySession,
  findGameplaySession,
  rolloverGameplaySession,
  startGameplaySession
} from '../gameplaySession'

export interface GameplayGmControlProps {
  worldId: string | null
  worldName?: string | null
  saveId: string | null
  playerSheet: string | null
  playerName: string
}

export function GameplayGmControl({
  worldId,
  worldName = null,
  saveId,
  playerSheet,
  playerName
}: GameplayGmControlProps) {
  const agents = useAgents((s) => s.list)
  const sessions = useSessions((s) => s.list)
  const [presets, setPresets] = useState<{ id: string; name: string; installed: boolean }[]>([])
  const [pickedAgentId, setPickedAgentId] = useState('')
  const [starting, setStarting] = useState(false)

  const gameplaySession = findGameplaySession(sessions, worldId, saveId)
  const sessionId = gameplaySession?.id ?? null
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))
  const boundAgent = gameplaySession ? (agents.find((a) => a.id === gameplaySession.agentId) ?? null) : null

  useEffect(() => {
    if (!worldId || gameplaySession) return
    void engine('agents.presets', { role: 'gameplay' })
      .then((list) => setPresets(list.map((p) => ({ id: p.id, name: p.name, installed: p.installed }))))
      .catch(noteFailure('play', 'Could not load gameplay agent presets'))
  }, [worldId, gameplaySession, agents.length])

  useEffect(() => {
    if (!sessionId) return
    void useSessions.getState().load(sessionId).catch(noteFailure('play', 'Could not load Gameplay Chat messages'))
  }, [sessionId])

  const presetIds = new Set(presets.map((p) => p.id))
  const defaultChoice = presets[0]?.id ?? agents[0]?.id ?? ''
  const effectiveAgentId =
    pickedAgentId && (agents.some((a) => a.id === pickedAgentId) || presetIds.has(pickedAgentId))
      ? pickedAgentId
      : defaultChoice
  const selectedPreset = presets.find((p) => p.id === effectiveAgentId && !agents.some((a) => a.id === p.id)) ?? null
  const selectedAgent = agents.find((a) => a.id === effectiveAgentId) ?? null

  const handleStartGameplay = (close: () => void) => {
    if (!worldId || !effectiveAgentId || starting) return
    setStarting(true)
    void startGameplaySession({
      agentId: effectiveAgentId,
      presetId: selectedPreset?.id ?? null,
      worldId,
      worldName,
      saveId,
      playerSheet,
      playerName
    })
      .then(() => close())
      .catch(failed('Could not start Gameplay Chat'))
      .finally(() => setStarting(false))
  }

  const handleAbort = () => {
    if (!sessionId) return
    void engine('sessions.abort', { id: sessionId }).catch(failed('Could not stop generation'))
  }

  const handleRollover = () => {
    if (!gameplaySession) return
    void rolloverGameplaySession(gameplaySession.id).catch(failed('Could not roll over Gameplay Chat'))
  }

  const handleDetach = (close: () => void) => {
    if (!gameplaySession) return
    void detachGameplaySession(gameplaySession.id)
      .then(() => close())
      .catch(failed('Could not detach Gameplay Chat'))
  }

  return (
    <Popover
      side="bottom"
      align="start"
      disabled={!worldId}
      title="Game Master & model controls"
      className="w-80 border border-line tone-panel-95 p-3 font-ui shadow-2xl backdrop-blur-[calc(var(--panel-blur)*1.5)]"
      trigger={
        <span
          className={cn(
            'inline-flex h-6 items-center gap-1.5 border px-2 font-ui text-[10.5px] font-medium transition-colors cursor-pointer',
            gameplaySession
              ? sessionRunning
                ? 'border-accent/80 bg-accent/15 text-ink'
                : 'border-tint-cyan/50 tone-well-80 text-ink hover:border-tint-cyan'
              : 'border-accent/60 bg-accent/10 text-accent hover:border-accent hover:bg-accent/20'
          )}
        >
          <BookOpen className={cn('h-3 w-3 shrink-0', sessionRunning ? 'text-accent animate-pulse' : 'text-tint-cyan')} />
          <span className="max-w-[130px] truncate">
            {gameplaySession ? `GM: ${boundAgent?.name ?? 'Active'}` : 'GM: Setup'}
          </span>
          {sessionRunning && <span className="h-1.5 w-1.5 bg-accent animate-pulse" />}
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
            <span className="font-label text-[10px] font-bold caps-5 text-dim">
              {gameplaySession ? 'GAME MASTER · BOUND' : 'GAME MASTER SETUP'}
            </span>
            {gameplaySession && (
              <span className={cn('text-[9.5px] font-bold caps', sessionRunning ? 'text-accent animate-pulse' : 'text-ok')}>
                {sessionRunning ? 'Narrating…' : 'Ready'}
              </span>
            )}
          </div>

          {!gameplaySession ? (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-faint">Narrator Agent</span>
                <select
                  value={effectiveAgentId}
                  onChange={(e) => setPickedAgentId(e.target.value)}
                  aria-label="Choose agent for Gameplay Chat"
                  className="h-7 w-full border border-line/70 tone-well-90 px-2 font-ui text-[11px] text-ink outline-none focus:border-accent"
                >
                  {agents.length === 0 && presets.length === 0 ? (
                    <option value="">No agents available</option>
                  ) : (
                    <>
                      {presets
                        .filter((p) => !agents.some((a) => a.id === p.id))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Default)
                          </option>
                        ))}
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <ModelReadyControl agent={selectedAgent} compact />

              <Button
                size="sm"
                variant="primary"
                icon={<Play className="h-3 w-3" />}
                onClick={() => handleStartGameplay(close)}
                disabled={!worldId || !effectiveAgentId || starting}
                className="h-7 w-full justify-center text-[10.5px]"
              >
                {starting ? 'STARTING…' : 'START GAMEPLAY'}
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] font-semibold text-ink">{boundAgent?.name ?? 'Game Master'}</span>
                <span className="truncate text-[10px] text-faint">{gameplaySession.title}</span>
              </div>

              <ModelReadyControl agent={boundAgent} compact />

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
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="h-3 w-3" />}
                  onClick={handleRollover}
                  title="Continue in a fresh session (keeps live state + last exchange)"
                  className="h-6 px-2 text-[10px]"
                >
                  Fresh Session
                </Button>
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
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Unlink className="h-3 w-3 text-alert" />}
                  onClick={() => handleDetach(close)}
                  title="Detach Gameplay Chat from this world"
                  className="h-6 px-2 text-[10px] text-alert hover:bg-alert/10"
                >
                  Detach
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Popover>
  )
}
