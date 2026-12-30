import { useEffect, useRef } from 'react'
import { MessageSquare } from 'lucide-react'
import { WindowProvider } from '../../../lib/window'
import { useScreenSlates } from '../../../store/screenSlates'
import { SessionPicture } from '../../chat/SessionPicture'
import { Thread } from '../../chat/Thread'
import { threadProps, useOpenChat } from '../../chat/useOpenChat'
import { registerSlateBody, type SlateBodyProps } from './registry'

function Chat({ slate }: SlateBodyProps) {
  const chat = useOpenChat()
  const conv = chat.conv
  const started = useRef(false)
  const wanted = typeof slate.body.sessionId === 'string' ? slate.body.sessionId : null

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (wanted && conv.sessionId !== wanted) conv.go(wanted)
  }, [conv, wanted])

  useEffect(() => {
    if (!started.current || conv.sessionId === wanted) return
    useScreenSlates.getState().place(slate.id, {
      body: { kind: 'chat', sessionId: conv.sessionId },
      title: chat.active?.title ?? `Chat with ${chat.agent?.name ?? 'Seven'}`
    })
  }, [conv.sessionId, wanted, slate.id, chat.active?.title, chat.agent?.name])

  return (
    <Thread
      look="slate"
      {...threadProps(chat, 'No model is loaded. Load one in Models, or give this agent a model, then start typing.')}
    />
  )
}

function ChatSlateBody({ slate }: SlateBodyProps) {
  return (
    <WindowProvider id={slate.id} app="chats">
      <Chat slate={slate} />
    </WindowProvider>
  )
}

function Picture({ slate }: SlateBodyProps) {
  return <SessionPicture sessionId={typeof slate.body.sessionId === 'string' ? slate.body.sessionId : null} size={32} />
}

registerSlateBody('chat', { tag: 'CHAT', icon: <MessageSquare />, Body: ChatSlateBody, Picture })
