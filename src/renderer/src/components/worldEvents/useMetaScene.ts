import { useEffect } from 'react'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { isLogicBoard } from '@shared/game/storyboards'
import type { ChatMessage } from '@shared/types'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useSessions } from '../../store/sessions'
import { toast } from '../../store/toasts'
import { usePlayMode } from '../play/state/playModeStore'

const EMPTY_MESSAGES: ChatMessage[] = []

/**
 * Open (or create and open) the meta-narrative scene for a world event strictly inside Play View
 * (`MetaNarrativeView` via `playModeStore`), never switching out to the Chat tab.
 *
 * If the event has no meta-narrative participants/premise and its outcomes are Logic Boards
 * (e.g. a map weather/tile mutation or mechanics event), it resolves headlessly without
 * opening `MetaNarrativeView`.
 */
export async function openMetaScene(worldId: string | null, eventId: string): Promise<string> {
  const ev = await engine('worldEvents.get', { id: eventId, worldId: worldId ?? undefined }).catch(() => null)
  if (ev && ev.participants.length === 0 && !ev.premise.trim() && ev.outcomes.length > 0) {
    const targetWorld = worldId ?? ev.worldId
    let allBoardsAreLogic = true
    let hasAnyLogicBoard = false
    for (const o of ev.outcomes) {
      if (o.graph && o.graph.nodes.length > 0) {
        if (isLogicBoard(o.graph) || isTypedLogicGraph(o.graph)) hasAnyLogicBoard = true
        else allBoardsAreLogic = false
      }
      if (o.storyboardId) {
        const linked =
          (await engine('storyboards.get', { world: targetWorld, id: o.storyboardId }).catch(() => null)) ??
          (await engine('storyboards.get', { world: '', id: o.storyboardId }).catch(() => null))
        if (linked && (isLogicBoard(linked) || isTypedLogicGraph(linked))) hasAnyLogicBoard = true
        else if (linked) allBoardsAreLogic = false
      }
    }
    if (hasAnyLogicBoard && allBoardsAreLogic) {
      const resolved = await engine('worldEvents.resolve', { id: ev.id, worldId: targetWorld })
      toast.success(ev.title, resolved.resolution?.outcomeLabel ?? 'Event executed')
      return ''
    }
  }

  const existing = useSessions.getState().list.find((x) => x.scene?.mode === 'meta' && x.scene.eventId === eventId)
  if (existing) {
    await useSessions.getState().load(existing.id)
    usePlayMode.getState().enterMeta(eventId, existing.id)
    return existing.id
  }
  const meta = await engine('sessions.startMetaScene', { worldId: worldId ?? '', eventId })
  await useSessions.getState().refresh([meta.id])
  await useSessions.getState().load(meta.id)
  usePlayMode.getState().enterMeta(eventId, meta.id)
  return meta.id
}

export function useMetaScene(worldId: string | null, eventId: string, sessionId?: string | null) {
  const session = useSessions((s) =>
    sessionId
      ? (s.list.find((x) => x.id === sessionId) ?? null)
      : (s.list.find((x) => x.scene?.mode === 'meta' && x.scene.eventId === eventId) ?? null)
  )
  const id = session?.id ?? null
  const messages = useSessions((s) => (id ? (s.messages[id] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES))
  const running = useSessions((s) => (id ? Boolean(s.running[id]) : false))

  useEffect(() => {
    if (id) void useSessions.getState().load(id).catch(failed('Could not load the scene'))
  }, [id])

  const send = (text: string) => {
    if (id) void engine('sessions.send', { id, text }).catch(failed('Could not send to the scene'))
  }

  const begin = async (agentId: string, text: string) => {
    if (id) {
      await engine('sessions.send', { id, text })
      return
    }
    const meta = await engine('sessions.startMetaScene', { worldId: worldId ?? '', eventId, agentId })
    await useSessions.getState().refresh([meta.id])
    await useSessions.getState().load(meta.id)
    await engine('sessions.send', { id: meta.id, text })
  }

  const stop = () => {
    if (id) void engine('sessions.abort', { id }).catch(failed('Could not stop the scene'))
  }

  return { session, messages, running, send, begin, stop }
}
