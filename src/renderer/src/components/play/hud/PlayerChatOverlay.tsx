import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BedDouble,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Eye,
  Feather,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  ScrollText,
  Skull,
  Sparkles,
  Square,
  Store,
  Swords,
  Users,
  X
} from 'lucide-react'
import type { ChatMessage } from '@shared/types'
import type { DialogueChoice } from '@shared/game/dialogue'
import { GameEntity, type Catalog } from '@shared/game/core'
import { allEntityTags } from '@shared/game/components'
import { effectiveNpcRoles, isNpcAlive, roleBadgesOf } from '@shared/game/npcRoles'
import { pointsDistanceFeet } from '@shared/game/nav'
import { showName } from '@shared/ids'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import type { MapToken } from '../../maps/TokenLayer'
import { AssetMedia } from '../../pictures/AssetMedia'
import { Markdown } from '../../chat/Markdown'
import { useDialogue } from '../dialogue/dialogueStore'
import { sendParleyToChat } from '../parleyBridge'
import { findGameplaySession } from '../gameplaySession'
import { usePlayMode } from '../state/playModeStore'
import { useCurrentSave } from '../useSaves'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { formatPlaceStageRef, mergeStageSets } from '@shared/stageSet'
import { applyStageAudio } from '../../../store/audio'
import { StagePropsLayer } from '../storyboard/StagePropsLayer'
import { usePlayPlacePropHandler } from '../usePlayPlacePropHandler'
import { usePlaceStage } from '../../worlds/usePlaceStage'
import { STAGE_DIRECTION_SPEAKER } from './AgentNarrationStream'
import {
  CharacterStandee,
  StageBackdrop,
  openArtMenu,
  persistNpcPortrait,
  persistPlaceBackdrop,
  type StageDayPhase
} from '../stageVisuals'
import { useSessions } from '../../../store/sessions'
import { useAgents } from '../../../store/agents'
import { useEscapeLayer } from '../../../lib/escape'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { cn } from '../../../lib/cn'

export const PARTY_CIRCLE_SPEAKER = '__party__'
const EARSHOT_RADIUS_FT = 35

function messageTextOf(m: ChatMessage): string {
  return m.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim()
}

function messageImagesOf(m: ChatMessage): string[] {
  const out: string[] = []
  if (m.attachments?.length) {
    for (const id of m.attachments) {
      if (id && !out.includes(id)) out.push(id)
    }
  }
  for (const part of m.parts) {
    if (part.type === 'tool' && part.images?.length) {
      for (const id of part.images) {
        if (id && !out.includes(id)) out.push(id)
      }
    }
  }
  return out
}

function isCreatureLike(tok: MapToken): boolean {
  if (tok.visitor.source === 'creature') return true
  if (tok.visitor.sheet.startsWith('spawner:')) return true
  if (tok.visitor.token.startsWith('creature:')) return true
  return false
}

export interface PlayerChatOverlayProps {
  worldId?: string | null
  saveId?: string | null
  mapId?: string | null
  playerSheet?: string | null
  playerName?: string
  playerImage?: string | null
  partyIds?: string[]
  targetSheet?: string | null
  targetName?: string | null
  targetImage?: string | null
  tokens?: MapToken[]
  catalog?: Catalog | null
  tileWidth?: number
  tileFeet?: number
  placeKey?: string | null
  placeName?: string | null
  placeDescription?: string | null
  backdropImage?: string | null
  dayPhase?: StageDayPhase
  clockLabel?: string | null
  atmosphere?: {
    effects?: readonly VisualEffectInstance[]
    weather?: string | null
    moodPreset?: string | null
    moodStrength?: number
  } | null
  inline?: boolean
  hideLauncher?: boolean
  onInspect?: (sheet: string) => void
  onEngage?: () => void
  onSendFreeform?: (target: string, text: string) => void
  className?: string
}

export function PlayerChatOverlay({
  worldId = null,
  saveId = null,
  mapId = null,
  playerSheet,
  playerName = 'Player',
  playerImage = null,
  partyIds = [],
  targetSheet,
  targetName,
  targetImage = null,
  tokens = [],
  catalog = null,
  tileWidth = 64,
  tileFeet = 5,
  placeKey = null,
  placeName = null,
  placeDescription = null,
  backdropImage = null,
  dayPhase = 'day',
  clockLabel = null,
  atmosphere = null,
  inline = false,
  hideLauncher = false,
  onInspect,
  onEngage,
  onSendFreeform,
  className
}: PlayerChatOverlayProps) {
  const [text, setText] = useState('')
  const [choicesOpen, setChoicesOpen] = useState(true)
  const [plaqueExpanded, setPlaqueExpanded] = useState(false)
  const [pinnedBackdrop, setPinnedBackdrop] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  const agents = useAgents((s) => s.list)
  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, worldId, saveId)
  const sessionId = gameplaySession?.id ?? null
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
  const speakerThing = useDialogue((s) => s.speakerThing)
  const speakerName = useDialogue((s) => s.speakerName)
  const dynamicChoices = useDialogue((s) => s.dynamicChoices)
  const clearDynamicChoices = useDialogue((s) => s.clearDynamicChoices)
  const chatLog = useDialogue((s) => s.playerChatLog)
  const pickChoice = useDialogue((s) => s.pickChoice)
  const closeDialogue = useDialogue((s) => s.closeDialogue)
  const say = useDialogue((s) => s.say)
  const addPlayerChat = useDialogue((s) => s.addPlayerChat)
  const enterShop = usePlayMode((s) => s.enterShop)
  const openRestModal = usePlayMode((s) => s.openRestModal)

  const currentSave = useCurrentSave(worldId ?? '')
  const [npcData, setNpcData] = useState<WorldNpc | null>(null)

  const isOpen = inline || conversationOpen || Boolean(activeNode)

  const resolvedSpeakerSheet = speakerSheet ?? targetSheet ?? null
  const isPartyCircle = resolvedSpeakerSheet === PARTY_CIRCLE_SPEAKER
  const isStageDirection = resolvedSpeakerSheet === STAGE_DIRECTION_SPEAKER
  const resolvedSpeakerName = isStageDirection
    ? 'Stage Direction'
    : isPartyCircle
      ? 'Party Circle'
      : (activeNode?.speakerName ?? speakerName ?? targetName ?? null)

  useEffect(() => {
    setPinnedBackdrop(null)
  }, [placeKey])

  useEffect(() => {
    if (!worldId || !resolvedSpeakerSheet || isPartyCircle || isStageDirection) {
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
  }, [worldId, resolvedSpeakerSheet, isPartyCircle, isStageDirection])

  useEffect(() => {
    if (!sessionId) return
    void useSessions.getState().load(sessionId).catch(noteFailure('play', 'Could not load conversation history'))
  }, [sessionId])

  const lastMessage = sessionMessages?.[sessionMessages.length - 1]
  const lastLen = lastMessage ? messageTextOf(lastMessage).length : 0
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [isOpen, sessionMessages?.length, lastLen, chatLog.length, activeNode?.id, dynamicChoices.length, sessionRunning, plaqueExpanded])

  const handleClose = () => {
    setPlaqueExpanded(false)
    closeDialogue()
    closeConversation()
  }

  useEscapeLayer(!inline && isOpen, handleClose)

  const handleAbort = () => {
    if (!sessionId) return
    void engine('sessions.abort', { id: sessionId }).catch(failed('Could not stop generation'))
  }

  const playerToken = playerSheet ? tokens.find((t) => t.visitor.sheet === playerSheet) : undefined
  const canSpeakWithAnimals = useMemo(() => {
    if (!playerToken?.visitor.game || !catalog) return false
    const ent = GameEntity.fromRecord(playerToken.visitor.game, catalog)
    const tags = allEntityTags(ent)
    return tags.some((t) => {
      const low = t.toLowerCase()
      return low === 'speak_with_animals' || low === 'beast_speech' || low === 'animal_speech'
    })
  }, [playerToken?.visitor.game, catalog])

  const speakerToken =
    resolvedSpeakerSheet && !isPartyCircle && !isStageDirection
      ? tokens.find((t) => t.visitor.sheet === resolvedSpeakerSheet || t.visitor.token === resolvedSpeakerSheet)
      : undefined
  const speakerPortrait =
    npcData?.image ?? speakerToken?.visitor.image ?? (resolvedSpeakerSheet === targetSheet ? targetImage : null)
  const speakerFaction = speakerToken?.visitor.faction ?? npcData?.faction ?? null
  const speakerIsCreature = speakerToken ? isCreatureLike(speakerToken) : false
  const speakerAlive =
    isPartyCircle || isStageDirection ? true : isNpcAlive(npcData, speakerToken?.visitor.game, catalog)
  const speakerRoles = useMemo(
    () => (isPartyCircle || isStageDirection ? null : effectiveNpcRoles(npcData, speakerIsCreature)),
    [isPartyCircle, isStageDirection, npcData, speakerIsCreature]
  )
  const roleBadges = useMemo(
    () => (isPartyCircle || isStageDirection ? [] : roleBadgesOf(npcData, speakerAlive, speakerIsCreature)),
    [isPartyCircle, isStageDirection, npcData, speakerAlive, speakerIsCreature]
  )

  const partySet = useMemo(() => new Set(partyIds), [partyIds])

  const partyCompanions = useMemo(
    () =>
      tokens.filter(
        (t) =>
          Boolean(t.visitor.sheet) &&
          t.visitor.sheet !== playerSheet &&
          partySet.has(t.visitor.sheet)
      ),
    [tokens, playerSheet, partySet]
  )

  const withinEarshot = useMemo(() => {
    const out: { token: MapToken; feet: number; alive: boolean }[] = []
    for (const tok of tokens) {
      if (!tok.visitor.sheet || tok.visitor.sheet === playerSheet) continue
      if (partySet.has(tok.visitor.sheet)) continue
      if (isCreatureLike(tok) && !canSpeakWithAnimals) continue
      const feet = playerToken
        ? Math.round(pointsDistanceFeet(playerToken.at, tok.at, Math.max(1, tileWidth), Math.max(1, tileFeet)))
        : 0
      const isCurrentSpeaker = tok.visitor.sheet === resolvedSpeakerSheet
      if (playerToken && feet > EARSHOT_RADIUS_FT && !isCurrentSpeaker) continue
      out.push({
        token: tok,
        feet,
        alive: isNpcAlive(null, tok.visitor.game, catalog)
      })
    }
    return out.sort((a, b) => a.feet - b.feet)
  }, [tokens, playerSheet, partySet, canSpeakWithAnimals, playerToken, tileWidth, tileFeet, resolvedSpeakerSheet, catalog])

  const npcCustomChoices = useMemo(() => {
    if (!speakerAlive || isStageDirection) return []
    const raw = npcData?.dialogueOptions ?? []
    const flags = currentSave?.flags ?? {}
    return raw.filter((c) => {
      if (c.condition?.flagRequired && !flags[c.condition.flagRequired]) return false
      if (c.condition?.flagForbidden && flags[c.condition.flagForbidden]) return false
      return true
    })
  }, [speakerAlive, isStageDirection, npcData?.dialogueOptions, currentSave?.flags])

  const visibleChoices: DialogueChoice[] = useMemo(() => {
    if (!speakerAlive || isStageDirection) return []
    const seen = new Set<string>()
    const out: DialogueChoice[] = []
    for (const c of [...(activeNode?.choices ?? []), ...npcCustomChoices, ...dynamicChoices]) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push(c)
    }
    return out
  }, [speakerAlive, isStageDirection, activeNode?.choices, npcCustomChoices, dynamicChoices])

  const latestSceneImage = useMemo(() => {
    if (!sessionMessages?.length) return null
    for (let i = sessionMessages.length - 1; i >= 0; i--) {
      const imgs = messageImagesOf(sessionMessages[i])
      if (imgs.length) return imgs[imgs.length - 1]
    }
    return null
  }, [sessionMessages])

  const placeStage = usePlaceStage(worldId && placeKey ? formatPlaceStageRef(worldId, placeKey) : null)?.stage
  const handleStagePropInteract = usePlayPlacePropHandler({
    world: worldId,
    saveId,
    mapId,
    placeKey,
    playerSheet: playerSheet ?? null,
    flags: currentSave?.flags ?? {}
  })
  const effectiveBackdrop = pinnedBackdrop ?? placeStage?.backdrop ?? backdropImage ?? latestSceneImage
  const combinedEffects = useMemo(
    () => mergeStageSets(placeStage, { effects: atmosphere?.effects ? [...atmosphere.effects] : undefined })?.effects,
    [placeStage, atmosphere?.effects]
  )

  useEffect(() => {
    if (!isOpen || !placeStage?.audio) return
    return applyStageAudio(placeStage.audio)
  }, [isOpen, placeStage?.audio])

  const resolvedPlayerPortrait = playerImage ?? playerToken?.visitor.image ?? null
  const displayPlayerName = showName(playerName)
  const displaySpeakerName = resolvedSpeakerName ? showName(resolvedSpeakerName) : null

  const dispatchMessage = (said: string, overrideTarget?: { sheet: string | null; name: string }) => {
    const trimmed = said.trim()
    if (!trimmed) return

    clearDynamicChoices()

    // PERMANENT STAGE DIRECTION CHANNEL (User -> DM Agent, NOT in-character speech!)
    if (isStageDirection && !overrideTarget) {
      addPlayerChat('Stage Direction', trimmed, 'dm')
      sendParleyToChat({
        npcSheet: null,
        npcName: 'Narrator',
        worldId,
        saveId,
        playerSheet: playerSheet ?? null,
        playerName: displayPlayerName,
        placeKey,
        said: `[Stage Direction from Player — out-of-character direction for the scene, not spoken aloud by ${displayPlayerName}] ${trimmed}`,
        flags: currentSave?.flags
      })
      onSendFreeform?.('director', trimmed)
      return
    }

    if (playerSheet) {
      say(playerSheet, displayPlayerName, trimmed)
    } else {
      addPlayerChat(displayPlayerName, trimmed, 'pc')
    }

    if (isPartyCircle && !overrideTarget) {
      const companionNames = partyCompanions.map((c) => showName(c.visitor.name)).join(', ')
      sendParleyToChat({
        npcSheet: null,
        npcName: companionNames ? `Party (${companionNames})` : 'Party',
        worldId,
        saveId,
        playerSheet: playerSheet ?? null,
        playerName: displayPlayerName,
        placeKey,
        said: companionNames ? `[Party Circle with ${companionNames}] ${trimmed}` : trimmed,
        flags: currentSave?.flags
      })
      onSendFreeform?.('party', trimmed)
      return
    }

    const targetSheetToUse = overrideTarget ? overrideTarget.sheet : (speakerAlive ? resolvedSpeakerSheet : null)
    const targetNameToUse = overrideTarget
      ? overrideTarget.name
      : speakerAlive
        ? (displaySpeakerName ?? 'Narrator')
        : 'Narrator'

    sendParleyToChat({
      npcSheet: targetSheetToUse,
      thing: overrideTarget ? null : speakerThing,
      npcName: targetNameToUse,
      worldId,
      saveId,
      playerSheet: playerSheet ?? null,
      playerName: displayPlayerName,
      placeKey,
      said: !speakerAlive && displaySpeakerName ? `[Looking at fallen ${displaySpeakerName}] ${trimmed}` : trimmed,
      script: speakerAlive ? (npcData?.script ?? null) : null,
      flags: currentSave?.flags
    })

    onSendFreeform?.(targetNameToUse, trimmed)
  }

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    dispatchMessage(trimmed)
    setText('')
  }

  const merchantRole = speakerRoles?.merchant
  const canTrade = Boolean(merchantRole?.enabled && (merchantRole.tableId || merchantRole.staticStock?.length || npcData?.lootTableId))
  const innkeeperRole = speakerRoles?.innkeeper
  const canHostInn = Boolean(innkeeperRole?.enabled)
  const questRole = speakerRoles?.questGiver
  const trainerRole = speakerRoles?.trainer
  const hasSessionMessages = Boolean(sessionMessages && sessionMessages.length > 0)

  if (!isOpen) {
    if (hideLauncher) return null
    return (
      <button
        type="button"
        onClick={() => openConversation(targetSheet ?? null, targetName ?? null)}
        title={displaySpeakerName ? `Speak with ${displaySpeakerName}` : 'Open scene dialogue'}
        className={cn(
          'shell-slate pointer-events-auto absolute bottom-3 left-3 z-30 flex h-9 items-center gap-2 px-3 font-display text-[12px] font-bold shadow-xl cursor-pointer',
          className
        )}
      >
        <MessageCircle className={cn('h-3.5 w-3.5 text-accent', sessionRunning && 'animate-pulse')} />
        <span>{displaySpeakerName ? displaySpeakerName : 'Speak'}</span>
      </button>
    )
  }

  // In compact comic mode show the most recent exchange cleanly; in expanded folio show full history
  const shownMessages = hasSessionMessages
    ? plaqueExpanded || inline
      ? sessionMessages!
      : sessionMessages!.slice(-2)
    : []

  const proseStream = (
    <div
      ref={scrollRef}
      onWheel={(e) => {
        // Scrolling upward into history smoothly breathes the plaque open!
        if (!inline && !plaqueExpanded && e.deltaY < -18 && sessionMessages && sessionMessages.length > 2) {
          setPlaqueExpanded(true)
        }
      }}
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto font-body leading-[1.72] text-ink select-text',
        inline ? 'px-4 py-3 text-[13px]' : 'px-6 py-3 text-[15px]'
      )}
    >
      {hasSessionMessages ? (
        shownMessages.map((m) => {
          const body = messageTextOf(m)
          const imgs = messageImagesOf(m)
          const isAssistant = m.role === 'assistant'
          const hasThought = m.parts.some((p) => p.type === 'thought')
          if (!body && !imgs.length && !isAssistant) return null

          return (
            <div key={m.id} className="flex flex-col gap-2">
              {(plaqueExpanded || inline || !isAssistant) && (
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      'font-display text-[12px] font-semibold tracking-wide',
                      isAssistant ? 'text-accent' : 'text-tint-cyan'
                    )}
                  >
                    {isAssistant ? (displaySpeakerName ?? activeAgent?.name ?? 'Narrator') : displayPlayerName}
                  </span>
                  <span className="font-data text-[9px] text-faint/70">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              )}

              {imgs.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {imgs.map((imgId) => (
                    <div key={imgId} className="group/pic relative overflow-hidden shadow-2xl">
                      <AssetMedia id={imgId} className="max-h-[260px] w-full object-cover" />
                      {!inline && (
                        <button
                          type="button"
                          onClick={() => {
                            setPinnedBackdrop(imgId)
                            if (worldId && placeKey) void persistPlaceBackdrop(worldId, placeKey, imgId)
                          }}
                          className="shell-slate absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold text-ink opacity-0 transition-opacity group-hover/pic:opacity-100 hover:text-accent cursor-pointer"
                        >
                          <ImageIcon className="h-3 w-3" />
                          <span>Use as Backdrop</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {body ? (
                isAssistant ? (
                  <Markdown text={body} className="font-body text-[15px] leading-[1.72] text-ink/95" />
                ) : (
                  <p className="whitespace-pre-wrap text-[14px] italic text-tint-cyan/90">&ldquo;{body}&rdquo;</p>
                )
              ) : !imgs.length ? (
                <span className="animate-pulse text-[13px] italic text-dim">
                  {hasThought ? 'Weighing a reply…' : 'Speaking…'}
                </span>
              ) : null}
            </div>
          )
        })
      ) : chatLog.length > 0 ? (
        chatLog.slice(plaqueExpanded ? 0 : -3).map((c) => (
          <div key={c.id} className="flex flex-col gap-0.5">
            <span className={cn('font-display text-[12px] font-semibold', c.kind === 'pc' ? 'text-tint-cyan' : 'text-accent')}>
              {c.speaker}
            </span>
            <p className="whitespace-pre-wrap text-ink/95">{c.text}</p>
          </div>
        ))
      ) : activeNode && activeNode.prompt.trim() ? (
        <p className="font-body text-[16px] leading-[1.78] text-ink">&ldquo;{activeNode.prompt}&rdquo;</p>
      ) : speakerRoles?.talkable?.greeting && speakerAlive ? (
        <p className="font-body text-[16px] leading-[1.78] text-ink">&ldquo;{speakerRoles.talkable.greeting}&rdquo;</p>
      ) : (
        <p className="py-2 font-body text-[14.5px] italic text-dim/90">
          {sessionRunning
            ? 'Setting the scene…'
            : isStageDirection
              ? 'Direct the scene as author — shift weather, skip time, cue an arrival, or steer the DM without speaking in character.'
              : !speakerAlive && displaySpeakerName
                ? `${displaySpeakerName} lies silent. Describe what you do.`
                : isPartyCircle
                  ? 'Your companions gather around. Speak freely to plan the road ahead.'
                  : displaySpeakerName
                    ? `${displaySpeakerName} meets your gaze, waiting for you to speak.`
                    : 'Speak or describe what you do to unfold the scene.'}
        </p>
      )}
    </div>
  )

  const choicesAndComposer = (
    <div className={cn('shrink-0 flex flex-col gap-2', inline ? 'px-3 pb-3 pt-1' : 'px-6 pb-4 pt-1')}>
      {visibleChoices.length > 0 && (
        <div className="flex flex-col gap-1">
          {choicesOpen && (
            <div className="flex flex-wrap gap-1.5">
              {visibleChoices.map((choice, i) => (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => pickChoice(choice, 0, displayPlayerName)}
                  className="shell-slate inline-flex items-baseline gap-2 px-3 py-1.5 text-left text-[12.5px] text-ink/90 transition-all hover:border-l-2 hover:border-l-accent hover:text-ink cursor-pointer"
                >
                  <span className="font-data text-[10.5px] font-bold text-accent">{i + 1}</span>
                  <span>
                    {choice.check ? (
                      <span className="mr-1.5 font-data text-[10px] font-semibold text-tint-cyan">
                        [{choice.check.stat.toUpperCase()} DC {choice.check.dc}]
                      </span>
                    ) : null}
                    {choice.label}
                  </span>
                </button>
              ))}
            </div>
          )}
          {visibleChoices.length > 3 && (
            <button
              type="button"
              onClick={() => setChoicesOpen((v) => !v)}
              className="self-start text-[10px] italic text-faint hover:text-accent cursor-pointer"
            >
              {choicesOpen ? 'Hide choices' : `Show ${visibleChoices.length} choices`}
            </button>
          )}
        </div>
      )}

      {/* CREATIVE MINIMAL IN-PLAQUE SPEAKING / STAGE DIRECTION LINE */}
      <div className="flex items-center gap-3 border-t border-line/20 pt-2.5">
        {!inline && (
          <div
            title={isStageDirection ? 'Directing as Author / Player' : displayPlayerName}
            className={cn(
              'hidden sm:flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden shadow-md',
              isStageDirection ? 'bg-tint-purple/20 text-tint-purple' : 'ring-1 ring-tint-cyan/45'
            )}
          >
            {isStageDirection ? (
              <Feather className="h-4 w-4" />
            ) : resolvedPlayerPortrait ? (
              <AssetMedia id={resolvedPlayerPortrait} className="h-full w-full object-cover object-top" />
            ) : (
              <span className="font-display text-[11px] font-bold text-tint-cyan">
                {displayPlayerName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
        )}

        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          }}
          placeholder={
            isStageDirection
              ? 'Direct the scene as author… (weather, twists, pacing, awakenings)'
              : !speakerAlive && displaySpeakerName
                ? `Describe what you do near fallen ${displaySpeakerName}…`
                : isPartyCircle
                  ? 'Speak to your gathered companions…'
                  : displaySpeakerName
                    ? `Answer ${displaySpeakerName}…`
                    : 'Speak or act in the scene…'
          }
          className="min-h-[36px] max-h-[96px] flex-1 resize-none bg-transparent py-1.5 font-body text-[14px] leading-snug text-ink placeholder:text-faint/75 focus:outline-none"
        />

        {sessionRunning ? (
          <button
            type="button"
            onClick={handleAbort}
            className="shell-slate flex h-8 shrink-0 items-center gap-1.5 border-l-2 border-l-alert px-3 text-[11.5px] font-semibold text-alert hover:bg-alert hover:text-on-accent cursor-pointer"
          >
            <Square className="h-3 w-3" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!text.trim()}
            className={cn(
              'shell-slate flex h-8 shrink-0 items-center gap-1.5 px-3.5 font-display text-[12px] font-bold transition-all',
              text.trim()
                ? isStageDirection
                  ? 'border-l-2 border-l-tint-purple text-tint-purple hover:bg-tint-purple hover:text-on-accent cursor-pointer'
                  : 'border-l-2 border-l-accent text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                : 'text-faint opacity-45 cursor-not-allowed'
            )}
          >
            <span>{isStageDirection ? 'Direct' : 'Speak'}</span>
            <CornerDownLeft className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )

  if (inline) {
    return (
      <div className={cn('flex h-full w-full flex-col overflow-hidden bg-bg/85 font-ui text-ink', className)}>
        {proseStream}
        {choicesAndComposer}
      </div>
    )
  }

  const canPaintSpeaker = Boolean(
    worldId && resolvedSpeakerSheet && !isPartyCircle && !isStageDirection && splitNpcRef(resolvedSpeakerSheet)
  )
  const canPaintScene = Boolean(worldId && placeKey)
  const hasExplicitSceneArt = Boolean(pinnedBackdrop || placeStage?.backdrop || latestSceneImage)

  return (
    <div ref={stageRef} className={cn('pointer-events-auto absolute inset-0 z-40 overflow-hidden font-ui text-ink', className)}>
      {/* 1. LIVE WORLD BREATHES BEHIND (HADES STYLE!) OR FULL-BLEED PAINTED SCENE BACKDROP */}
      {hasExplicitSceneArt || effectiveBackdrop ? (
        <StageBackdrop
          backdropImage={effectiveBackdrop}
          ambientImage={speakerPortrait ?? partyCompanions[0]?.visitor.image ?? null}
          dayPhase={dayPhase}
          darken="light"
          camera={placeStage?.camera ?? null}
          blurBackdrop={!hasExplicitSceneArt && !placeKey}
        >
          {placeStage?.props?.length ? (
            <>
              <StagePropsLayer
                props={placeStage.props}
                zBand="behind_cast"
                triggerKey={placeKey ?? 'stage'}
                flags={currentSave?.flags ?? {}}
                onInteract={handleStagePropInteract}
                className="z-[1]"
              />
              <StagePropsLayer
                props={placeStage.props}
                zBand="over_cast"
                triggerKey={placeKey ?? 'stage'}
                flags={currentSave?.flags ?? {}}
                onInteract={handleStagePropInteract}
                className="z-[6]"
              />
              <StagePropsLayer
                props={placeStage.props}
                zBand="over_ui"
                triggerKey={placeKey ?? 'stage'}
                flags={currentSave?.flags ?? {}}
                onInteract={handleStagePropInteract}
                className="z-[26]"
              />
            </>
          ) : null}
        </StageBackdrop>
      ) : (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 80% at 50% 45%, color-mix(in srgb, var(--color-bg) 32%, transparent) 0%, color-mix(in srgb, var(--color-bg) 82%, transparent) 100%)'
          }}
        />
      )}

      {/* SPLIT-PASS MULTI-EFFECT VISUAL STACK: Lighting z-[1], Atmosphere/Lens z-[18] over standee z-15 & under plaque z-25, Impact z-[45] */}
      <VisualEffectsLayer
        effects={combinedEffects}
        weather={atmosphere?.weather}
        moodPreset={atmosphere?.moodPreset}
        moodStrength={atmosphere?.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[18]"
        impactZ="z-[45]"
        targetRef={stageRef}
        busScope="play"
      />

      {/* 2. FLOATING TOP STAGE STRIP: PERMANENT STAGE DIRECTION + PORTRAIT MEDALLIONS + SCENE CONTROLS */}
      <header className="relative z-30 flex items-center justify-between gap-4 px-5 pt-3.5 select-none">
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1">
          {/* PERMANENT STAGE DIRECTION CHANNEL (PLAYER -> DM AGENT) */}
          <button
            type="button"
            onClick={() => setSpeaker(STAGE_DIRECTION_SPEAKER, 'Stage Direction')}
            title="Stage Direction — speak to the DM as author (weather, pacing, twists, not in-character speech)"
            className={cn(
              'shell-slate flex h-10 shrink-0 items-center gap-2 px-3 font-display text-[12px] font-bold shadow-lg transition-all cursor-pointer',
              isStageDirection
                ? 'border-l-2 border-l-tint-purple text-tint-purple -translate-y-0.5'
                : 'text-dim opacity-85 hover:opacity-100 hover:text-tint-purple'
            )}
          >
            <Feather className="h-3.5 w-3.5" />
            <span>Stage Direction</span>
          </button>

          {partyCompanions.length > 0 && (
            <button
              type="button"
              onClick={() => setSpeaker(PARTY_CIRCLE_SPEAKER, 'Party Circle')}
              title="Speak with your whole party"
              className={cn(
                'shell-slate flex h-10 shrink-0 items-center gap-2 px-2.5 font-display text-[11.5px] font-semibold shadow-lg transition-all cursor-pointer',
                isPartyCircle
                  ? 'border-l-2 border-l-tint-cyan text-tint-cyan -translate-y-0.5'
                  : 'text-dim opacity-85 hover:opacity-100 hover:text-tint-cyan'
              )}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Party</span>
            </button>
          )}

          {partyCompanions.map((tok) => {
            const active = tok.visitor.sheet === resolvedSpeakerSheet
            const name = showName(tok.visitor.name)
            return (
              <button
                key={tok.visitor.sheet}
                type="button"
                onClick={() => setSpeaker(tok.visitor.sheet, tok.visitor.name)}
                title={`${name} · Companion`}
                className={cn(
                  'relative h-10 w-10 shrink-0 overflow-hidden shadow-lg transition-all cursor-pointer',
                  active
                    ? 'scale-105 ring-2 ring-tint-cyan'
                    : 'ring-1 ring-tint-cyan/45 opacity-80 hover:scale-105 hover:opacity-100'
                )}
              >
                {tok.visitor.image ? (
                  <AssetMedia id={tok.visitor.image} className="h-full w-full object-cover object-top" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-bg/80 font-display text-[11px] font-bold text-tint-cyan">
                    {name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </button>
            )
          })}

          {withinEarshot.map(({ token: tok, feet, alive }) => {
            const active = tok.visitor.sheet === resolvedSpeakerSheet
            const name = showName(tok.visitor.name)
            return (
              <button
                key={tok.visitor.sheet}
                type="button"
                onClick={() => setSpeaker(tok.visitor.sheet, tok.visitor.name)}
                title={alive ? `${name} (${feet} ft)` : `${name} (Fallen)`}
                className={cn(
                  'relative h-10 w-10 shrink-0 overflow-hidden shadow-lg transition-all cursor-pointer',
                  active
                    ? 'scale-105 ring-2 ring-accent'
                    : 'ring-1 ring-line/45 opacity-80 hover:scale-105 hover:opacity-100 hover:ring-accent/70',
                  !alive && 'grayscale opacity-65'
                )}
              >
                {tok.visitor.image ? (
                  <AssetMedia id={tok.visitor.image} className="h-full w-full object-cover object-top" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-bg/80 font-display text-[11px] font-bold text-accent">
                    {name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                {!alive && (
                  <span className="absolute inset-0 flex items-center justify-center bg-bg/55 text-alert">
                    <Skull className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(placeName || clockLabel) && (
            <div className="hidden md:flex items-center gap-2 px-2 py-1 text-[11.5px] text-ink/90 drop-shadow">
              {placeName && (
                <span className="inline-flex items-center gap-1 font-display font-semibold">
                  <MapPin className="h-3 w-3 text-accent" />
                  <span>{placeName}</span>
                </span>
              )}
              {clockLabel && <span className="font-data text-[10px] text-dim">{clockLabel}</span>}
            </div>
          )}

          {canPaintScene && (
            <button
              type="button"
              onClick={(e) =>
                openArtMenu(e, {
                  title: 'Scene Backdrop',
                  currentImage: effectiveBackdrop,
                  prompt: [
                    `Atmospheric illustrated comic / RPG scene background of ${placeName || 'an adventure location'}`,
                    placeDescription ? placeDescription.slice(0, 180) : null,
                    `${dayPhase} lighting, dramatic painterly style, no characters, no text`
                  ]
                    .filter(Boolean)
                    .join(', '),
                  onPicked: async (assetId) => {
                    setPinnedBackdrop(assetId)
                    if (worldId && placeKey) await persistPlaceBackdrop(worldId, placeKey, assetId)
                  }
                })
              }
              title="Generate or pick painted scene artwork"
              className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">Scene Art</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            title="Return to world [Esc]"
            className="shell-slate inline-flex h-8 items-center gap-1.5 px-3 text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
          >
            <span>Leave</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* 3. OVERSIZED UNBOXED CHARACTER STANDEE RISING DIRECTLY OVER THE SCENE (HADES STYLE!) */}
      {!isStageDirection && (
        <div className="pointer-events-none absolute bottom-0 left-0 top-12 z-15 hidden md:flex w-[44%] max-w-[540px] items-end overflow-hidden">
          {isPartyCircle ? (
            <div className="pointer-events-auto flex h-full w-full items-end justify-center gap-2 px-6 pb-8 pt-6">
              {partyCompanions.length > 0 ? (
                partyCompanions.slice(0, 4).map((c, idx) => (
                  <button
                    key={c.visitor.sheet}
                    type="button"
                    onClick={() => setSpeaker(c.visitor.sheet, c.visitor.name)}
                    className="group relative h-[84%] flex-1 overflow-hidden transition-transform duration-300 hover:-translate-y-2 cursor-pointer"
                    style={{ marginBottom: `${(idx % 2) * 16}px` }}
                  >
                    <CharacterStandee image={c.visitor.image ?? null} name={showName(c.visitor.name)} align="center" />
                  </button>
                ))
              ) : (
                <div className="flex flex-col items-center gap-2 pb-20 text-dim">
                  <Users className="h-12 w-12 text-tint-cyan/50 stroke-[1.25]" />
                </div>
              )}
            </div>
          ) : (
            <div className="pointer-events-auto h-full w-full">
              <CharacterStandee
                image={speakerPortrait}
                name={displaySpeakerName ?? placeName ?? 'World Scene'}
                fallen={!speakerAlive}
                artActionLabel={speakerPortrait ? 'Change Art' : 'Paint Portrait'}
                onArtAction={
                  canPaintSpeaker && worldId && resolvedSpeakerSheet
                    ? (e) =>
                        openArtMenu(e, {
                          title: `${displaySpeakerName ?? 'Character'} Portrait`,
                          currentImage: speakerPortrait,
                          prompt: `Bold comic-painted Hades-inspired RPG character illustration of ${displaySpeakerName ?? 'an adventurer'}${speakerFaction ? `, ${speakerFaction}` : ''}, expressive dynamic stance, dramatic warm rim lighting, clean painted art`,
                          onPicked: async (assetId) => {
                            const saved = await persistNpcPortrait(worldId, resolvedSpeakerSheet, npcData, assetId)
                            if (saved) setNpcData(saved)
                          }
                        })
                    : undefined
                }
              />
            </div>
          )}
        </div>
      )}

      {/* 4. SCULPTED FLUID-EXPANDING LOWER HADES / COMIC DIALOGUE PLAQUE */}
      <section
        className={cn(
          'shell-slate absolute bottom-4 right-5 z-25 flex flex-col p-0 shadow-[0_24px_70px_color-mix(in_srgb,var(--color-shade)_94%,transparent)] transition-[height] duration-300 ease-out',
          isStageDirection ? 'left-5 mx-auto max-w-[880px]' : 'left-5 md:left-[32%]',
          plaqueExpanded ? 'h-[68vh]' : 'h-[min(36vh,310px)] min-h-[220px]'
        )}
        style={{
          '--c': isStageDirection
            ? 'var(--color-tint-purple)'
            : isPartyCircle
              ? 'var(--color-tint-cyan)'
              : !speakerAlive
                ? 'var(--color-alert)'
                : 'var(--color-accent)'
        } as React.CSSProperties}
      >
        {/* CARVED OVERLAPPING SPEAKER CREST RIDGE + INLINE ROLE ACTIONS + SMOOTH EXPAND */}
        <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/25 bg-gradient-to-r from-accent/12 via-transparent to-transparent px-6 py-2.5 select-none">
          <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
            <h1 className="truncate font-display text-[22px] font-bold leading-none text-ink drop-shadow">
              {displaySpeakerName ?? placeName ?? 'World Scene'}
            </h1>
            <span className="text-[11.5px] italic text-dim">
              {isStageDirection
                ? 'Author → DM'
                : isPartyCircle
                  ? `${partyCompanions.length} companions gathered`
                  : !speakerAlive
                    ? 'Fallen · Silent'
                    : (speakerFaction ?? (roleBadges[0]?.label || (activeAgent?.name ?? 'Speaking')))}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* LIVE ROLE ACTIONS RIGHT ON THE PLAQUE RIDGE */}
            {resolvedSpeakerSheet && !isPartyCircle && !isStageDirection && (
              <>
                {canTrade && speakerAlive && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      enterShop({
                        shopKey: `npc:${npcData?.id ?? resolvedSpeakerSheet}`,
                        merchantSheet: resolvedSpeakerSheet,
                        title: merchantRole?.shopTitle || `${displaySpeakerName ?? npcData?.title ?? 'Merchant'}'s Wares`,
                        tableId: merchantRole?.tableId || npcData?.lootTableId || '',
                        staticStock: merchantRole?.staticStock,
                        buyRate: merchantRole?.buyRate ?? 1,
                        sellRate: merchantRole?.sellRate ?? 0.5,
                        intro: merchantRole?.intro,
                        backdropImage: merchantRole?.backdropImage ?? null,
                        returnTo: 'conversation'
                      })
                    }}
                    className="shell-slate inline-flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 text-[11px] font-bold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                  >
                    <Store className="h-3 w-3" />
                    <span>Trade</span>
                  </button>
                )}

                {canHostInn && speakerAlive && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      openRestModal({
                        label: innkeeperRole?.innName || `${displaySpeakerName ?? 'Inn'} · Lodging`,
                        allowShort: true,
                        allowLong: true,
                        costGold: innkeeperRole?.costGold ?? 5,
                        setsRespawn: innkeeperRole?.setsRespawn ?? true,
                        wellRestedBuff: innkeeperRole?.wellRestedBuff ?? '',
                        safe: true,
                        map: mapId ?? undefined,
                        placeKey
                      })
                    }}
                    className="shell-slate inline-flex h-7 items-center gap-1 border-l-2 border-l-tint-cyan px-2.5 text-[11px] font-semibold text-tint-cyan hover:bg-tint-cyan hover:text-on-accent cursor-pointer"
                  >
                    <BedDouble className="h-3 w-3" />
                    <span>Room{innkeeperRole?.costGold ? ` · ${innkeeperRole.costGold} GP` : ''}</span>
                  </button>
                )}

                {questRole?.enabled && speakerAlive && (
                  <button
                    type="button"
                    onClick={() => dispatchMessage('Do you have any work, contracts, or pressing matters I could help with?')}
                    className="shell-slate inline-flex h-7 items-center gap-1 px-2.5 text-[11px] text-ink hover:text-accent cursor-pointer"
                  >
                    <ScrollText className="h-3 w-3 text-accent" />
                    <span>Work</span>
                  </button>
                )}

                {trainerRole?.enabled && speakerAlive && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchMessage(
                        `Could you train me${trainerRole.specialty ? ` in ${trainerRole.specialty}` : ''}? What would it take?`
                      )
                    }
                    className="shell-slate inline-flex h-7 items-center gap-1 px-2.5 text-[11px] text-tint-purple hover:text-ink cursor-pointer"
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>Train</span>
                  </button>
                )}

                {onInspect && (
                  <button
                    type="button"
                    onClick={() => onInspect(resolvedSpeakerSheet)}
                    title="Inspect character"
                    className="shell-slate inline-flex h-7 items-center gap-1 px-2 text-[11px] text-dim hover:text-ink cursor-pointer"
                  >
                    <Eye className="h-3 w-3" />
                  </button>
                )}

                {onEngage && speakerAlive && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose()
                      onEngage()
                    }}
                    title="Engage in combat"
                    className="shell-slate inline-flex h-7 items-center gap-1 px-2 text-[11px] font-semibold text-alert hover:bg-alert hover:text-on-accent cursor-pointer"
                  >
                    <Swords className="h-3 w-3" />
                  </button>
                )}
              </>
            )}

            {/* FLUID PLAQUE EXPAND / COMPACT TOGGLE */}
            <button
              type="button"
              onClick={() => setPlaqueExpanded((v) => !v)}
              title={plaqueExpanded ? 'Compact comic view' : 'Expand to read full scene history'}
              className="shell-slate inline-flex h-7 items-center gap-1 px-2.5 text-[10.5px] font-semibold text-dim hover:text-accent cursor-pointer"
            >
              {plaqueExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{plaqueExpanded ? 'Compact' : 'Read Full'}</span>
            </button>
          </div>
        </div>

        {proseStream}
        {choicesAndComposer}
      </section>
    </div>
  )
}
