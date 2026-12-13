import { sessionPlayerSheet, type AgentProfile } from '@shared/types'
import { useFocusedConversation } from '../../lib/conversation'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { useSessions } from '../../store/sessions'
import { useWorldPlayer } from '../play/useWorldPlayer'

export function useUserPlayer(): string | null {
  return (
    useLive(
      () => engine('user.get').then((u) => u.playerSheet ?? null),
      'user.changed',
      []
    ) ?? null
  )
}

export function useChatPlayer(agent: AgentProfile | null, worldId?: string | null): string | null {
  const focusedSessionId = useFocusedConversation()?.sessionId ?? null
  const userPlayer = useUserPlayer()
  // The open chat's own scene carries any per-chat user character override (Launch Chat set/unset).
  const focusedScene = useSessions((s) => {
    if (!focusedSessionId) return null
    return s.list.find((x) => x.id === focusedSessionId)?.scene ?? null
  })
  const sessionWorldId = useSessions((s) => {
    if (!agent) return null
    const matched = s.list
      .filter((x) => x.agentId === agent.id && x.scene?.worldId)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0]
    return matched?.scene?.worldId ?? null
  })
  const worldPlayer = useWorldPlayer(worldId !== undefined ? worldId : (focusedScene?.worldId ?? sessionWorldId))
  return sessionPlayerSheet(agent, focusedScene, worldPlayer, userPlayer)
}
