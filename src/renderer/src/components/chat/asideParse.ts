export interface TextSegment {
  kind: 'text' | 'aside'
  text: string
}

const ASIDE_OPEN = /^<aside\b[^>]*>/i
const ASIDE_CLOSE = /^<\/aside\s*>/i

/**
 * Splits prose into plain markdown segments and `<aside>...</aside>` callout segments,
 * ignoring `<aside>` tags inside fenced code blocks (```) or inline code spans (`...`).
 * Handles unclosed streaming `<aside>...` gracefully so raw tags never flash mid-stream.
 */
export function splitAsideSegments(input: string): TextSegment[] {
  if (!/<aside\b/i.test(input)) return [{ kind: 'text', text: input }]

  const segments: TextSegment[] = []
  let i = 0
  let buf = ''
  let mode: 'text' | 'aside' = 'text'
  let inFence = false
  let inInlineCode = false

  const flush = () => {
    const value = mode === 'aside' ? buf.trim() : buf
    if (value) segments.push({ kind: mode, text: value })
    buf = ''
  }

  while (i < input.length) {
    // Track fenced code blocks (``` at start of line)
    if (!inInlineCode && (i === 0 || input[i - 1] === '\n') && input.startsWith('```', i)) {
      inFence = !inFence
      buf += '```'
      i += 3
      continue
    }

    // Track inline code spans (`) outside fences
    if (!inFence && input[i] === '`') {
      inInlineCode = !inInlineCode
      buf += '`'
      i += 1
      continue
    }

    if (!inFence && !inInlineCode && input[i] === '<') {
      if (mode === 'text') {
        const openMatch = ASIDE_OPEN.exec(input.slice(i))
        if (openMatch) {
          flush()
          mode = 'aside'
          i += openMatch[0].length
          continue
        }
      } else {
        const closeMatch = ASIDE_CLOSE.exec(input.slice(i))
        if (closeMatch) {
          flush()
          mode = 'text'
          i += closeMatch[0].length
          continue
        }
      }
    }

    buf += input[i]
    i += 1
  }

  flush()
  return segments.length ? segments : [{ kind: 'text', text: input }]
}
