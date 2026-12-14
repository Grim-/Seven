import type { StoryboardChatSettings, StoryboardHandoffTarget, StoryboardRunResult } from '@shared/game/storyboards'
import type { Backdrop, SessionMeta } from '@shared/types'
import { setChatViewMode } from '../../../lib/chatViewMode'
import { queueComposer } from '../../../lib/composer'
import { focusedConversation, type Conversation } from '../../../lib/conversation'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useApp } from '../../../store/app'
import { useBackdrops } from '../../../store/backdrops'
import { usePlayHandoff } from '../../../store/playHandoff'
import { useSessions } from '../../../store/sessions'
import { applyChatAtmosphere } from '../../backdrop/backdropActions'
import { applyChatPlaceStage } from '../../backdrop/ChatPlaceStage'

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
  const wantsAgent =
    result.agentCharacterMode === 'set' || result.agentCharacterMode === 'unset' || Boolean(result.agentSheetId)
  const wantsUser =
    result.userCharacterMode === 'set' || result.userCharacterMode === 'unset' || Boolean(result.playerSheetId)
  if (!wantsAgent && !wantsUser) return false
  const store = useSessions.getState()
  const prev = store.list.find((s) => s.id === sessionId)?.scene ?? { almanacId: '', where: '', characters: [] }
  const scene = {
    ...prev,
    ...(result.agentCharacterMode === 'unset'
      ? { agentSheetMode: 'unset' as const, agentSheet: null }
      : result.agentCharacterMode === 'set' || result.agentSheetId
        ? { agentSheetMode: 'set' as const, agentSheet: result.agentSheetId || null }
        : {}),
    ...(result.userCharacterMode === 'unset'
      ? { playerSheetMode: 'unset' as const, playerSheet: null }
      : result.userCharacterMode === 'set' || result.playerSheetId
        ? { playerSheetMode: 'set' as const, playerSheet: result.playerSheetId || null }
        : {})
  }
  return engine('sessions.setScene', { id: sessionId, scene })
    .then((updated) => {
      const current = useSessions.getState()
      current.setList(current.list.map((s) => (s.id === updated.id ? updated : s)))
      return true
    })
    .catch((err: unknown) => {
      failed('Could not bind session characters')(err)
      return false
    })
}

/** Applies per-chat settings configured on the Launch Chat node (thinking, style, tools, permissions, incognito, DM mode). */
async function applyChatSettings(sessionId: string, settings?: StoryboardChatSettings): Promise<boolean> {
  if (!settings) return false
  let latest: SessionMeta | null = null
  const apply = (p: Promise<SessionMeta>, label: string): Promise<SessionMeta | null> =>
    p.catch((err: unknown) => {
      failed(label)(err)
      return null
    })

  if (settings.thinking !== undefined) {
    latest = (await apply(engine('sessions.setThinking', { id: sessionId, thinking: settings.thinking }), 'Could not set chat thinking level')) ?? latest
  }
  if (settings.reasoningStyle !== undefined) {
    latest = (await apply(engine('sessions.setStyle', { id: sessionId, style: settings.reasoningStyle }), 'Could not set chat reasoning style')) ?? latest
  }
  if (settings.toolChoice !== undefined) {
    latest = (await apply(engine('sessions.setToolChoice', { id: sessionId, toolChoice: settings.toolChoice }), 'Could not set chat tool choice')) ?? latest
  }
  if (settings.permissionMode !== undefined) {
    latest = (await apply(engine('sessions.setMode', { id: sessionId, mode: settings.permissionMode }), 'Could not set chat permission mode')) ?? latest
  }
  if (settings.incognito !== undefined) {
    latest = (await apply(engine('sessions.setIncognito', { id: sessionId, incognito: settings.incognito }), 'Could not set chat incognito mode')) ?? latest
  }
  if (settings.dmMode !== undefined) {
    latest = (await apply(engine('sessions.setDmMode', { id: sessionId, on: settings.dmMode }), 'Could not set chat DM mode')) ?? latest
  }
  if (latest) {
    const meta = latest
    const current = useSessions.getState()
    current.setList(current.list.map((s) => (s.id === meta.id ? meta : s)))
  }
  return Boolean(latest)
}

/** Applies the Launch Chat node's background and/or ambience/atmosphere to the destination chat. */
async function applyChatBackdropAndAtmosphere(sessionId: string, result: StoryboardRunResult): Promise<void> {
  const mode = result.chatBackdropMode
  const atmo = result.atmosphere
  if (mode === 'clear') {
    const cleared = await engine('backdrop.set', { sessionId, scope: 'chat', backdrop: null })
    useBackdrops.getState().set(sessionId, cleared)
    if (atmo) await applyChatAtmosphere(sessionId, atmo)
    return
  }
  if (mode === 'set') {
    const base = result.chatBackdrop
    const colors = base?.colors ?? []
    const image = base?.image ?? null
    const slideshow = base?.slideshow ?? null
    const dim = base?.dim ?? (image || slideshow ? 0.4 : 0)
    const effects = atmo?.effects?.length ? atmo.effects : (base?.effects ?? [])
    const audio = atmo?.audio ?? base?.audio
    const camera = atmo?.camera ?? base?.camera
    const weather = atmo?.weather && atmo.weather !== 'clear' ? atmo.weather : (base?.weather ?? null)
    const moodPreset = atmo?.moodPreset && atmo.moodPreset !== 'none' ? atmo.moodPreset : (base?.moodPreset ?? null)
    const moodStrength = atmo?.moodStrength ?? base?.moodStrength
    const next: Backdrop | null =
      colors.length || image || slideshow || weather || moodPreset || effects.length || camera || audio
        ? {
            colors,
            image,
            slideshow,
            dim,
            ...(weather ? { weather } : {}),
            ...(moodPreset ? { moodPreset } : {}),
            ...(moodStrength !== undefined ? { moodStrength } : {}),
            ...(effects.length ? { effects } : {}),
            ...(camera ? { camera } : {}),
            ...(audio ? { audio } : {})
          }
        : null
    const updated = await engine('backdrop.set', { sessionId, scope: 'chat', backdrop: next })
    useBackdrops.getState().set(sessionId, updated)
    return
  }
  if (atmo) {
    await applyChatAtmosphere(sessionId, atmo)
  }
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
  const sendMode = result.handoffSendMode ?? 'send'
  const agentPrompt = agentPromptOf(result, !startFresh)
  const firstMessage = result.openingMessage?.trim() ?? ''

  void (async () => {
    const sessionId = startFresh
      ? await store.startNew(conv, result.agentId)
      : boardSessionId
        ? (() => {
            conv.go(boardSessionId)
            return boardSessionId
          })()
        : await store.ensureSession(conv)
    if (!sessionId) return
    const activeConv: Conversation = { ...conv, sessionId }
    const rebound = await bindSceneCharacters(sessionId, result)
    if (result.chatPlaceStageRef) {
      const currentScene = useSessions.getState().list.find((s) => s.id === sessionId)?.scene ?? null
      await applyChatPlaceStage({
        sessionId,
        scene: currentScene,
        nextPlaceRef: result.chatPlaceStageRef
      }).catch(failed('Could not apply chat Place Stage'))
    }
    const settingsChanged = await applyChatSettings(sessionId, result.chatSettings)
    await applyAgentPrompt(sessionId, result, agentPrompt, rebound || settingsChanged)
    await applyChatBackdropAndAtmosphere(sessionId, result).catch(failed('Could not apply chat background or ambience'))
    if (sendMode === 'open_only' || !firstMessage) return
    if (sendMode === 'draft') {
      queueComposer(activeConv.key, firstMessage, true)
      return
    }
    await store.send(activeConv, firstMessage)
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
