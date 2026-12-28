import { useEffect } from 'react'
import { engine } from '../../lib/ipc'
import { allowedRequest } from '../../lib/transport'
import { noteFailure } from '../../store/problems'
import { useSessions } from '../../store/sessions'

/** Tells the engine once the user has something in the message box, so a chat the model must read again is read while they write. */
export function useStartedWriting(sessionId: string | null, text: string): void {
  const writing = text.trim() !== ''
  const replying = useSessions((s) => Object.values(s.running).some(Boolean))
  useEffect(() => {
    if (!sessionId || !writing || replying || !allowedRequest('engine', 'sessions.startedWriting')) return
    engine('sessions.startedWriting', { id: sessionId }).catch(noteFailure('chat', 'Could not get the chat ready for your message'))
  }, [sessionId, writing, replying])
}
