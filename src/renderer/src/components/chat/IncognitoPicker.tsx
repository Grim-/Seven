import { useState } from 'react'
import { EyeOff } from 'lucide-react'
import { useConversation } from '../../lib/conversation'
import { failed } from '../../lib/notify'
import { useAgents } from '../../store/agents'
import { useSessions } from '../../store/sessions'
import { Field, Toggle } from '../ui'

/**
 * Turns logging off for this one chat: nothing of it is written to disk and it leaves no trace in
 * the Timeline. The agent still has its mind, memory and tools — only the record of this chat goes.
 * An agent that is itself incognito has no switch to offer: all of its chats already are.
 */
export function IncognitoPicker({ labelled = false }: { labelled?: boolean }) {
  const { sessionId } = useConversation()
  const meta = useSessions((s) => s.list.find((x) => x.id === sessionId))
  const setIncognito = useSessions((s) => s.setIncognito)
  const agent = useAgents((s) => s.list.find((a) => a.id === meta?.agentId))
  const [busy, setBusy] = useState(false)
  if (!sessionId || !meta || agent?.incognito) return null

  const on = meta.incognito === true
  const toggle = (next: boolean) => {
    setBusy(true)
    setIncognito(sessionId, next)
      .catch(failed(next ? 'Could not make this chat incognito' : 'Could not start logging this chat'))
      .finally(() => setBusy(false))
  }

  const control = (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-[11.5px] text-dim">
        <EyeOff className="h-3.5 w-3.5" />
        {on ? 'Nothing from this chat is written down' : 'This chat is kept on disk'}
      </span>
      <Toggle checked={on} disabled={busy} onChange={toggle} />
    </div>
  )

  if (labelled) return <Field label="Incognito chat">{control}</Field>
  return control
}
