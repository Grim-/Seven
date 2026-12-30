import type { MapGraph, MapGraphNode } from '../mapGraphs'
import { MAP_SIDE_MAX } from '../mapLayers/mapSide'
import {
  ADDED_INPUTS_KEY,
  EDITOR_KEY_PREFIX,
  EXPOSED_PORTS_KEY,
  NODE_SEED_KEY,
  inlineKey,
  modeKey,
  nodeInputs,
  rampKey,
  type GraphEdgeDoc
} from './graph'
import type { NodeLookup } from './placed'
import { cleanGraphProperties, PROPERTY_PARAM, type GraphProperty } from './properties'
import { formatTagList, parseTagList } from '../tags'

export interface MapRecipeMeta {
  id: string
  name: string
  category: string
  description: string
  tags: string[]
  order?: number
  width: number
  height: number
  seed: string
}

export interface ParsedMapRecipe {
  meta: MapRecipeMeta
  graph: MapGraph
  /** Optional sidecar or inline image declarations from `[assets]` (`alias -> filename | data:image/...`). */
  assets?: Record<string, string>
}

export interface RecipeParseIssue {
  line: number
  severity: 'error' | 'warning'
  message: string
  nodeId?: string
}

export interface RecipeParseResult {
  recipe: ParsedMapRecipe | null
  errors: RecipeParseIssue[]
  warnings: RecipeParseIssue[]
}

export interface FormatRecipeOptions {
  /** Include `at=x,y` node positions (false by default for compact agent-ready text). */
  includePositions?: boolean
  /** Optional metadata overrides (category, order, id). */
  meta?: Partial<MapRecipeMeta>
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const BARE_IDENT = /^[A-Za-z0-9_:/-]+$/

/** Unwraps a single outer Markdown fenced code block (` ```... ``` `) if present. */
function unwrapCodeFence(raw: string): { text: string; lineOffset: number } {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  let start = 0
  while (start < lines.length && !lines[start].trim()) start++
  let end = lines.length - 1
  while (end >= start && !lines[end].trim()) end--
  if (start <= end && /^```/.test(lines[start].trim()) && /^```\s*$/.test(lines[end].trim())) {
    return { text: lines.slice(start + 1, end).join('\n'), lineOffset: start + 1 }
  }
  return { text: raw.replace(/\r\n?/g, '\n'), lineOffset: 0 }
}

/** Strips a `# ...` comment outside of quoted strings. */
function stripComment(line: string): string {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quote) {
      if (ch === '\\') {
        i++
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '#') return line.slice(0, i)
  }
  return line
}

/** Counts unbalanced (), [], {} outside quotes so multi-line node declarations join cleanly. */
function bracketDepth(text: string): number {
  let depth = 0
  let quote: '"' | "'" | null = null
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') {
        i++
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') depth--
  }
  return depth
}

/** Recursive-descent parser for DSL values: strings, numbers, booleans, null, arrays, objects, bare identifiers. */
class ValueCursor {
  pos = 0
  constructor(readonly src: string) {}

  skipWs(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos])) this.pos++
  }

  peek(): string {
    this.skipWs()
    return this.src[this.pos] ?? ''
  }

  readString(quote: '"' | "'"): string {
    this.pos++ // skip opening quote
    let out = ''
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos++]
      if (ch === quote) return out
      if (ch === '\\' && this.pos < this.src.length) {
        const esc = this.src[this.pos++]
        if (esc === 'n') out += '\n'
        else if (esc === 'r') out += '\r'
        else if (esc === 't') out += '\t'
        else if (esc === '\\' || esc === '"' || esc === "'") out += esc
        else if (esc === 'u' && /^[0-9a-fA-F]{4}/.test(this.src.slice(this.pos, this.pos + 4))) {
          out += String.fromCharCode(parseInt(this.src.slice(this.pos, this.pos + 4), 16))
          this.pos += 4
        } else {
          out += esc
        }
      } else {
        out += ch
      }
    }
    throw new Error('Unterminated string literal')
  }

  readKey(): string {
    this.skipWs()
    const ch = this.src[this.pos]
    if (ch === '"' || ch === "'") return this.readString(ch)
    const start = this.pos
    while (this.pos < this.src.length && !/[\s:=,)\]}]/.test(this.src[this.pos])) this.pos++
    const key = this.src.slice(start, this.pos)
    if (!key) throw new Error(`Expected key at column ${this.pos + 1}`)
    return key
  }

  readValue(): unknown {
    this.skipWs()
    if (this.pos >= this.src.length) throw new Error('Expected value')
    const ch = this.src[this.pos]
    if (ch === '"' || ch === "'") return this.readString(ch)
    if (ch === '[') return this.readArray()
    if (ch === '{') return this.readObject()
    const start = this.pos
    while (this.pos < this.src.length && !/[\s,)\]}]/.test(this.src[this.pos])) this.pos++
    const token = this.src.slice(start, this.pos)
    if (!token) throw new Error(`Unexpected character "${ch}"`)
    if (token === 'true') return true
    if (token === 'false') return false
    if (token === 'null') return null
    if (/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) {
      const n = Number(token)
      if (Number.isFinite(n)) return n
    }
    return token
  }

  readArray(): unknown[] {
    this.pos++ // [
    const out: unknown[] = []
    while (true) {
      this.skipWs()
      if (this.pos >= this.src.length) throw new Error('Unterminated array "["')
      if (this.src[this.pos] === ']') {
        this.pos++
        return out
      }
      out.push(this.readValue())
      this.skipWs()
      if (this.src[this.pos] === ',') this.pos++
      else if (this.src[this.pos] !== ']') throw new Error(`Expected "," or "]" in array`)
    }
  }

  readObject(): Record<string, unknown> {
    this.pos++ // {
    const out: Record<string, unknown> = {}
    while (true) {
      this.skipWs()
      if (this.pos >= this.src.length) throw new Error('Unterminated object "{"')
      if (this.src[this.pos] === '}') {
        this.pos++
        return out
      }
      const key = this.readKey()
      if (FORBIDDEN_KEYS.has(key)) throw new Error(`Forbidden object key "${key}"`)
      this.skipWs()
      const sep = this.src[this.pos]
      if (sep !== ':' && sep !== '=') throw new Error(`Expected ":" or "=" after key "${key}"`)
      this.pos++
      out[key] = this.readValue()
      this.skipWs()
      if (this.src[this.pos] === ',') this.pos++
      else if (this.src[this.pos] !== '}') throw new Error(`Expected "," or "}" in object`)
    }
  }
}

/** Where the "(" that `src` starts with is closed, passing over brackets in quoted text; -1 when it never is. */
function closingParen(src: string): number {
  let depth = 0
  let quote: string | null = null
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return -1
}

/** Parses `key=value, key2=value2` inside `(...)`. */
function parseParenArgs(src: string): [string, unknown][] {
  const cur = new ValueCursor(src)
  const out: [string, unknown][] = []
  while (true) {
    cur.skipWs()
    if (cur.pos >= cur.src.length) break
    const key = cur.readKey()
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`Forbidden param key "${key}"`)
    cur.skipWs()
    if (cur.src[cur.pos] !== '=' && cur.src[cur.pos] !== ':') throw new Error(`Expected "=" after "${key}"`)
    cur.pos++
    const val = cur.readValue()
    out.push([key, val])
    cur.skipWs()
    if (cur.src[cur.pos] === ',') cur.pos++
  }
  return out
}

/** Parses trailing modifiers after `kind(...)`: `label="..." expose=[...] inputs=[...] seed=1 at=x,y`. */
function parseModifiers(src: string): Record<string, unknown> {
  const cur = new ValueCursor(src)
  const out: Record<string, unknown> = {}
  while (true) {
    cur.skipWs()
    if (cur.pos >= cur.src.length) break
    const key = cur.readKey()
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`Forbidden modifier "${key}"`)
    cur.skipWs()
    if (cur.src[cur.pos] !== '=') throw new Error(`Expected "=" after modifier "${key}"`)
    cur.pos++
    if (key === 'at') {
      cur.skipWs()
      if (cur.src[cur.pos] === '[') {
        out.at = cur.readArray()
      } else {
        const x = cur.readValue()
        cur.skipWs()
        if (cur.src[cur.pos] === ',') {
          cur.pos++
          const y = cur.readValue()
          out.at = [x, y]
        } else {
          throw new Error('Expected "at=x,y"')
        }
      }
    } else {
      out[key] = cur.readValue()
    }
  }
  return out
}

/** Deterministic left-to-right layout for nodes that omitted explicit `at=x,y`. */
function autoPlaceNodes(nodes: MapGraphNode[], edges: readonly GraphEdgeDoc[], placed: Set<string>): void {
  if (placed.size === nodes.length) return
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const depth = new Map<string, number>()
  const visiting = new Set<string>()
  const depthOf = (id: string): number => {
    const cached = depth.get(id)
    if (cached !== undefined) return cached
    if (visiting.has(id)) return 0
    visiting.add(id)
    let d = 0
    for (const e of edges) {
      if (e.toNodeId === id && byId.has(e.fromNodeId)) d = Math.max(d, depthOf(e.fromNodeId) + 1)
    }
    visiting.delete(id)
    depth.set(id, d)
    return d
  }
  for (const n of nodes) depthOf(n.id)
  const cols = new Map<number, MapGraphNode[]>()
  for (const n of nodes) {
    if (placed.has(n.id)) continue
    const col = depth.get(n.id) ?? 0
    const list = cols.get(col) ?? []
    list.push(n)
    cols.set(col, list)
  }
  for (const [col, list] of cols) {
    list.forEach((n, row) => {
      n.x = 60 + col * 300
      n.y = 180 + row * 240
    })
  }
}

const clampSize = (v: unknown, fallback = 200): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? Math.max(1, Math.min(MAP_SIDE_MAX, Math.round(n))) : fallback
}

const slugOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'map-recipe'

/**
 * Parses a sectioned `.maprecipe` document (`[meta]`, `[assets]`, `[properties]`, `[nodes]`, `[wires]`) into a `MapGraph` + metadata.
 * Non-destructive: reports line-numbered errors/warnings and keeps parsing remaining lines.
 */
export function parseMapRecipeDsl(rawText: string, nodes?: NodeLookup, fallbackId?: string): RecipeParseResult {
  const errors: RecipeParseIssue[] = []
  const warnings: RecipeParseIssue[] = []
  const { text, lineOffset } = unwrapCodeFence(rawText)
  const rawLines = text.split('\n')

  // Join multi-line statements when brackets/parens are open.
  const logical: { line: number; text: string }[] = []
  let buf = ''
  let bufStart = 0
  let depth = 0
  for (let i = 0; i < rawLines.length; i++) {
    const cleaned = stripComment(rawLines[i]).trim()
    if (!buf && !cleaned) continue
    if (!buf) {
      bufStart = i + 1 + lineOffset
      buf = cleaned
    } else if (cleaned) {
      buf += ' ' + cleaned
    }
    depth += bracketDepth(cleaned)
    if (depth <= 0) {
      logical.push({ line: bufStart, text: buf })
      buf = ''
      depth = 0
    }
  }
  if (buf) {
    errors.push({ line: bufStart, severity: 'error', message: 'Unclosed parenthesis, bracket, or brace.' })
    logical.push({ line: bufStart, text: buf })
  }

  let section: 'meta' | 'assets' | 'properties' | 'nodes' | 'wires' | null = null
  const parsedProperties: unknown[] = []
  const metaRaw: Record<string, string> = {}
  const assetsRaw: Record<string, string> = {}
  const parsedNodes: MapGraphNode[] = []
  const seenNodes = new Set<string>()
  const explicitlyPlaced = new Set<string>()
  const parsedEdges: GraphEdgeDoc[] = []

  for (const item of logical) {
    const secMatch = /^\[([a-zA-Z]+)\]$/.exec(item.text)
    if (secMatch) {
      const name = secMatch[1].toLowerCase()
      if (name === 'meta' || name === 'assets' || name === 'properties' || name === 'nodes' || name === 'wires') {
        section = name
      } else {
        warnings.push({ line: item.line, severity: 'warning', message: `Unknown section "[${secMatch[1]}]".` })
        section = null
      }
      continue
    }

    if (section === 'assets') {
      const eq = item.text.indexOf('=')
      if (eq <= 0) {
        errors.push({ line: item.line, severity: 'error', message: `Expected "alias = file.png" or "alias = data:image/..." in [assets].` })
        continue
      }
      const alias = item.text.slice(0, eq).trim()
      let val = item.text.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!alias || FORBIDDEN_KEYS.has(alias) || !val) continue
      assetsRaw[alias] = val
      continue
    }

    if (section === 'meta') {
      const eq = item.text.search(/[=:]/)
      if (eq <= 0) {
        errors.push({ line: item.line, severity: 'error', message: `Expected "key = value" in [meta].` })
        continue
      }
      const key = item.text.slice(0, eq).trim().toLowerCase()
      let val = item.text.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        try {
          val = new ValueCursor(val).readString(val[0] as '"' | "'")
        } catch (err) {
          errors.push({ line: item.line, severity: 'error', message: err instanceof Error ? err.message : 'Invalid quoted string.' })
          continue
        }
      }
      metaRaw[key] = val
      continue
    }

    if (section === 'properties') {
      try {
        parsedProperties.push(parseGraphProperty(item.text))
      } catch (err) {
        errors.push({ line: item.line, severity: 'error', message: err instanceof Error ? err.message : 'Invalid property.' })
      }
      continue
    }

    if (section === 'nodes') {
      const eq = item.text.indexOf('=')
      if (eq <= 0) {
        errors.push({ line: item.line, severity: 'error', message: 'Expected "<id> = <kind>(...)" in [nodes].' })
        continue
      }
      const id = item.text.slice(0, eq).trim()
      if (!id || FORBIDDEN_KEYS.has(id) || /[\s.→]/.test(id)) {
        errors.push({ line: item.line, severity: 'error', message: `Invalid node id "${id}".` })
        continue
      }
      if (seenNodes.has(id)) {
        warnings.push({ line: item.line, severity: 'warning', nodeId: id, message: `Duplicate node id "${id}" ignored.` })
        continue
      }
      const rhs = item.text.slice(eq + 1).trim()
      const kindMatch = /^([A-Za-z0-9_:-]+)/.exec(rhs)
      if (!kindMatch) {
        errors.push({ line: item.line, severity: 'error', nodeId: id, message: `Missing node kind for "${id}".` })
        continue
      }
      const kind = kindMatch[1]
      let rest = rhs.slice(kind.length).trim()
      let argsStr = ''
      if (rest.startsWith('(')) {
        const closeIdx = closingParen(rest)
        if (closeIdx < 0) {
          errors.push({ line: item.line, severity: 'error', nodeId: id, message: `Unclosed "(" on node "${id}".` })
          continue
        }
        argsStr = rest.slice(1, closeIdx)
        rest = rest.slice(closeIdx + 1).trim()
      }

      let argPairs: [string, unknown][] = []
      let mods: Record<string, unknown> = {}
      try {
        if (argsStr.trim()) argPairs = parseParenArgs(argsStr)
        if (rest) mods = parseModifiers(rest)
      } catch (err) {
        errors.push({ line: item.line, severity: 'error', nodeId: id, message: err instanceof Error ? err.message : 'Invalid node arguments.' })
        continue
      }

      const params: Record<string, unknown> = {}
      if (Array.isArray(mods.inputs)) params[ADDED_INPUTS_KEY] = mods.inputs.filter((v): v is string => typeof v === 'string')
      if (Array.isArray(mods.expose)) params[EXPOSED_PORTS_KEY] = mods.expose.filter((v): v is string => typeof v === 'string')
      if (typeof mods.property === 'string' && mods.property) params[PROPERTY_PARAM] = mods.property
      if (typeof mods.seed === 'number' && Number.isFinite(mods.seed)) params[NODE_SEED_KEY] = mods.seed

      const def = nodes?.get(kind)
      const knownInputs = def ? new Set(nodeInputs(def, params).map((p) => p.id)) : null

      for (const [k, v] of argPairs) {
        if (k.startsWith('mode.')) params[modeKey(k.slice(5))] = v
        else if (k.startsWith('ramp.')) params[rampKey(k.slice(5))] = v
        else if (k.startsWith('inline.')) params[inlineKey(k.slice(7))] = v
        else if (k.startsWith('param.')) params[k.slice(6)] = v
        else if (knownInputs?.has(k)) params[inlineKey(k)] = v
        else params[k] = v
      }

      let x = 0
      let y = 0
      if (Array.isArray(mods.at) && mods.at.length >= 2 && typeof mods.at[0] === 'number' && typeof mods.at[1] === 'number') {
        x = Math.round(mods.at[0])
        y = Math.round(mods.at[1])
        explicitlyPlaced.add(id)
      }

      const nodeDoc: MapGraphNode = {
        id,
        kind,
        x,
        y,
        params,
        ...(typeof mods.label === 'string' && mods.label ? { label: mods.label } : {})
      }
      seenNodes.add(id)
      parsedNodes.push(nodeDoc)
      continue
    }

    if (section === 'wires') {
      const parts = item.text.split(/->|→/)
      if (parts.length !== 2) {
        errors.push({ line: item.line, severity: 'error', message: 'Expected "<from>.<port> -> <to>.<port>" in [wires].' })
        continue
      }
      const splitEnd = (end: string): [string, string] | null => {
        const trimmed = end.trim()
        const dot = trimmed.indexOf('.')
        if (dot <= 0 || dot >= trimmed.length - 1) return null
        return [trimmed.slice(0, dot).trim(), trimmed.slice(dot + 1).trim()]
      }
      const from = splitEnd(parts[0])
      const to = splitEnd(parts[1])
      if (!from || !to) {
        errors.push({ line: item.line, severity: 'error', message: `Malformed wire "${item.text}".` })
        continue
      }
      parsedEdges.push({
        id: `e${parsedEdges.length + 1}`,
        fromNodeId: from[0],
        fromPort: from[1],
        toNodeId: to[0],
        toPort: to[1]
      })
      continue
    }

    errors.push({ line: item.line, severity: 'error', message: `Line outside any [meta], [nodes], or [wires] section.` })
  }

  if (!parsedNodes.length) {
    if (!errors.length) errors.push({ line: 1, severity: 'error', message: 'No nodes found in [nodes] section.' })
    return { recipe: null, errors, warnings }
  }

  // Flag wires pointing to undeclared node IDs (keep the graph loadable, surface warning).
  for (const e of parsedEdges) {
    if (!seenNodes.has(e.fromNodeId)) warnings.push({ line: 0, severity: 'warning', message: `Wire references unknown source node "${e.fromNodeId}".` })
    if (!seenNodes.has(e.toNodeId)) warnings.push({ line: 0, severity: 'warning', message: `Wire references unknown target node "${e.toNodeId}".` })
  }

  autoPlaceNodes(parsedNodes, parsedEdges, explicitlyPlaced)

  const name = metaRaw.name || 'Imported Map Recipe'
  const id = metaRaw.id || fallbackId || `custom:${slugOf(name)}`
  const category = metaRaw.category || 'Custom'
  const description = metaRaw.description || ''
  const order = metaRaw.order !== undefined && Number.isFinite(Number(metaRaw.order)) ? Number(metaRaw.order) : undefined
  const width = clampSize(metaRaw.width ?? metaRaw.size, 200)
  const height = clampSize(metaRaw.height ?? metaRaw.size, width)
  const seed = metaRaw.seed || `${slugOf(id.split(':').pop() || name)}-7`

  const tags = parseTagList(metaRaw.tags ?? '')
  const meta: MapRecipeMeta = { id, name, category, description, tags, ...(order !== undefined ? { order } : {}), width, height, seed }
  const properties = cleanGraphProperties(parsedProperties)
  const graph: MapGraph = {
    id,
    name,
    ...(description ? { description } : {}),
    ...(tags.length ? { tags } : {}),
    width,
    height,
    seed,
    nodes: parsedNodes,
    edges: parsedEdges,
    ...(properties.length ? { properties } : {})
  }
  return { recipe: { meta, graph, ...(Object.keys(assetsRaw).length ? { assets: assetsRaw } : {}) }, errors, warnings }
}

/** Formats a DSL value compactly; bare identifiers stay unquoted, everything else uses clean JSON escaping. */
function formatValue(val: unknown): string {
  if (val === null || val === undefined) return 'null'
  if (typeof val === 'boolean' || typeof val === 'number') return String(val)
  if (typeof val === 'string') {
    if (val && BARE_IDENT.test(val) && val !== 'true' && val !== 'false' && val !== 'null' && !/^-?(?:\d+\.?\d*|\.\d+)$/.test(val)) {
      return val
    }
    return JSON.stringify(val)
  }
  if (Array.isArray(val)) return `[${val.map(formatValue).join(', ')}]`
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>)
      .filter(([k, v]) => !FORBIDDEN_KEYS.has(k) && v !== undefined)
      .map(([k, v]) => `${BARE_IDENT.test(k) ? k : JSON.stringify(k)}: ${formatValue(v)}`)
    return `{ ${entries.join(', ')} }`
  }
  return JSON.stringify(val)
}

/**
 * A `[properties]` line of any graph's recipe text read, for `cleanGraphProperties`; throws saying what is wrong with it:
 * `<id> = <type>(value=…, span={ min: 0, max: 1 }) name="…" section="…" hint="…" exposed=true`.
 */
export function parseGraphProperty(line: string): Record<string, unknown> {
  const m = /^([A-Za-z0-9_-]+)\s*=\s*([A-Za-z0-9_:-]+)\s*(.*)$/.exec(line)
  if (!m) throw new Error('Expected "<id> = <type>(value=…) name="…"" in [properties].')
  const rest = m[3]
  const close = rest.startsWith('(') ? closingParen(rest) : 0
  if (close < 0) throw new Error(`Unclosed "(" on property "${m[1]}".`)
  const args = Object.fromEntries(close ? parseParenArgs(rest.slice(1, close)) : [])
  const mods = parseModifiers(close ? rest.slice(close + 1) : rest)
  return { id: m[1], type: m[2], name: typeof mods.name === 'string' ? mods.name : m[1], value: args.value, span: args.span, section: mods.section, hint: mods.hint, exposed: mods.exposed }
}

/** A graph property as its `[properties]` line. */
export function formatGraphProperty(p: GraphProperty): string {
  const args = [...(p.value !== undefined ? [`value=${formatValue(p.value)}`] : []), ...(p.span ? [`span=${formatValue(p.span)}`] : [])]
  const mods = [`name=${JSON.stringify(p.name)}`, ...(p.section ? [`section=${JSON.stringify(p.section)}`] : []), ...(p.hint ? [`hint=${JSON.stringify(p.hint)}`] : []), ...(p.exposed ? ['exposed=true'] : [])]
  return `${p.id} = ${p.type}${args.length ? `(${args.join(', ')})` : ''} ${mods.join(' ')}`
}

/**
 * Formats a `MapGraph` (and optional metadata) as clean, round-trip-safe `.maprecipe` text.
 */
export function formatMapRecipeDsl(graph: MapGraph, nodes?: NodeLookup, opts: FormatRecipeOptions = {}): string {
  const m = opts.meta ?? {}
  const lines: string[] = ['[meta]']
  const id = m.id ?? graph.id
  const name = m.name ?? graph.name
  const category = m.category
  const order = m.order
  const description = m.description ?? graph.description ?? ''
  const width = m.width ?? graph.width
  const height = m.height ?? graph.height
  const seed = m.seed ?? graph.seed
  const tags = formatTagList(m.tags ?? graph.tags ?? [])

  if (id) lines.push(`id = ${id}`)
  if (name) lines.push(`name = ${name}`)
  if (category) lines.push(`category = ${category}`)
  if (tags) lines.push(`tags = ${tags}`)
  if (order !== undefined) lines.push(`order = ${order}`)
  if (width === height) lines.push(`size = ${width}`)
  else {
    lines.push(`width = ${width}`)
    lines.push(`height = ${height}`)
  }
  if (seed) lines.push(`seed = ${seed}`)
  if (description) lines.push(`description = ${description.includes('\n') ? JSON.stringify(description) : description}`)

  if (graph.properties?.length) {
    lines.push('', '[properties]')
    lines.push(...graph.properties.map(formatGraphProperty))
  }

  lines.push('', '[nodes]')
  for (const node of graph.nodes) {
    const def = nodes?.get(node.kind)
    const knownInputs = def ? new Set(nodeInputs(def, node.params).map((p) => p.id)) : null
    const args: string[] = []
    const mods: string[] = []

    for (const [k, v] of Object.entries(node.params)) {
      if (v === undefined || k.startsWith(EDITOR_KEY_PREFIX) || k === 'prior') continue
      if (k === EXPOSED_PORTS_KEY) {
        if (Array.isArray(v) && v.length) mods.push(`expose=${formatValue(v)}`)
        continue
      }
      if (k === ADDED_INPUTS_KEY) {
        if (Array.isArray(v) && v.length) mods.push(`inputs=${formatValue(v)}`)
        continue
      }
      if (k === PROPERTY_PARAM) {
        if (typeof v === 'string' && v) mods.push(`property=${formatValue(v)}`)
        continue
      }
      if (k === NODE_SEED_KEY) {
        if (typeof v === 'number' && v !== 0) mods.push(`seed=${v}`)
        continue
      }
      if (k.startsWith('inline:')) {
        const port = k.slice('inline:'.length)
        const keyOut = knownInputs?.has(port) ? port : `inline.${port}`
        args.push(`${keyOut}=${formatValue(v)}`)
        continue
      }
      if (k.startsWith('mode:')) {
        args.push(`mode.${k.slice('mode:'.length)}=${formatValue(v)}`)
        continue
      }
      if (k.startsWith('ramp:')) {
        args.push(`ramp.${k.slice('ramp:'.length)}=${formatValue(v)}`)
        continue
      }
      // Plain param: escape with `param.` if it collides with a known input port id.
      const keyOut = knownInputs?.has(k) ? `param.${k}` : k
      args.push(`${keyOut}=${formatValue(v)}`)
    }

    if (node.label) mods.unshift(`label=${JSON.stringify(node.label)}`)
    if (opts.includePositions) mods.push(`at=${Math.round(node.x)},${Math.round(node.y)}`)

    const argPart = args.length ? `(${args.join(', ')})` : ''
    const modPart = mods.length ? ` ${mods.join(' ')}` : ''
    lines.push(`${node.id} = ${node.kind}${argPart}${modPart}`)
  }

  lines.push('', '[wires]')
  for (const edge of graph.edges) {
    const toPort = edge.toPort || 'in'
    lines.push(`${edge.fromNodeId}.${edge.fromPort} -> ${edge.toNodeId}.${toPort}`)
  }

  return lines.join('\n') + '\n'
}
