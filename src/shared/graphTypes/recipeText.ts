/**
 * Purely syntactic, domain-agnostic text-parsing primitives shared by recipe DSLs
 * (`.storyrecipe`, `.logicrecipe`, etc.).
 *
 * Knows ONLY about lines, `# comments`, `key=value` tokens, quoted strings,
 * scalar encoding, and simple layered graph auto-layout. Zero domain imports.
 */

export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const BARE_IDENT = /^[A-Za-z0-9_.:/#@,-]+$/

/** Strips an optional outer Markdown fenced code block (` ```...``` `) with accurate 0-based `lineOffset`. */
export function unwrapCodeFence(raw: string): { text: string; lineOffset: number } {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  let start = 0
  while (start < lines.length && !lines[start].trim()) start++
  let end = lines.length - 1
  while (end >= start && !lines[end].trim()) end--
  if (start < end && /^```/.test(lines[start].trim()) && /^```$/.test(lines[end].trim())) {
    return { text: lines.slice(start + 1, end).join('\n'), lineOffset: start + 1 }
  }
  return { text: lines.join('\n'), lineOffset: 0 }
}

/** Strips `# ...` comments outside double- or single-quoted strings. */
export function stripComment(line: string): string {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quote) {
      if (ch === '\\' && i + 1 < line.length) {
        i++
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '#') {
      return line.slice(0, i)
    }
  }
  return line
}

function unescapeChar(next: string): string {
  if (next === 'n') return '\n'
  if (next === 'r') return '\r'
  if (next === 't') return '\t'
  return next
}

/**
 * Splits a line fragment into whitespace-separated tokens, respecting double and
 * single quotes and backslash escapes (`\"`, `\\`, `\n`, `\t`). Preserves quotes
 * inside `key="value"` by stripping the quote delimiters around the value segment.
 * Stops at an unquoted `#` comment.
 */
export function tokenizeArgs(src: string): string[] {
  const tokens: string[] = []
  let i = 0
  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++
    if (i >= src.length || src[i] === '#') break
    let tok = ''
    let quote: '"' | "'" | null = null
    let sawQuote = false
    while (i < src.length) {
      const ch = src[i]
      if (quote) {
        if (ch === '\\' && i + 1 < src.length) {
          tok += unescapeChar(src[i + 1])
          i += 2
          continue
        }
        if (ch === quote) {
          quote = null
          i++
          continue
        }
        tok += ch
        i++
      } else {
        if (ch === '"' || ch === "'") {
          quote = ch
          sawQuote = true
          i++
          continue
        }
        if (/\s/.test(ch)) break
        if (ch === '#' && tok === '') break
        tok += ch
        i++
      }
    }
    if (tok || sawQuote) tokens.push(tok)
  }
  return tokens
}

/**
 * Splits a single token into `[key, rawValue]` on the first `=`.
 * Returns `null` if the token has no `=`, has an empty key, or uses a forbidden key.
 */
export function splitKeyValue(token: string): { key: string; value: string; forbidden?: boolean } | null {
  const eq = token.indexOf('=')
  if (eq <= 0) return null
  const key = token.slice(0, eq).trim()
  if (!key) return null
  if (FORBIDDEN_KEYS.has(key)) return { key, value: '', forbidden: true }
  return { key, value: token.slice(eq + 1) }
}

/** Unquotes a raw string value from a `key = "value"` meta line (if wrapped in matching quotes). */
export function unquoteMetaValue(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length >= 2) {
    const first = trimmed[0]
    const last = trimmed[trimmed.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      let out = ''
      for (let i = 1; i < trimmed.length - 1; i++) {
        if (trimmed[i] === '\\' && i + 1 < trimmed.length - 1) {
          out += unescapeChar(trimmed[i + 1])
          i++
        } else {
          out += trimmed[i]
        }
      }
      return out
    }
  }
  return trimmed
}

/** Parses a scalar string into boolean, finite number, JSON array/object, or string. */
export function parseScalar(raw: string): unknown {
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (raw === 'null') return null
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)) {
    const n = Number(raw)
    if (Number.isFinite(n)) return n
  }
  if ((raw.startsWith('[') && raw.endsWith(']')) || (raw.startsWith('{') && raw.endsWith('}'))) {
    try {
      return sanitizeJsonValue(JSON.parse(raw))
    } catch {
      return raw
    }
  }
  return raw
}

/** Recursively strips forbidden prototype-pollution keys from parsed JSON values. */
export function sanitizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeJsonValue)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue
      out[k] = sanitizeJsonValue(v)
    }
    return out
  }
  return value
}

/** Always wraps a string in double quotes with standard backslash escapes. */
export function quoteString(s: string): string {
  return `"${s
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')}"`
}

/** Quotes a string only when it is empty or contains whitespace/special characters. */
export function quoteIfNeeded(s: string): string {
  if (!s) return '""'
  if (BARE_IDENT.test(s) && !s.includes(' ')) return s
  return quoteString(s)
}

/** Formats an arbitrary scalar/array/object into a lossless recipe token value. */
export function formatScalar(value: unknown): string | null {
  if (value === undefined) return null
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return Number.isFinite(value) ? String(Number(value.toFixed(4))) : null
  if (typeof value === 'string') return quoteIfNeeded(value)
  if (Array.isArray(value) || typeof value === 'object') {
    return quoteString(JSON.stringify(value))
  }
  return quoteIfNeeded(String(value))
}

export interface LayoutNode {
  id: string
  x: number
  y: number
  explicitPos?: boolean
}

export interface LayoutEdge {
  from: string
  to: string
}

export interface AutoLayoutOptions {
  startX?: number
  startY?: number
  colGap?: number
  rowGap?: number
}

/**
 * Deterministic left-to-right topological layout for recipe nodes that omitted `at=x,y`.
 * Preserves any node with `explicitPos === true`.
 */
export function autoLayoutLayered(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  opts?: AutoLayoutOptions
): void {
  if (nodes.length === 0) return
  const startX = opts?.startX ?? 80
  const startY = opts?.startY ?? 140
  const colGap = opts?.colGap ?? 320
  const rowGap = opts?.rowGap ?? 180

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const outgoing = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const inDegree = new Map<string, number>(nodes.map((n) => [n.id, 0]))

  for (const e of edges) {
    if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue
    outgoing.get(e.from)!.push(e.to)
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1)
  }

  const col = new Map<string, number>()
  const queue: string[] = []
  for (const n of nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) {
      col.set(n.id, 0)
      queue.push(n.id)
    }
  }
  if (queue.length === 0) {
    col.set(nodes[0].id, 0)
    queue.push(nodes[0].id)
  }

  let cursor = 0
  while (cursor < queue.length) {
    const id = queue[cursor++]
    const c = col.get(id) ?? 0
    for (const next of outgoing.get(id) ?? []) {
      const prev = col.get(next)
      if (prev === undefined || c + 1 > prev) {
        // Guard against cycles pushing columns indefinitely
        if (c + 1 < nodes.length) {
          col.set(next, c + 1)
          queue.push(next)
        }
      }
    }
  }

  // Assign any disconnected/cyclic leftovers to column 0
  for (const n of nodes) {
    if (!col.has(n.id)) col.set(n.id, 0)
  }

  const columns = new Map<number, LayoutNode[]>()
  for (const n of nodes) {
    const c = col.get(n.id) ?? 0
    let list = columns.get(c)
    if (!list) {
      list = []
      columns.set(c, list)
    }
    list.push(n)
  }

  for (const [c, list] of columns.entries()) {
    const totalHeight = (list.length - 1) * rowGap
    const y0 = Math.round(startY - totalHeight / 2)
    list.forEach((n, idx) => {
      if (n.explicitPos) return
      n.x = startX + c * colGap
      n.y = Math.max(40, y0 + idx * rowGap)
    })
  }
}
