import type { GgufView } from '../view'

/** What a reasoning model's own chat template has to say about thinking. */
const MARKERS = [
  /<\/?think>/i,
  /<\/?thinking>/i,
  /<\|?(?:begin_of_thought|start_thinking|channel)\|?>/i,
  /reasoning_content/i,
  /enable_thinking/i,
  /thinking_budget/i,
  /add_thinking/i,
  /<\|?reasoning\|?>/i
]

function templateText(v: GgufView): string | null {
  const raw = v.tokenizer.chat_template
  if (typeof raw === 'string') return raw
  if (raw && typeof raw === 'object') {
    const parts = Object.values(raw as Record<string, unknown>).filter((x): x is string => typeof x === 'string')
    return parts.length ? parts.join('\n') : null
  }
  return null
}

/**
 * Whether this model reasons: its own chat template says so. `null` when the model carries no
 * template, since nothing in the file answers the question either way.
 */
export function resolveReasoning(v: GgufView): boolean | null {
  const template = templateText(v)
  if (!template) return null
  return MARKERS.some((m) => m.test(template))
}
