import { MessageSquare } from 'lucide-react'
import { useAgents } from '../../store/agents'
import { useSessions } from '../../store/sessions'
import { AgentAvatar } from '../agents/look'

const STILL = {}

/** A chat at a glance: the agent it is with. */
export function SessionPicture({ sessionId, size = 44 }: { sessionId: string | null; size?: number }) {
  const agentId = useSessions((s) => s.list.find((x) => x.id === sessionId)?.agentId)
  const agent = useAgents((s) => s.list.find((a) => a.id === agentId))
  return (
    <span className="flex h-full w-full items-center justify-center bg-accent/[0.06] text-accent">
      {agent ? <AgentAvatar agent={agent} size={size} pose={STILL} showCharacterOverlay={false} /> : <MessageSquare className="h-5 w-5" />}
    </span>
  )
}
