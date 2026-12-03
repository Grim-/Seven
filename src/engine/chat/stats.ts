import type { ContextUsage, TurnStats } from '@shared/types'
import type { ApiChat } from '../model/apiChat'

export class TurnMeter {
  private start = Date.now()
  private inputBefore: number
  private outputBefore: number
  private firstAt: number | null = null
  private firstIndex = 0

  private span: { kind: string; at: number; input: number; output: number } | null = null
  private totals = { evalMs: 0, evalTokens: 0, genMs: 0, genTokens: 0, toolMs: 0, waitMs: 0 }

  constructor(private chat: ApiChat) {
    this.inputBefore = chat.usage.input
    this.outputBefore = chat.usage.output
  }

  private close(now: number): void {
    const s = this.span
    if (!s) return
    const meter = this.chat.usage
    const ms = now - s.at
    if (s.kind === 'reading') {
      this.totals.evalMs += ms
      this.totals.evalTokens += meter.input - s.input
    } else if (s.kind === 'thinking' || s.kind === 'writing' || s.kind === 'calling') {
      this.totals.genMs += ms
      this.totals.genTokens += meter.output - s.output
    } else if (s.kind === 'tool') this.totals.toolMs += ms
    else if (s.kind === 'waiting') this.totals.waitMs += ms
    this.span = null
  }

  phase(kind: string): void {
    const now = Date.now()
    this.close(now)
    const meter = this.chat.usage
    this.span = { kind, at: now, input: meter.input, output: meter.output }
  }

  mark(): void {
    if (this.firstAt !== null) return
    this.firstAt = Date.now()
    this.firstIndex = this.chat.used
  }

  finish(): TurnStats {
    const chat = this.chat
    const end = Date.now()
    this.close(end)
    const t = this.totals
    const m = chat.turnMetrics
    const inputTokens = chat.usage.input - this.inputBefore
    const outputTokens = chat.usage.output - this.outputBefore
    const promptTokens = m.firstPrompt || m.totalPrompt || (this.firstAt !== null ? this.firstIndex : chat.used)
    const reusedTokens = m.exact ? m.firstCached : 0
    const evaluatedTokens = m.exact ? m.firstEvaluated : promptTokens
    const evalTokens = m.exact ? m.totalEvaluated : t.evalTokens || evaluatedTokens
    const evalMs = m.promptMs > 0 ? Math.round(m.promptMs) : t.evalMs
    const genTokens = m.predictedTokens > 0 ? m.predictedTokens : t.genTokens || outputTokens
    const genPureMs = m.predictedMs > 0 ? Math.round(m.predictedMs) : t.genMs
    const genMs = this.firstAt !== null ? end - this.firstAt : genPureMs
    const tps =
      genPureMs > 200 && genTokens > 0
        ? Math.round((genTokens / (genPureMs / 1000)) * 10) / 10
        : genMs > 0 && outputTokens > 0
          ? Math.round((outputTokens / (genMs / 1000)) * 10) / 10
          : null
    const pps = evalMs > 50 && evalTokens > 0 ? Math.round((evalTokens / (evalMs / 1000)) * 10) / 10 : null
    return {
      promptTokens,
      reusedTokens,
      evaluatedTokens,
      cacheExact: m.exact,
      ttftMs: this.firstAt !== null ? this.firstAt - this.start : null,
      inputTokens,
      outputTokens,
      genMs,
      tokensPerSecond: tps,
      contextUsed: chat.used,
      contextSize: chat.contextSize,
      evalTokens,
      evalMs,
      genTokens,
      genPureMs,
      toolMs: t.toolMs,
      waitMs: t.waitMs,
      promptPerSecond: pps
    }
  }
}

export function usageOf(total: number, fixed: number, before: number, size: number, live = false): ContextUsage {
  const safeTotal = Math.max(0, total)
  const safeFixed = Math.min(safeTotal, Math.max(0, fixed))
  const safeHistory = Math.min(Math.max(0, safeTotal - safeFixed), Math.max(0, before - safeFixed))
  const safeTurn = Math.max(0, safeTotal - safeFixed - safeHistory)
  return {
    used: safeTotal,
    size,
    fixed: safeFixed,
    history: safeHistory,
    turn: safeTurn,
    live,
    at: Date.now()
  }
}
