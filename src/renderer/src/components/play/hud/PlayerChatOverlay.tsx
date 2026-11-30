import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Eye, MessageCircle, ScrollText, Square, Store, Swords, X } from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import type { DialogueChoice } from '@shared/game/dialogue'
import { showName } from '@shared/ids'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import type { MapToken } from '../../maps/TokenLayer'
import { SheetPortrait } from '../../data/SheetPortrait'
import { Markdown } from '../../chat/Markdown'
import { useDialogue } from '../dialogue/dialogueStore'
import { sendParleyToChat } from '../parleyBridge'
import { findGameplaySession } from '../gameplaySession'
import { usePlayMode } from '../state/playModeStore'
import { useCurrentSave } from '../useSaves'
import { useFocusedConversation } from '../../../lib/conversation'
import { useSessions } from '../../../store/sessions'
import { useAgents } from '../../../store/agents'
import { useEscapeLayer } from '../../../lib/escape'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { Button } from '../../ui/Button'
import { cn } from '../../../lib/cn'

function messageTextOf(m: ChatMessage): string {
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

export interface PlayerChatOverlayProps {
  worldId?: string | null
  saveId?: string | null
  playerSheet?: string | null
  playerName?: string
  playerImage?: string | null
  targetSheet?: string | null
  targetName?: string | null
  targetImage?: string | null
  tokens?: MapToken[]
  placeKey?: string | null
  placeName?: string | null
  inline?: boolean
  onInspect?: (sheet: string) => void
  onEngage?: () => void
  onSendFreeform?: (target: string, text: string) => void
  className?: string
}

export function PlayerChatOverlay({
  worldId = null,
  saveId = null,
  playerSheet,
  playerName = 'Player',
  playerImage = null,
  targetSheet,
  targetName,
  targetImage = null,
  tokens = [],
  placeKey = null,
  placeName = null,
  inline = false,
  onInspect,
  onEngage,
  onSendFreeform,
  className
}: PlayerChatOverlayProps) {
  const [text, setText] = useState('')
  const [choicesOpen, setChoicesOpen] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)

  const agents = useAgents((s) => s.list)
  const sessions = useSessions((s) => s.list)
  const focusedConv = useFocusedConversation()
  const gameplaySession = findGameplaySession(sessions, worldId, saveId)
  const sessionId = gameplaySession?.id ?? focusedConv?.sessionId ?? null
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))
  const activeSession = sessionId ? (sessions.find((s) => s.id === sessionId) ?? null) : null
  const activeAgent = activeSession ? (agents.find((a) => a.id === activeSession.agentId) ?? null) : null

  const conversationOpen = useDialogue((s) => s.conversationOpen)
  const openConversation = useDialogue((s) => s.openConversation)
  const closeConversation = useDialogue((s) => s.closeConversation)
  const setSpeaker = useDialogue((s) => s.setSpeaker)
  const activeNode = useDialogue((s) => s.activeNode)
  const speakerSheet = useDialogue((s) => s.speakerSheet)
  const speakerName = useDialogue((s) => s.speakerName)
  const dynamicChoices = useDialogue((s) => s.dynamicChoices)
  const clearDynamicChoices = useDialogue((s) => s.clearDynamicChoices)
  const chatLog = useDialogue((s) => s.playerChatLog)
  const pickChoice = useDialogue((s) => s.pickChoice)
  const closeDialogue = useDialogue((s) => s.closeDialogue)
  const say = useDialogue((s) => s.say)
  const addPlayerChat = useDialogue((s) => s.addPlayerChat)
  const enterShop = usePlayMode((s) => s.enterShop)

  const currentSave = useCurrentSave(worldId ?? '')
  const [npcData, setNpcData] = useState<WorldNpc | null>(null)

  const isOpen = inline || conversationOpen || Boolean(activeNode)

  const resolvedSpeakerSheet = speakerSheet ?? targetSheet ?? null
  const resolvedSpeakerName = activeNode?.speakerName ?? speakerName ?? targetName ?? null

  useEffect(() => {
    if (!worldId || !resolvedSpeakerSheet) {
      setNpcData(null)
      return
    }
    const npcRef = splitNpcRef(resolvedSpeakerSheet)
    if (!npcRef) {
      setNpcData(null)
      return
    }
    let alive = true
    void engine('npcs.get', { id: npcRef.id, world: npcRef.world || worldId, layer: 'play' })
      .then((npc) => {
        if (alive) setNpcData(npc)
      })
      .catch(() => {
        if (alive) setNpcData(null)
      })
    return () => {
      alive = false
    }
  }, [worldId, resolvedSpeakerSheet])

  useEffect(() => {
    if (!sessionId) return
    void useSessions.getState().load(sessionId).catch(noteFailure('play', 'Could not load conversation history'))
  }, [sessionId])

  const lastMessage = sessionMessages?.[sessionMessages.length - 1]
  const lastLen = lastMessage ? messageTextOf(lastMessage).length : 0
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [isOpen, sessionMessages?.length, lastLen, chatLog.length, activeNode?.id, dynamicChoices.length, sessionRunning])

  const handleClose = () => {
    closeDialogue()
    closeConversation()
  }

  useEscapeLayer(!inline && isOpen, handleClose)

  const handleAbort = () => {
    if (!sessionId) return
    void engine('sessions.abort', { id: sessionId }).catch(failed('Could not stop generation'))
  }

  const speakerToken = resolvedSpeakerSheet
    ? tokens.find((t) => t.visitor.sheet === resolvedSpeakerSheet || t.visitor.token === resolvedSpeakerSheet)
    : undefined
  const speakerPortrait = speakerToken?.visitor.image ?? (resolvedSpeakerSheet === targetSheet ? targetImage : null)
  const speakerFaction = speakerToken?.visitor.faction ?? npcData?.faction ?? null
  const isQuestNpc = Boolean(npcData?.script?.isQuestNpc)

  const nearbyParticipants = useMemo(
    () =>
      tokens.filter(
        (t) =>
          Boolean(t.visitor.sheet) &&
          t.visitor.sheet !== playerSheet &&
          t.visitor.source !== 'creature'
      ),
    [tokens, playerSheet]
  )

  const npcCustomChoices = useMemo(() => {
    const raw = npcData?.dialogueOptions ?? []
    const flags = currentSave?.flags ?? {}
    return raw.filter((c) => {
      if (c.condition?.flagRequired && !flags[c.condition.flagRequired]) return false
      if (c.condition?.flagForbidden && flags[c.condition.flagForbidden]) return false
      return true
    })
  }, [npcData?.dialogueOptions, currentSave?.flags])

  const visibleChoices: DialogueChoice[] = useMemo(() => {
    const seen = new Set<string>()
    const out: DialogueChoice[] = []
    for (const c of [...(activeNode?.choices ?? []), ...npcCustomChoices, ...dynamicChoices]) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push(c)
    }
    return out
  }, [activeNode?.choices, npcCustomChoices, dynamicChoices])

  const playerToken = playerSheet ? tokens.find((t) => t.visitor.sheet === playerSheet) : undefined
  const resolvedPlayerPortrait = playerImage ?? playerToken?.visitor.image ?? null
  const displayPlayerName = showName(playerName)
  const displaySpeakerName = resolvedSpeakerName ? showName(resolvedSpeakerName) : null

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed) return

    clearDynamicChoices()
    if (playerSheet) {
      say(playerSheet, displayPlayerName, trimmed)
    } else {
      addPlayerChat(displayPlayerName, trimmed, 'pc')
    }

    sendParleyToChat({
      npcSheet: resolvedSpeakerSheet,
      npcName: displaySpeakerName ?? 'Narrator',
      worldId,
      saveId,
      playerSheet: playerSheet ?? null,
      playerName: displayPlayerName,
      placeKey,
      said: trimmed,
      script: npcData?.script ?? null,
      flags: currentSave?.flags
    })

    onSendFreeform?.(displaySpeakerName ?? 'dm', trimmed)
    setText('')
  }

  // IDLE BOTTOM-LEFT LAUNCHER (never overlaps bottom-center Action Bar)
  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => openConversation(targetSheet ?? null, targetName ?? null)}
        title={displaySpeakerName ? `Open conversation with ${displaySpeakerName}` : 'Open conversation window'}
        className={cn(
          'pointer-events-auto absolute bottom-3 left-3 z-30 flex h-8 items-center gap-2 border tone-panel-95 px-3 font-ui text-[11px] font-semibold shadow-[0_6px_20px_color-mix(in_srgb,var(--color-shade)_80%,transparent)] backdrop-blur-[calc(var(--panel-blur)*1.5)] transition-colors cursor-pointer',
          sessionRunning
            ? 'border-accent/80 text-ink'
            : 'border-line-strong/80 text-ink hover:border-accent hover:text-accent',
          className
        )}
      >
        <MessageCircle className={cn('h-3.5 w-3.5 shrink-0', sessionRunning ? 'text-accent animate-pulse' : 'text-accent')} />
        <span>{displaySpeakerName ? `Talk · ${displaySpeakerName}` : 'Conversation'}</span>
        {sessionRunning && <span className="h-1.5 w-1.5 bg-accent animate-pulse" />}
      </button>
    )
  }

  const hasSessionMessages = Boolean(sessionMessages && sessionMessages.length > 0)

  const windowBody = (
    <div
      className={cn(
        'flex overflow-hidden border border-line-strong tone-panel-95 font-ui text-ink shadow-[0_24px_60px_color-mix(in_srgb,var(--color-shade)_92%,transparent)]',
        inline ? 'h-full w-full flex-col' : 'h-[min(90vh,860px)] w-[min(1260px,calc(100%-3rem))]',
        className
      )}
    >
      {/* LEFT PORTRAIT RAIL (shown in full in-Play Conversation Window) */}
      {!inline && (
        <div className="hidden sm:flex w-[224px] shrink-0 flex-col justify-between border-r border-line/60 tone-well-95 p-3.5 select-none">
          {/* Active Speaker / Scene Anchor */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="relative flex h-[196px] w-full items-center justify-center overflow-hidden border-2 border-accent/75 tone-panel-80 shadow-[0_0_24px_color-mix(in_srgb,var(--color-accent)_calc(18%*var(--glow)),transparent)]">
              {speakerPortrait ? (
                <SheetPortrait image={speakerPortrait} className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-2 text-center">
                  <div className="flex h-14 w-14 items-center justify-center border border-accent/50 tone-well-70 font-body text-[18px] font-bold text-accent">
                    {(displaySpeakerName ?? placeName ?? 'GM').slice(0, 2).toUpperCase()}
                  </div>
                  <span className="font-label text-[9px] caps-8 text-dim">
                    {displaySpeakerName ? 'Speaking' : 'Scene'}
                  </span>
                </div>
              )}
            </div>

            <div className="w-full text-center">
              <div className="flex items-center justify-center gap-1.5">
                <span className="truncate text-[12px] font-bold text-ink">
                  {displaySpeakerName ?? placeName ?? 'World Scene'}
                </span>
                {isQuestNpc && (
                  <span
                    title="Quest NPC with active DM plot script"
                    className="inline-flex shrink-0 items-center gap-0.5 border border-accent/60 bg-accent/15 px-1 py-px font-label text-[8px] font-bold caps text-accent"
                  >
                    <ScrollText className="h-2.5 w-2.5" />
                    <span>Quest</span>
                  </span>
                )}
              </div>
              <div className="truncate text-[9.5px] text-faint">
                {speakerFaction ?? (displaySpeakerName ? 'In Conversation' : (activeAgent?.name ?? 'Narrator'))}
              </div>
            </div>

            {resolvedSpeakerSheet && (
              <div className="mt-1 grid w-full grid-cols-2 gap-1 text-[10px] font-semibold">
                {onInspect && (
                  <button
                    type="button"
                    onClick={() => onInspect(resolvedSpeakerSheet)}
                    className="flex items-center justify-center gap-1 border border-line/60 tone-panel-60 py-1 text-dim hover:border-accent hover:text-ink transition-colors cursor-pointer"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Inspect</span>
                  </button>
                )}
                {npcData?.lootTableId && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      enterShop({
                        shopKey: `npc:${npcData.id}`,
                        merchantSheet: resolvedSpeakerSheet,
                        title: `${displaySpeakerName ?? npcData.title}'s Wares`,
                        tableId: npcData.lootTableId!,
                        buyRate: 1,
                        sellRate: 0.5,
                        returnTo: 'conversation'
                      })
                    }}
                    className="flex items-center justify-center gap-1 border border-accent/60 bg-accent/15 py-1 text-accent hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
                  >
                    <Store className="h-3 w-3" />
                    <span>Trade</span>
                  </button>
                )}
                {onEngage && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      onEngage()
                    }}
                    className={cn(
                      'flex items-center justify-center gap-1 border border-alert/60 bg-alert/15 py-1 text-alert hover:bg-alert hover:text-ink transition-colors cursor-pointer',
                      npcData?.lootTableId && onInspect && 'col-span-2'
                    )}
                  >
                    <Swords className="h-3 w-3" />
                    <span>Engage</span>
                  </button>
                )}
              </div>
            )}

            {/* Multi-NPC Scene Participant Switcher */}
            {nearbyParticipants.length > 1 && (
              <div className="mt-2 flex w-full flex-col gap-1 border-t border-line/40 pt-2">
                <span className="font-label text-[8.5px] font-bold caps-8 text-faint">NEARBY</span>
                <div className="flex max-h-32 flex-col gap-1 overflow-y-auto">
                  {nearbyParticipants.map((tok) => {
                    const active = tok.visitor.sheet === resolvedSpeakerSheet
                    return (
                      <button
                        key={tok.visitor.sheet}
                        type="button"
                        onClick={() => setSpeaker(tok.visitor.sheet, tok.visitor.name)}
                        className={cn(
                          'flex items-center gap-1.5 border px-1.5 py-1 text-left text-[10.5px] transition-colors cursor-pointer',
                          active
                            ? 'border-accent/70 bg-accent/15 font-semibold text-ink'
                            : 'border-line/35 tone-panel-60 text-dim hover:border-line hover:text-ink'
                        )}
                      >
                        <SheetPortrait image={tok.visitor.image ?? null} className="h-4 w-4 shrink-0 border border-line/40" />
                        <span className="truncate">{showName(tok.visitor.name)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Player Portrait Anchor */}
          <div className="flex items-center gap-2 border-t border-line/40 pt-2.5">
            <div className="h-9 w-9 shrink-0 overflow-hidden border border-line-strong tone-panel-70">
              {resolvedPlayerPortrait ? (
                <SheetPortrait image={resolvedPlayerPortrait} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[11px] font-bold text-dim">
                  {displayPlayerName.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold text-ink">{displayPlayerName}</div>
              <div className="text-[9.5px] text-faint">Speaking as you</div>
            </div>
          </div>
        </div>
      )}

      {/* RIGHT MAIN CONVERSATION COLUMN (Full-height scrollable LLM prose + choices + RP composer) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-line/50 tone-surface-80 px-4 py-2 select-none">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-label text-[10.5px] font-bold caps-8 text-accent">
              {displaySpeakerName
                ? `Conversation · ${displaySpeakerName}`
                : placeName
                  ? `Conversation · ${placeName}`
                  : 'Conversation'}
            </span>
            {sessionRunning && (
              <span className="text-[9.5px] font-semibold text-tint-cyan animate-pulse">Writing…</span>
            )}
          </div>

          {!inline && (
            <button
              type="button"
              onClick={handleClose}
              title="Return to map (Esc)"
              className="flex items-center gap-1 border border-line/60 tone-well-70 px-2.5 py-0.5 text-[10px] font-semibold text-dim hover:border-accent hover:text-ink transition-colors cursor-pointer"
            >
              <span>Return to Map [Esc]</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* SCROLLABLE PROSE & DIALOGUE CHRONICLE */}
        <div
          ref={scrollRef}
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4 font-body text-[13.5px] leading-[1.68] text-ink select-text"
        >
          {hasSessionMessages ? (
            sessionMessages!.map((m) => {
              const body = messageTextOf(m)
              const isAssistant = m.role === 'assistant'
              const hasThought = m.parts.some((p) => p.type === 'thought')
              if (!body && !isAssistant) return null
              return (
                <div
                  key={m.id}
                  className={cn(
                    'flex flex-col gap-1 border-l-2 pl-4',
                    isAssistant ? 'border-accent/70' : 'border-tint-cyan/65'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 font-ui text-[10px] font-bold caps-8">
                    <span className={isAssistant ? 'text-accent' : 'text-tint-cyan'}>
                      {isAssistant ? (displaySpeakerName ?? activeAgent?.name ?? 'Narrator') : displayPlayerName}
                    </span>
                    <span className="font-normal text-faint">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {body ? (
                    isAssistant ? (
                      <Markdown text={body} className="font-body text-[13.5px] leading-[1.68] text-ink" />
                    ) : (
                      <div className="whitespace-pre-wrap text-ink/90">{body}</div>
                    )
                  ) : (
                    <span className="animate-pulse text-[12px] text-dim">
                      {hasThought ? 'Thinking…' : 'Writing…'}
                    </span>
                  )}
                </div>
              )
            })
          ) : chatLog.length > 0 ? (
            chatLog.map((c) => (
              <div
                key={c.id}
                className={cn(
                  'flex flex-col gap-1 border-l-2 pl-4',
                  c.kind === 'pc'
                    ? 'border-tint-cyan/65'
                    : c.kind === 'npc'
                      ? 'border-accent/70'
                      : 'border-tint-purple/70'
                )}
              >
                <div className="flex items-center justify-between gap-2 font-ui text-[10px] font-bold caps-8">
                  <span className={c.kind === 'pc' ? 'text-tint-cyan' : 'text-accent'}>{c.speaker}</span>
                  <span className="font-normal text-faint">{c.at}</span>
                </div>
                <div className="whitespace-pre-wrap text-ink">{c.text}</div>
              </div>
            ))
          ) : activeNode && activeNode.prompt.trim() ? (
            <div className="flex flex-col gap-1 border-l-2 border-accent/70 pl-4">
              <div className="font-ui text-[10px] font-bold caps-8 text-accent">
                {displaySpeakerName ?? 'Speaker'}
              </div>
              <p className="text-ink">&ldquo;{activeNode.prompt}&rdquo;</p>
            </div>
          ) : (
            <div className="text-[12.5px] text-faint">
              {sessionRunning
                ? 'Setting the scene…'
                : displaySpeakerName
                  ? `Begin speaking with ${displaySpeakerName} below.`
                  : 'Speak or describe what you do below to continue the scene.'}
            </div>
          )}

          {/* Show current dialogue tree prompt if a tree is active with non-empty prompt and session messages are also shown */}
          {hasSessionMessages && activeNode && activeNode.prompt.trim() && (
            <div className="flex flex-col gap-1 border-l-2 border-accent/70 bg-accent/[0.04] py-2 pl-4 pr-3">
              <div className="font-ui text-[10px] font-bold caps-8 text-accent">
                {displaySpeakerName ?? 'Speaker'}
              </div>
              <p className="text-ink">&ldquo;{activeNode.prompt}&rdquo;</p>
            </div>
          )}
        </div>

        {/* OPTIONAL COLLAPSIBLE QUICK RESPONSES / DM OFFERED CHOICES (COMPLETELY HIDDEN WHEN EMPTY) */}
        {visibleChoices.length > 0 && (
          <div className="shrink-0 border-t border-line/40 tone-surface-70 px-4 py-2">
            <div className="mb-1.5 flex items-center justify-between font-ui text-[9.5px] text-faint select-none">
              <span className="font-bold caps-8">Choices</span>
              <button
                type="button"
                onClick={() => setChoicesOpen((v) => !v)}
                className="hover:text-accent transition-colors cursor-pointer"
              >
                {choicesOpen ? 'Hide' : `Show (${visibleChoices.length})`}
              </button>
            </div>
            {choicesOpen && (
              <div className="flex flex-wrap gap-1.5">
                {visibleChoices.map((choice, i) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => pickChoice(choice, 0, displayPlayerName)}
                    className="flex items-baseline gap-1.5 border border-line/60 tone-well-70 px-2.5 py-1 text-left text-[11px] text-dim hover:border-accent hover:bg-accent/10 hover:text-ink transition-colors cursor-pointer"
                  >
                    <span className="font-bold text-accent">{i + 1}.</span>
                    <span>
                      {choice.check ? (
                        <span className="mr-1 font-semibold text-tint-cyan">
                          [{choice.check.stat.toUpperCase()} DC {choice.check.dc}]
                        </span>
                      ) : null}
                      {choice.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MULTI-LINE RP COMPOSER */}
        <div className="shrink-0 flex items-end gap-2 border-t border-line/50 tone-well-90 px-4 py-2.5">
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder={
              displaySpeakerName
                ? `Speak to ${displaySpeakerName} or describe your action… (Enter to send, Shift+Enter for newline)`
                : 'Speak or describe what you do… (Enter to send, Shift+Enter for newline)'
            }
            className="min-h-[44px] max-h-[112px] flex-1 resize-none border border-line/70 tone-panel-70 px-3 py-1.5 font-body text-[13px] leading-snug text-ink placeholder:text-faint focus:border-accent outline-none"
          />
          {sessionRunning ? (
            <Button
              size="sm"
              variant="badge"
              onClick={handleAbort}
              className="h-[44px] shrink-0 border-alert/70 px-3.5 text-[11px] text-alert hover:bg-alert/15"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              onClick={handleSend}
              disabled={!text.trim()}
              className="h-[44px] shrink-0 px-4 text-[11px]"
            >
              <span>Speak</span>
              <CornerDownLeft className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )

  if (inline) return windowBody

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-scrim/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
    >
      {windowBody}
    </div>
  )
}
