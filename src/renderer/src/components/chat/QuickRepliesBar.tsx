import { useEffect, useRef, useState } from 'react'
import { CornerDownLeft, Pencil, RefreshCw, Sparkles, X } from 'lucide-react'
import { Button, openMenu } from '../ui'
import { useApp } from '../../store/app'
import { useSessions } from '../../store/sessions'
import type { Conversation } from '../../lib/conversation'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { queueComposer } from '../../lib/composer'

export function QuickRepliesBar({ conv, running }: { conv: Conversation; running: boolean }) {
  const enabled = useApp((s) => s.settings?.quickReplies ?? false)
  const sessionId = conv.sessionId
  const lastMsg = useSessions((s) => {
    if (!sessionId) return null
    const list = s.messages[sessionId]
    return list?.length ? list[list.length - 1] : null
  })
  const lastAssistantId = lastMsg?.role === 'assistant' && lastMsg.status === 'complete' ? lastMsg.id : null
  const [state, setState] = useState<{ sessionId: string; messageId: string; replies: string[]; loading: boolean; dismissed: boolean } | null>(null)
  const seqRef = useRef(0)

  const request = (sid: string, mid: string) => {
    const seq = ++seqRef.current
    setState({ sessionId: sid, messageId: mid, replies: [], loading: true, dismissed: false })
    void engine('sessions.quickReplies', { id: sid })
      .then((res) => {
        if (seqRef.current !== seq) return
        setState({ sessionId: sid, messageId: res.messageId || mid, replies: res.replies, loading: false, dismissed: false })
      })
      .catch((err) => {
        if (seqRef.current !== seq) return
        setState(null)
        noteFailure('chat', 'Could not generate quick replies')(err)
      })
  }

  useEffect(() => {
    if (!enabled || running || !sessionId || !lastAssistantId) {
      if (running || !enabled || !sessionId) setState(null)
      return
    }
    if (state?.sessionId === sessionId && state?.messageId === lastAssistantId) return
    request(sessionId, lastAssistantId)
  }, [enabled, running, sessionId, lastAssistantId])

  if (!enabled || running || !sessionId || !lastAssistantId) return null
  if (!state || state.sessionId !== sessionId || state.messageId !== lastAssistantId || state.dismissed) return null
  if (!state.loading && state.replies.length === 0) return null

  const send = (text: string) => {
    setState(null)
    void useSessions
      .getState()
      .send(conv, text)
      .catch(failed('Could not send'))
  }

  const dismiss = () => setState((prev) => (prev ? { ...prev, dismissed: true } : null))

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 px-3 py-1.5"
      onContextMenu={(e) => {
        e.preventDefault()
        openMenu(e, 'Quick replies', [
          { label: 'Regenerate replies', icon: <RefreshCw />, onSelect: () => request(sessionId, lastAssistantId) },
          { label: 'Dismiss', icon: <X />, onSelect: dismiss }
        ])
      }}
    >
      {state.loading ? (
        <span className="inline-flex items-center gap-1.5 font-label text-[10.5px] caps-14 text-faint">
          <Sparkles className="h-3 w-3 animate-pulse text-accent" />
          Suggesting replies…
        </span>
      ) : (
        <>
          {state.replies.map((reply, i) => (
            <Button
              key={i}
              size="sm"
              variant="secondary"
              icon={<CornerDownLeft />}
              onClick={() => send(reply)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                openMenu(e, 'Quick reply', [
                  { label: 'Send now', icon: <CornerDownLeft />, onSelect: () => send(reply) },
                  { label: 'Put in message box', icon: <Pencil />, onSelect: () => queueComposer(conv.key, reply, true) },
                  { label: 'Regenerate replies', icon: <RefreshCw />, onSelect: () => request(sessionId, lastAssistantId) },
                  { label: 'Dismiss', icon: <X />, onSelect: dismiss }
                ])
              }}
              className="normal-case tracking-normal"
            >
              {reply}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            icon={<X />}
            onClick={dismiss}
            title="Dismiss quick replies"
            aria-label="Dismiss quick replies"
          />
        </>
      )}
    </div>
  )
}
