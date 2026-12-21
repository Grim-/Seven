import { useMemo } from 'react'
import type { ChatMessage, SessionMeta } from '@shared/types'
import { useSessions } from '../../store/sessions'

/** Returns the ID of the latest assistant message in `sessionId` by scanning backwards (zero array allocation). */
export function useLastAssistantId(sessionId: string | null): string | null {
  return useSessions((s) => {
    if (!sessionId) return null
    const list = s.messages[sessionId]
    if (!list?.length) return null
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].role === 'assistant') return list[i].id
    }
    return null
  })
}

/** Returns the exact `ChatMessage` reference for `messageId` (only re-renders when that message changes). */
export function useMessageById(sessionId: string | null, messageId?: string): ChatMessage | null {
  return useSessions((s) => {
    if (!sessionId || !messageId) return null
    const list = s.messages[sessionId]
    if (!list?.length) return null
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].id === messageId) return list[i]
    }
    return null
  })
}

/** Returns the active `SessionScene` for `sessionId` (or null). */
export function useSessionScene(sessionId: string | null): SessionMeta['scene'] | null {
  return useSessions((s) => (sessionId ? (s.list.find((x) => x.id === sessionId)?.scene ?? null) : null))
}

/**
 * Counts how many times an identical tool call `(name, args)` occurred up to `partId` in its owning message.
 * Memoizes `argsKey` on `args` and only compares parts of the owning message when its parts reference changes.
 */
export function useToolRepeatCount(
  sessionId: string | null,
  partId: string | undefined,
  partName: string | undefined,
  args: Record<string, unknown> | undefined
): number {
  const argsKey = useMemo(() => (args ? JSON.stringify(args) : ''), [args])
  const ownerParts = useSessions((s) => {
    if (!partId || !sessionId) return null
    const list = s.messages[sessionId]
    if (!list?.length) return null
    for (let i = list.length - 1; i >= 0; i--) {
      const parts = list[i].parts
      for (let j = 0; j < parts.length; j++) {
        const p = parts[j]
        if (p.type === 'tool' && p.id === partId) return parts
      }
    }
    return null
  })

  return useMemo(() => {
    if (!ownerParts || !partId || !partName) return 0
    let count = 0
    for (const p of ownerParts) {
      if (p.type !== 'tool' || p.name !== partName) continue
      if (JSON.stringify(p.args) !== argsKey) continue
      count += 1
      if (p.id === partId) break
    }
    return count
  }, [ownerParts, partId, partName, argsKey])
}
