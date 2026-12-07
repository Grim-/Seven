import { useCallback, useEffect, useMemo } from 'react'
import type { StoryboardRunResult } from '@shared/game/storyboards'
import { ListPane, ListToggle, Split } from '../components/ui'
import { useAgents } from '../store/agents'
import { useApp } from '../store/app'
import { draftOf, useSessions } from '../store/sessions'
import { useChatStoryboards } from '../store/chatStoryboards'
import { usePlayHandoff } from '../store/playHandoff'
import { useListPrefs } from '../lib/listPrefs'
import { useCompactLayout } from '../lib/form'
import { useConversation } from '../lib/conversation'
import { queueComposer } from '../lib/composer'
import { engine } from '../lib/ipc'
import { failed } from '../lib/notify'
import { applyChatAtmosphere } from '../components/backdrop/backdropActions'
import { StoryboardRunner } from '../components/play/StoryboardRunner'
import { ChatList } from './chat/ChatList'
import { ChatStoryboardModal } from './chat/ChatStoryboardModal'
import { Conversation } from './chat/Conversation'
import { CinemaChat } from './chat/CinemaChat'
import { ChatViewSwitcherModal } from './chat/ChatViewSwitcherModal'
import { useCinema } from '../lib/cinema'
import { setChatViewMode, useChatViewSwitcher } from '../lib/chatViewMode'
import { isTypingTarget, matchesKeybind } from '../store/keybinds'

function formatResultPacketPrompt(result: StoryboardRunResult, inActiveChat: boolean): string {
  const sections: string[] = []
  if (result.directive?.trim()) {
    sections.push(result.directive.trim())
  }
  if (result.includeChronicle && result.chronicle.length > 0) {
    const header = inActiveChat ? `Scene recap (${result.title})` : `Opening (${result.title})`
    sections.push(`${header}:\n${result.chronicle.map((line) => `- ${line}`).join('\n')}`)
  }
  if (result.style?.trim()) {
    sections.push(`Tone & style: ${result.style.trim()}`)
  }
  if (result.directorNotes && result.directorNotes.length > 0) {
    sections.push(`Direction:\n${result.directorNotes.map((note) => `- ${note}`).join('\n')}`)
  }
  if (result.attachRefs && result.attachRefs.length > 0) {
    sections.push(`References: ${result.attachRefs.join(', ')}`)
  }
  const cleanVars = Object.entries(result.vars ?? {}).filter(([k]) => !k.startsWith('__'))
  if (!result.directive?.trim() && cleanVars.length > 0) {
    sections.push(`Context:\n${cleanVars.map(([k, v]) => `- ${k}: ${String(v)}`).join('\n')}`)
  }
  return sections.join('\n\n')
}

export function ChatView() {
  const conv = useConversation()
  const [listPrefs, saveList] = useListPrefs('chatList', { open: true, width: 288 })
  const compact = useCompactLayout()
  const [cinema, setCinema] = useCinema()
  const toggleViewSwitcher = useChatViewSwitcher((s) => s.toggle)
  const setViewSwitcherOpen = useChatViewSwitcher((s) => s.setOpen)
  const activeStoryboardId = useChatStoryboards((s) => s.activeStoryboardId)
  const launchMode = useChatStoryboards((s) => s.launchMode)
  const initialVars = useChatStoryboards((s) => s.initialVars)
  const closeStoryboard = useChatStoryboards((s) => s.close)
  const agents = useAgents((s) => s.list)
  const sessionsList = useSessions((s) => s.list)

  const ambientVars = useMemo(() => {
    const activeSession = conv.sessionId ? sessionsList.find((s) => s.id === conv.sessionId) : null
    const agentId = activeSession?.agentId ?? draftOf(useSessions.getState(), conv.key).agentId
    const agent = agents.find((a) => a.id === agentId)
    return {
      ...(agent?.name ? { agent_name: agent.name } : {}),
      ...(activeSession?.title ? { chat_title: activeSession.title } : {}),
      ...(initialVars ?? {})
    }
  }, [conv.sessionId, conv.key, sessionsList, agents, initialVars])

  const handleStoryboardComplete = useCallback(
    (result: StoryboardRunResult) => {
      if (result.targetView === 'play_view') {
        usePlayHandoff.getState().request({
          worldId: result.targetWorldId || '',
          mode: result.playHandoffMode,
          playerSheetId: result.playerSheetId,
          placeKey: result.targetPlaceKey,
          atmosphere: result.atmosphere,
          openingPrompt: result.directive,
          chronicle: result.includeChronicle ? result.chronicle : undefined
        })
        useApp.getState().setView('play')
        return
      }

      if (result.targetView === 'chat_default') setChatViewMode('default')
      else if (result.targetView === 'chat_tabletop') setChatViewMode('tabletop')
      else if (result.targetView === 'chat_cinema') setChatViewMode('cinema')

      const store = useSessions.getState()
      const boardSessionId = result.sessionId?.trim() || null
      const startFresh =
        result.newSession !== undefined
          ? result.newSession || (!conv.sessionId && !boardSessionId)
          : !boardSessionId && (launchMode === 'new_chat' || !conv.sessionId)
      const nextConv = startFresh
        ? (() => {
            store.startNew(conv, result.agentId)
            return { ...conv, sessionId: null }
          })()
        : boardSessionId
          ? (() => {
              conv.go(boardSessionId)
              return { ...conv, sessionId: boardSessionId }
            })()
          : conv
      const sendMode = result.handoffSendMode ?? 'send'
      const prompt = formatResultPacketPrompt(result, !startFresh)

      void (async () => {
        const targetSessionId = await store.ensureSession(nextConv)
        const wantsAgentChar =
          result.agentCharacterMode === 'set' || result.agentCharacterMode === 'unset'
        const wantsUserChar =
          result.userCharacterMode === 'set' || result.userCharacterMode === 'unset' || Boolean(result.playerSheetId)
        if (wantsAgentChar || wantsUserChar) {
          const existingMeta = useSessions.getState().list.find((s) => s.id === targetSessionId)
          const prevScene = existingMeta?.scene ?? {
            almanacId: '',
            where: '',
            characters: []
          }
          const nextScene = {
            ...prevScene,
            ...(result.agentCharacterMode === 'unset'
              ? { agentSheetMode: 'unset' as const, agentSheet: null }
              : result.agentCharacterMode === 'set'
                ? { agentSheetMode: 'set' as const, agentSheet: result.agentSheetId || null }
                : {}),
            ...(result.userCharacterMode === 'unset'
              ? { playerSheetMode: 'unset' as const, playerSheet: null }
              : result.userCharacterMode === 'set' || result.playerSheetId
                ? { playerSheetMode: 'set' as const, playerSheet: result.playerSheetId || null }
                : {})
          }
          await engine('sessions.setScene', { id: targetSessionId, scene: nextScene })
            .then(() => store.refresh())
            .catch(failed('Could not bind session characters'))
        }
        if (result.atmosphere) {
          await applyChatAtmosphere(targetSessionId, result.atmosphere).catch(failed('Could not apply chat atmosphere'))
        }
        if (sendMode === 'open_only') return
        if (sendMode === 'draft') {
          if (prompt.trim()) queueComposer(conv.key, prompt, true)
          return
        }
        if (prompt.trim()) {
          await store.send({ ...nextConv, sessionId: targetSessionId }, prompt)
        }
      })().catch(failed('Could not continue chat from storyboard'))
    },
    [conv, launchMode]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return
      if (!matchesKeybind('chat.cycleMode', e)) return
      const open = useChatViewSwitcher.getState().open
      if (!open && isTypingTarget(e)) return
      if (document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      toggleViewSwitcher()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      setViewSwitcherOpen(false)
    }
  }, [toggleViewSwitcher, setViewSwitcherOpen])

  if (activeStoryboardId) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-bg">
        <StoryboardRunner
          world=""
          storyboardId={activeStoryboardId}
          sessionId={conv.sessionId}
          save={null}
          playerSheet={null}
          playerGame={null}
          catalog={null}
          initialVars={ambientVars}
          mode="stage"
          onComplete={handleStoryboardComplete}
          onFinish={closeStoryboard}
        />
      </div>
    )
  }

  return (
    <>
      {cinema ? (
        <CinemaChat onLeave={() => setCinema(false)} />
      ) : (
        <div className="h-full p-3 tablet:p-0">
          <Split>
            <ListPane
              id="chats"
              open={listPrefs.open}
              width={listPrefs.width}
              min={200}
              max={560}
              reset={288}
              onWidth={(w) => saveList({ width: w })}
              onClose={() => saveList({ open: false })}
            >
              <ChatList
                selected={conv.sessionId}
                onOpen={(id) => {
                  conv.go(id)
                  if (compact) saveList({ open: false })
                }}
                onNew={(agentId) => {
                  useSessions.getState().startNew(conv, agentId)
                  if (compact) saveList({ open: false })
                }}
                onDeleted={(id) => id === conv.sessionId && conv.go(null)}
              />
            </ListPane>
            <Conversation lead={<ListToggle open={listPrefs.open} onToggle={() => saveList({ open: !listPrefs.open })} what="the chat list" />} />
          </Split>
        </div>
      )}
      <ChatStoryboardModal />
      <ChatViewSwitcherModal />
    </>
  )
}
