import type { ChatMessage, ChatPart, ToolPart } from '@shared/types'

export function appendText(parts: ChatPart[], type: 'text' | 'thought', text: string): ChatPart[] {
  const last = parts[parts.length - 1]
  if (last && last.type === type) return [...parts.slice(0, -1), { type, text: last.text + text }]
  return [...parts, { type, text }]
}

export function upsertPart(parts: ChatPart[], part: ToolPart): ChatPart[] {
  const index = parts.findIndex((p) => p.type === 'tool' && p.id === part.id)
  if (index === -1) return [...parts, part]
  return parts.map((p, i) => (i === index ? part : p))
}

export function pendingFrom(sessionId: string, messages: ChatMessage[], current: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {}
  for (const [id, sid] of Object.entries(current)) if (sid !== sessionId) next[id] = sid
  for (const m of messages) {
    for (const p of m.parts) if (p.type === 'tool' && p.ui?.status === 'pending') next[p.ui.id] = sessionId
  }
  return next
}

/**
 * Tracks per-session monotonic revisions and newly-created IDs so stale `sessions.open`
 * snapshots never overwrite newer live turns, deltas, or tool parts, and transient
 * `sessions.changed` broadcasts never kick a user out of a freshly created chat.
 */
export function createSessionGuard() {
  const revs = new Map<string, number>()
  const newlyCreated = new Set<string>()
  const fresh = new Set<string>()

  const bump = (id: string): number => {
    const next = (revs.get(id) ?? 0) + 1
    revs.set(id, next)
    return next
  }

  return {
    bump,
    beginLoad(id: string, force = false): number | null {
      if (!force && fresh.delete(id)) return null
      return force ? bump(id) : (revs.get(id) ?? 0)
    },
    isCurrent(id: string, reqRev: number): boolean {
      return (revs.get(id) ?? 0) === reqRev
    },
    markCreated(id: string, skipInitialLoad = false): void {
      newlyCreated.add(id)
      if (skipInitialLoad) fresh.add(id)
      bump(id)
    },
    ackList(ids: Iterable<string>): void {
      for (const id of ids) newlyCreated.delete(id)
    },
    isNewlyCreated(id: string | null): boolean {
      return Boolean(id && newlyCreated.has(id))
    },
    clear(id: string): void {
      newlyCreated.delete(id)
      fresh.delete(id)
      revs.delete(id)
    }
  }
}
