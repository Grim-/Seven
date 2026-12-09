import type { StoryboardHandoffTarget, StoryboardRunResult } from '@shared/game/storyboards'
import { setChatViewMode } from '../../../lib/chatViewMode'
import { queueComposer } from '../../../lib/composer'
import { focusedConversation, type Conversation } from '../../../lib/conversation'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useApp } from '../../../store/app'
import { usePlayHandoff } from '../../../store/playHandoff'
import { useSessions } from '../../../store/sessions'
import { applyChatAtmosphere } from '../../backdrop/backdropActions'

export interface StoryboardRouteOpts {
  /** The chat this run belongs to, when a chat started it. */
  conv?: Conversation | null
  /** The world the screen showing the run is in, for `current` and for keeping its save. */
  fallbackWorld?: string
  /** How the chat opened the board, used only when the output node says nothing about a new chat. */
  launchMode?: string | null
  /** What `current` means for this screen: where the run came from. Chat continuation when not given. */
  here?: (result: StoryboardRunResult) => void
}

type HandoffRoute = (result: StoryboardRunResult, opts: StoryboardRouteOpts) => void

/** The agent prompt override: the node's prompt text and Return Directive, then the run's context. */
function agentPromptOf(result: StoryboardRunResult, inActiveChat: boolean): string {
  const sections: string[] = []
  if (result.agentPrompt?.trim()) sections.push(result.agentPrompt.trim())
  else if (result.directive?.trim()) sections.push(result.directive.trim())
  if (result.includeChronicle && result.chronicle.length > 0) {
    const header = inActiveChat ? `Scene recap (${result.title})` : `Opening (${result.title})`
    sections.push(`${header}:\n${result.chronicle.map((line) => `- ${line}`).join('\n')}`)
  }
  if (result.style?.trim()) sections.push(`Tone & style: ${result.style.trim()}`)
  if (result.directorNotes && result.directorNotes.length > 0) {
    sections.push(`Direction:\n${result.directorNotes.map((note) => `- ${note}`).join('\n')}`)
  }
  if (result.attachRefs && result.attachRefs.length > 0) sections.push(`References: ${result.attachRefs.join(', ')}`)
  const cleanVars = Object.entries(result.vars ?? {}).filter(([k]) => !k.startsWith('__'))
  if (cleanVars.length > 0) {
    sections.push(`Storyboard variables:\n${cleanVars.map(([k, v]) => `- ${k}: ${String(v)}`).join('\n')}`)
  }
  return sections.join('\n\n')
}

/** Puts the prompt override on the chat and rebuilds its instructions so it (and any new character binding) applies now. */
async function applyAgentPrompt(sessionId: string, result: StoryboardRunResult, prompt: string, rebind: boolean): Promise<void> {
  if (prompt.trim()) {
    await engine('sessions.setPromptOverride', {
      id: sessionId,
      override: { mode: result.promptMode ?? 'append', text: prompt }
    }).catch(failed('Could not set the agent prompt for this chat'))
    return
  }
  if (rebind) await engine('sessions.refreshInstructions', { id: sessionId }).catch(failed('Could not refresh the chat instructions'))
}

/** Binds the characters the output node named to the chat the run continues in. */
async function bindSceneCharacters(sessionId: string, result: StoryboardRunResult): Promise<boolean> {
  const wantsAgent = result.agentCharacterMode === 'set' || result.agentCharacterMode === 'unset'
  const wantsUser =
    result.userCharacterMode === 'set' || result.userCharacterMode === 'unset' || Boolean(result.playerSheetId)
  if (!wantsAgent && !wantsUser) return false
  const store = useSessions.getState()
  const prev = store.list.find((s) => s.id === sessionId)?.scene ?? { almanacId: '', where: '', characters: [] }
  const scene = {
    ...prev,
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
  return engine('sessions.setScene', { id: sessionId, scene })
    .then(() => {
      store.refresh()
      return true
    })
    .catch((err: unknown) => {
      failed('Could not bind session characters')(err)
      return false
    })
}

/** Continues the chat the output node pointed at: the run's own session, this chat, or a fresh one. */
function intoChat(result: StoryboardRunResult, opts: StoryboardRouteOpts): void {
  const conv = opts.conv ?? focusedConversation()
  if (!conv) return
  const store = useSessions.getState()
  const boardSessionId = result.sessionId?.trim() || null
  // The run carries the chat it was launched from, so only an explicit "continue" may reuse it.
  const startFresh =
    result.newSession !== undefined
      ? result.newSession || (!conv.sessionId && !boardSessionId)
      : opts.launchMode === 'new_chat' || (!boardSessionId && !conv.sessionId)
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
  const agentPrompt = agentPromptOf(result, !startFresh)
  const firstMessage = result.openingMessage?.trim() ?? ''

  void (async () => {
    const sessionId = await store.ensureSession(nextConv)
    const rebound = await bindSceneCharacters(sessionId, result)
    await applyAgentPrompt(sessionId, result, agentPrompt, rebound)
    if (result.atmosphere) {
      await applyChatAtmosphere(sessionId, result.atmosphere).catch(failed('Could not apply chat atmosphere'))
    }
    if (sendMode === 'open_only' || !firstMessage) return
    if (sendMode === 'draft') {
      queueComposer(nextConv.key, firstMessage, true)
      return
    }
    await store.send({ ...nextConv, sessionId }, firstMessage)
  })().catch(failed('Could not continue chat from storyboard'))
}

function intoChatView(mode: 'default' | 'tabletop' | 'cinema'): HandoffRoute {
  return (result, opts) => {
    setChatViewMode(mode)
    intoChat(result, opts)
  }
}

const ROUTES = new Map<StoryboardHandoffTarget, HandoffRoute>([
  ['current', (result, opts) => (opts.here ? opts.here(result) : intoChat(result, opts))],
  ['chat_default', intoChatView('default')],
  ['chat_tabletop', intoChatView('tabletop')],
  ['chat_cinema', intoChatView('cinema')],
  [
    'play_view',
    (result, opts) => {
      const fallbackWorld = opts.fallbackWorld ?? ''
      const worldId = result.targetWorldId || fallbackWorld
      usePlayHandoff.getState().request({
        worldId,
        keepSave: Boolean(fallbackWorld) && worldId === fallbackWorld && result.playHandoffMode !== 'new_adventure',
        mode: result.playHandoffMode,
        playerSheetId: result.playerSheetId,
        placeKey: result.targetPlaceKey,
        atmosphere: result.atmosphere,
        openingPrompt: result.handoffSendMode === 'open_only' ? undefined : result.directive,
        chronicle: result.includeChronicle ? result.chronicle : undefined
      })
      useApp.getState().setView('play')
    }
  ]
])

/** Sends a finished run where its output node said to go, for any screen that showed it. */
export function routeStoryboardResult(result: StoryboardRunResult, opts: StoryboardRouteOpts = {}): void {
  ROUTES.get(result.targetView ?? 'current')?.(result, opts)
}
