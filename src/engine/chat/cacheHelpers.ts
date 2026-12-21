import crypto from 'node:crypto'
import type { ChatHistoryItem, ModelItem } from './items'

/** Exact synthetic check-in tool schema shared identically by `warmCache()` and `generate()`. */
export const CHECK_IN_TOOL_SCHEMA = {
  description: 'Seven checks in every few turns.',
  params: { type: 'object', properties: {} } as const
} as const

/**
 * Single source of truth for whether the synthetic `CHECK_IN` tool is appended to the tool list.
 * Both `warmCache()` and `generate()` must call this so their Jinja tool headers match byte-for-byte.
 */
export function shouldAttachCheckIn(
  local: boolean,
  hasTools: boolean,
  remindEvery: number | undefined,
  defaultRemindEvery: number
): boolean {
  const every = remindEvery ?? defaultRemindEvery
  return local && hasTools && every > 0
}

/** Stable SHA-256 fingerprint for a frozen (model state + system prompt + tool definitions) foundation prefix. */
export function prefixCacheKey(stateKey: string, systemPrompt: string, toolSchemas: unknown): string {
  return crypto
    .createHash('sha256')
    .update(stateKey)
    .update('\u0000')
    .update(systemPrompt)
    .update('\u0000')
    .update(JSON.stringify(toolSchemas ?? null))
    .digest('hex')
    .slice(0, 24)
}

/**
 * Cleans up an aborted `ApiChat.prompt()` model turn:
 * - If the model was stopped before producing any visible text or completed tool calls,
 *   pops the dangling empty/thought-only model entry so the next turn never sends a broken turn sequence.
 * - Returns `true` if a dangling entry was removed.
 */
export function cleanupAbortedReply(items: ChatHistoryItem[], reply: ModelItem): boolean {
  const hasVisibleOutput = reply.response.some(
    (part) => (typeof part === 'string' && part.length > 0) || (typeof part !== 'string' && part.type === 'functionCall')
  )
  if (hasVisibleOutput) return false
  const idx = items.lastIndexOf(reply)
  if (idx >= 0) {
    items.splice(idx, 1)
    return true
  }
  return false
}

/**
 * Boot-scoped tracker for llama-server's in-RAM prompt cache (`--cache-ram`) and uncheckpointed aborts.
 * Prevents wasting a cold "RAM probe" turn after restarts or model reloads when llama-server's RAM
 * cache is known to be empty.
 */
export function createServerRamTracker() {
  let bootKey: string | null = null
  const seen = new Set<string>()
  const ramSkipped = new Set<string>()
  const ramMissed = new Set<string>()
  let abortedSlot: string | null = null

  const clearAll = (): void => {
    seen.clear()
    ramSkipped.clear()
    ramMissed.clear()
    abortedSlot = null
  }

  return {
    /** Resets RAM knowledge whenever the llama-server process / loaded model state changes. */
    syncBoot(nextBootKey: string | null): void {
      if (nextBootKey !== bootKey) {
        bootKey = nextBootKey
        clearAll()
      }
    },
    clearAll,
    markSeen(sessionId: string): void {
      seen.add(sessionId)
      if (abortedSlot === sessionId) abortedSlot = null
    },
    markAborted(sessionId: string): void {
      abortedSlot = sessionId
    },
    isAbortedSlot(sessionId: string): boolean {
      return abortedSlot === sessionId
    },
    /** True only if the current llama-server boot has actually processed or restored `sessionId` and hasn't evicted it. */
    shouldTryRam(sessionId: string, cacheRamMb: number): boolean {
      return cacheRamMb > 0 && seen.has(sessionId) && !ramMissed.has(sessionId)
    },
    noteRamSkipped(sessionId: string): void {
      ramSkipped.add(sessionId)
    },
    recordTurnReuse(sessionId: string, promptTokens: number, reusedTokens: number): void {
      if (!ramSkipped.delete(sessionId)) return
      if (promptTokens > 0 && reusedTokens < promptTokens / 2) ramMissed.add(sessionId)
      else ramMissed.delete(sessionId)
    },
    forget(sessionId: string): void {
      seen.delete(sessionId)
      ramSkipped.delete(sessionId)
      ramMissed.delete(sessionId)
      if (abortedSlot === sessionId) abortedSlot = null
    }
  }
}
