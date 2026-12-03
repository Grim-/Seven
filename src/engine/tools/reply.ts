import { toId } from '@shared/ids'
import { t } from '@shared/lang'
import type { ViewRef } from '@shared/types'
import { ToolBlocked, ToolError, type ToolOutput } from './types'

const MAX_CLOSEST = 4
const MAX_VALID = 20

export interface ToolFailSpec {
  error: string
  closest?: readonly string[]
  valid?: readonly string[]
  onNull?: string
  fix: string
}

export interface ToolEmptySpec {
  empty: string
  nearest?: readonly string[]
  fix: string
}

export interface ToolOkSpec {
  ok: string
  body?: string
  note?: string
  view?: ViewRef
  images?: string[]
}

function capList(items: readonly string[], max: number): string {
  const unique = [...new Set(items.filter(Boolean))]
  if (unique.length <= max) return unique.join(', ')
  return `${unique.slice(0, max).join(', ')}, ${t('tool.grammar.more', { count: unique.length - max })}`
}

export function formatFail(spec: ToolFailSpec): string {
  const lines = [t('tool.grammar.error', { value: spec.error })]
  if (spec.closest?.length) lines.push(t('tool.grammar.closest', { value: capList(spec.closest, MAX_CLOSEST) }))
  if (spec.valid?.length) lines.push(t('tool.grammar.valid', { value: capList(spec.valid, MAX_VALID) }))
  if (spec.onNull) lines.push(t('tool.grammar.default', { value: spec.onNull }))
  lines.push(t('tool.grammar.fix', { value: spec.fix }))
  return lines.join('\n')
}

export function toolFail(spec: ToolFailSpec): ToolError {
  return new ToolError(formatFail(spec))
}

export function formatBlock(reason: string, fix: string): string {
  return [t('tool.grammar.blocked', { value: reason }), t('tool.grammar.fix', { value: fix })].join('\n')
}

export function toolBlock(reason: string, fix: string, logReason: string): ToolBlocked {
  return new ToolBlocked(formatBlock(reason, fix), logReason)
}

export function toolEmpty(spec: ToolEmptySpec): ToolOutput {
  const lines = [t('tool.grammar.empty', { value: spec.empty })]
  if (spec.nearest?.length) {
    lines.push(t('tool.grammar.nearest', { value: spec.nearest.map((l) => `  ${l}`).join('\n') }))
  }
  lines.push(t('tool.grammar.fix', { value: spec.fix }))
  return { text: lines.join('\n'), empty: true }
}

export function toolOk(spec: ToolOkSpec): ToolOutput {
  const parts = [t('tool.grammar.ok', { value: spec.ok })]
  if (spec.body) parts.push('', spec.body)
  if (spec.note) parts.push(t('tool.grammar.note', { value: spec.note }))
  return {
    text: parts.join('\n'),
    ...(spec.view ? { view: spec.view } : {}),
    ...(spec.images?.length ? { images: spec.images } : {})
  }
}

export function isGrammarReply(text: string): boolean {
  return /^(error|blocked|empty|ok):/i.test(text.trimStart())
}

function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, i) => i)
  let curr = new Array<number>(n + 1)
  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const swap = prev
    prev = curr
    curr = swap
  }
  return prev[n]
}

export function matchById<T>(query: string, items: readonly T[], keysOf: (item: T) => readonly string[]): T | undefined {
  const want = toId(query)
  if (!want) return undefined
  return items.find((item) => keysOf(item).some((k) => toId(k) === want))
}

export function closestIds(query: string, candidates: readonly string[], limit = MAX_CLOSEST): string[] {
  const want = toId(query)
  if (!want || !candidates.length) return []
  const tokens = want.split('_').filter(Boolean)
  const scored: { value: string; score: number }[] = []
  const seen = new Set<string>()
  for (const raw of candidates) {
    const id = toId(raw)
    if (!id || seen.has(id)) continue
    seen.add(id)
    let score = 0
    if (id === want) score = 100
    else if (id.startsWith(want) || want.startsWith(id)) score = 70
    else if (id.includes(want) || want.includes(id)) score = 50
    else {
      const candTokens = new Set(id.split('_').filter(Boolean))
      const overlap = tokens.filter((tok) => candTokens.has(tok)).length
      if (overlap > 0) score = 20 + overlap * 10
      else {
        const dist = editDistance(want, id)
        const maxLen = Math.max(want.length, id.length)
        if (dist <= Math.max(2, Math.floor(maxLen * 0.4))) score = Math.max(1, 30 - dist * 5)
      }
    }
    if (score > 0) scored.push({ value: raw, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.value.localeCompare(b.value))
    .slice(0, limit)
    .map((s) => s.value)
}
