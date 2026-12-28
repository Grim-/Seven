const SKIP_KEYS = new Set(['cover', 'side', 'tone', 'image', 'cg', 'key', 'where', 'board', 'id', 'type'])

function stringList(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((s) => s.trim())
}

/**
 * Extracts readable archived plain text from a retired chat element or presentation's stored payload.
 * Used as the default fallback when a retired entry does not supply a custom `extractText`.
 */
export function extractArchivedText(data: Record<string, unknown>): string {
  const parts: string[] = []
  const seen = new Set<string>()
  const push = (line: string) => {
    const clean = line.trim()
    if (!clean || seen.has(clean)) return
    seen.add(clean)
    parts.push(clean)
  }

  const headerBits = [
    typeof data.scene === 'string' ? data.scene.trim() : '',
    typeof data.title === 'string' ? data.title.trim() : ''
  ].filter(Boolean)
  if (headerBits.length) push(headerBits.join(' — '))

  const speaker = typeof data.speaker === 'string' ? data.speaker.trim() : ''
  const expression = typeof data.expression === 'string' ? data.expression.trim() : typeof data.mood === 'string' ? data.mood.trim() : ''
  const speakerPrefix = speaker ? (expression ? `${speaker} (${expression})` : speaker) : ''

  const lines = stringList(data.lines)
  if (lines.length) {
    if (speakerPrefix) push(`${speakerPrefix}:`)
    for (const l of lines) push(l)
  } else if (typeof data.text === 'string' && data.text.trim()) {
    push(speakerPrefix ? `${speakerPrefix}: ${data.text.trim()}` : data.text.trim())
  } else if (speakerPrefix) {
    push(speakerPrefix)
  }

  const replies = stringList(data.replies)
  if (replies.length) {
    for (const r of replies) push(`- ${r}`)
  }

  for (const [k, v] of Object.entries(data)) {
    if (SKIP_KEYS.has(k) || k === 'scene' || k === 'title' || k === 'speaker' || k === 'expression' || k === 'mood' || k === 'lines' || k === 'text' || k === 'replies') continue
    if (typeof v === 'string' && v.trim()) {
      push(v.trim())
    } else if (Array.isArray(v)) {
      const items = stringList(v)
      for (const item of items) push(`- ${item}`)
    }
  }

  if (parts.length) return parts.join('\n')

  const remaining = Object.fromEntries(Object.entries(data).filter(([k, v]) => !SKIP_KEYS.has(k) && v !== null && v !== undefined && v !== ''))
  return Object.keys(remaining).length ? JSON.stringify(remaining, null, 2) : ''
}
