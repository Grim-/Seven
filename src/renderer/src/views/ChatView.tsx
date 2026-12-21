import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { StoryboardRunResult } from '@shared/game/storyboards'
import { ListPane, ListToggle, Split } from '../components/ui'
import { useAgents } from '../store/agents'
import { draftOf, useSessions } from '../store/sessions'
import { useChatStoryboards } from '../store/chatStoryboards'
import { useChatViewSwitcher } from '../lib/chatViewMode'
import { useListPrefs } from '../lib/listPrefs'
import { useCompactLayout } from '../lib/form'
import { useConversation } from '../lib/conversation'
import { StoryboardRunner } from '../components/play/StoryboardRunner'
import { routeStoryboardResult } from '../components/play/storyboard/handoffRoutes'
import { ChatList } from './chat/ChatList'
import { ChatStoryboardModal } from './chat/ChatStoryboardModal'
import { Conversation } from './chat/Conversation'
import { CinemaChat } from './chat/CinemaChat'
import { ChatViewSwitcherModal } from './chat/ChatViewSwitcherModal'
import { useCinema } from '../lib/cinema'
import { isTypingTarget, matchesKeybind } from '../store/keybinds'

export function ChatView() {
  const conv = useConversation()
  const [listPrefs, saveList] = useListPrefs('chatList', { open: true, width: 288 })
  const compact = useCompactLayout()
  const [cinema, setCinema] = useCinema()
  const toggleViewSwitcher = useChatViewSwitcher((s) => s.toggle)
  const setViewSwitcherOpen = useChatViewSwitcher((s) => s.setOpen)
  const activeStoryboardId = useChatStoryboards((s) => s.activeStoryboardId)
  const resumedRun = useChatStoryboards((s) => s.run)
  const launchMode = useChatStoryboards((s) => s.launchMode)
  const initialVars = useChatStoryboards((s) => s.initialVars)
  const testLaunch = useChatStoryboards((s) => s.test)
  const launchNonce = useChatStoryboards((s) => s.launchNonce)
  const closeStoryboard = useChatStoryboards((s) => s.close)
  const exitStoryboard = useChatStoryboards((s) => s.exit)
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

  const deliveredResult = useRef(false)
  useEffect(() => {
    deliveredResult.current = false
  }, [activeStoryboardId, launchNonce])

  const handleStoryboardComplete = useCallback(
    (result: StoryboardRunResult) => {
      deliveredResult.current = true
      routeStoryboardResult(
        // Editor test runs continue the chat that is open instead of opening a new chat every test.
        testLaunch && conv.sessionId ? { ...result, newSession: false } : result,
        { conv, launchMode }
      )
    },
    [conv, launchMode, testLaunch]
  )

  /** A run that handed a result to the chat stays here so its reply is seen; otherwise go back where the run was launched from. */
  const finishStoryboard = useCallback(() => {
    if (deliveredResult.current) closeStoryboard()
    else exitStoryboard()
  }, [closeStoryboard, exitStoryboard])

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
          run={resumedRun}
          sessionId={conv.sessionId}
          save={null}
          playerSheet={null}
          playerGame={null}
          catalog={null}
          initialVars={ambientVars}
          startNodeId={testLaunch?.startNodeId ?? null}
          restart={Boolean(testLaunch)}
          launchKey={launchNonce}
          mode="stage"
          onComplete={handleStoryboardComplete}
          onCancel={exitStoryboard}
          onFinish={finishStoryboard}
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
                onHome={() => {
                  conv.go(null)
                  if (compact) saveList({ open: false })
                }}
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
