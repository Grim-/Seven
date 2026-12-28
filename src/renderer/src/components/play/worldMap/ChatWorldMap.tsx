import { useMemo } from 'react'
import { useAgentIdOf, useConversation } from '../../../lib/conversation'
import { useAgents } from '../../../store/agents'
import { useSessions } from '../../../store/sessions'
import { useChatPlayer } from '../../chat/useChatPlayer'
import { EmptyState } from '../../ui'
import { WorldMapScreen } from './WorldMapScreen'
import type { WorldMapSource } from './WorldMapSource'

/** The world a chat is set in, or null. */
export const sceneWorld = (sessionId: string | null): string | null =>
  (sessionId ? useSessions.getState().list.find((x) => x.id === sessionId)?.scene?.worldId : null) ?? null

/** The world map of the chat's world, for the chat's player, inside the chat's side tray. */
export function ChatWorldMap({ sessionId }: { sessionId: string | null }) {
  const world = useSessions((s) => (sessionId ? s.list.find((x) => x.id === sessionId)?.scene?.worldId : null) ?? null)
  const agentId = useAgentIdOf(useConversation())
  const agent = useAgents((s) => s.list.find((a) => a.id === agentId) ?? null)
  const player = useChatPlayer(agent, world)
  const source = useMemo((): WorldMapSource | null => (world && player ? { world, reader: player, save: null, me: null } : null), [world, player])
  if (!world) return <EmptyState title="No world">This chat isn't set in a world.</EmptyState>
  if (!source) return <EmptyState title="No one to read it">No one plays in this chat.</EmptyState>
  return (
    <div className="flex min-h-0 flex-1 flex-col p-2">
      <WorldMapScreen source={source} />
    </div>
  )
}
