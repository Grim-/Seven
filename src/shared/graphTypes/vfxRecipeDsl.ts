import type { VfxGraph, VfxGraphNode } from '../vfxGraphs'
import type { VfxCategory, VfxSpace } from '../vfx/types'
import {
  ADDED_INPUTS_KEY,
  EDITOR_KEY_PREFIX,
  inlineKey,
  nodeInputs,
  nodeOutputs,
  nodeParamFields,
  type GraphEdgeDoc
} from './graph'
import { graphTypeRegistry } from './types'
import type { NodeLookup } from './placed'
import { formatTagList, parseTagList } from '../tags'

export interface VfxRecipeMeta {
  id: string
  name: string
  category: VfxCategory
  space: VfxSpace
  warmupMs: number
  atmosphere: boolean
  description: string
  tags: string[]
  order?: number
}

export interface ParsedVfxRecipe {
  meta: VfxRecipeMeta
  graph: VfxGraph
  /** Optional sidecar or inline image declarations from `[assets]` (`alias -> filename | data:image/...`). */
  assets?: Record<string, string>
}

export interface VfxRecipeParseIssue {
  line: number
  severity: 'error' | 'warning'
  message: string
  nodeId?: string
}

export interface VfxRecipeParseResult {
  recipe: ParsedVfxRecipe | null
  errors: VfxRecipeParseIssue[]
  warnings: VfxRecipeParseIssue[]
}

export interface FormatVfxRecipeOptions {
  /** Include `at=x,y` coordinates (false by default for compact agent-ready text). */
  includePositions?: boolean
  meta?: Partial<VfxRecipeMeta>
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const BARE_IDENT = /^[A-Za-z0-9_.:/#@,-]+$/
const VALID_CATEGORIES = new Set<string>(['weather', 'spell', 'combat', 'ambient', 'screen', 'prop'])
const VALID_SPACES = new Set<string>(['world', 'screen', 'projectile'])

function unwrapCodeFence(raw: string): { text: string; lineOffset: number } {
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

/** Tokenizes `key=value` pairs on a node line, respecting double quotes. */
function tokenizeArgs(src: string): string[] {
  const tokens: string[] = []
  let i = 0
  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++
    if (i >= src.length || src[i] === '#') break
    let tok = ''
    let inQuotes = false
    while (i < src.length) {
      const ch = src[i]
      if (inQuotes) {
        if (ch === '\\' && i + 1 < src.length) {
          tok += src[i + 1]
          i += 2
          continue
        }
        if (ch === '"') {
          inQuotes = false
          i++
          continue
        }
        tok += ch
        i++
      } else {
        if (ch === '"') {
          inQuotes = true
          i++
          continue
        }
        if (/\s/.test(ch)) break
        if (ch === '#' && tok === '') break
        tok += ch
        i++
      }
    }
    if (tok) tokens.push(tok)
  }
  return tokens
}

function quoteIfNeeded(s: string): string {
  if (!s) return '""'
  if (BARE_IDENT.test(s) && !s.includes(' ')) return s
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function parseNumber(s: string): number | null {
  const n = Number(s)
  return s !== '' && Number.isFinite(n) ? n : null
}

function parseVec2(s: string): [number, number] | null {
  const parts = s.includes('..') ? s.split('..') : s.split(',')
  if (parts.length !== 2) return null
  const a = parseNumber(parts[0].trim())
  const b = parseNumber(parts[1].trim())
  return a !== null && b !== null ? [a, b] : null
}

function parseGradient(s: string): { t: number; color: string; alpha: number }[] | null {
  const stops: { t: number; color: string; alpha: number }[] = []
  for (const seg of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const colon = seg.indexOf(':')
    if (colon < 0) return null
    const t = parseNumber(seg.slice(0, colon))
    if (t === null) return null
    const rest = seg.slice(colon + 1)
    const at = rest.indexOf('@')
    const color = (at >= 0 ? rest.slice(0, at) : rest).trim()
    const alpha = at >= 0 ? parseNumber(rest.slice(at + 1)) : 1
    if (!color || alpha === null) return null
    stops.push({ t, color, alpha })
  }
  return stops.length ? stops : null
}

function parseCurve(s: string): { t: number; value: number }[] | null {
  const stops: { t: number; value: number }[] = []
  for (const seg of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const colon = seg.indexOf(':')
    if (colon < 0) return null
    const t = parseNumber(seg.slice(0, colon))
    const value = parseNumber(seg.slice(colon + 1))
    if (t === null || value === null) return null
    stops.push({ t, value })
  }
  return stops.length ? stops : null
}

function parseBursts(s: string): { timeMs: number; count: number }[] | null {
  const out: { timeMs: number; count: number }[] = []
  for (const seg of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const colon = seg.indexOf(':')
    if (colon < 0) return null
    const timeMs = parseNumber(seg.slice(0, colon))
    const count = parseNumber(seg.slice(colon + 1))
    if (timeMs === null || count === null) return null
    out.push({ timeMs: Math.round(timeMs), count: Math.round(count) })
  }
  return out.length ? out : null
}

function parseSprite(s: string): Record<string, unknown> {
  if (s.startsWith('asset:')) {
    return { customAssetId: s.slice('asset:'.length) }
  }
  return { sprite: s }
}

function parseTypedValue(portTypeId: string, raw: string): unknown {
  if (portTypeId === 'float' || portTypeId === 'int') {
    const n = parseNumber(raw)
    return n !== null ? (portTypeId === 'int' ? Math.round(n) : n) : raw
  }
  if (portTypeId === 'bool') return raw === 'true' || raw === '1'
  if (portTypeId === 'vec2') return parseVec2(raw) ?? [0, 0]
  if (portTypeId === 'gradient') return parseGradient(raw) ?? []
  if (portTypeId === 'curve') return parseCurve(raw) ?? []
  if (portTypeId === 'bursts') return parseBursts(raw) ?? []
  if (portTypeId === 'sprite') return parseSprite(raw)
  if (portTypeId === 'vfxColor') return raw
  return raw
}

function formatTypedValue(portTypeId: string, value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (portTypeId === 'float' || portTypeId === 'int') {
    return typeof value === 'number' && Number.isFinite(value) ? String(Number(value.toFixed(4))) : null
  }
  if (portTypeId === 'bool') return value === true || value === 1 ? 'true' : 'false'
  if (portTypeId === 'vec2' && Array.isArray(value) && value.length >= 2) {
    return `${value[0]},${value[1]}`
  }
  if (portTypeId === 'gradient' && Array.isArray(value)) {
    const parts = value
      .filter((s): s is { t: number; color: string; alpha?: number } => Boolean(s) && typeof s === 'object')
      .map((s) => `${s.t}:${s.color}${s.alpha !== undefined && s.alpha !== 1 ? `@${s.alpha}` : ''}`)
    return parts.length ? parts.join(',') : null
  }
  if (portTypeId === 'curve' && Array.isArray(value)) {
    const parts = value
      .filter((s): s is { t: number; value: number } => Boolean(s) && typeof s === 'object')
      .map((s) => `${s.t}:${s.value}`)
    return parts.length ? parts.join(',') : null
  }
  if (portTypeId === 'bursts' && Array.isArray(value)) {
    const parts = value
      .filter((b): b is { timeMs: number; count: number } => Boolean(b) && typeof b === 'object')
      .map((b) => `${b.timeMs}:${b.count}`)
    return parts.length ? parts.join(',') : null
  }
  if (portTypeId === 'sprite' && typeof value === 'object' && !Array.isArray(value)) {
    const sp = value as Record<string, unknown>
    if (typeof sp.customAssetId === 'string' && sp.customAssetId) return `asset:${sp.customAssetId}`
    if (typeof sp.sprite === 'string' && sp.sprite) return sp.sprite
    return null
  }
  if (portTypeId === 'vfxColor' && typeof value === 'string') return value
  return quoteIfNeeded(String(value))
}

/** Deterministic horizontal-row layout for `.vfxrecipe` nodes without `at=x,y` (reads real port flow metadata from registries). */
function autoLayoutVfxNodes(nodes: VfxGraphNode[], edges: GraphEdgeDoc[], registry: NodeLookup): void {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const root = nodes.find((n) => registry.get(n.kind)?.isEntry) ?? nodes[0]
  if (!root) return

  const isEventOut = (node: VfxGraphNode, portId: string | undefined): boolean => {
    const def = registry.get(node.kind)
    const spec = def ? nodeOutputs(def, node.params).find((p) => p.id === portId) : undefined
    return spec ? graphTypeRegistry.get(spec.type.type)?.flow === 'event' : false
  }
  const isEventIn = (node: VfxGraphNode, portId: string | undefined): boolean => {
    const def = registry.get(node.kind)
    const spec = def ? nodeInputs(def, node.params).find((p) => p.id === portId) : undefined
    return spec ? graphTypeRegistry.get(spec.type.type)?.flow === 'event' : false
  }

  const eventOut = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  const dataParents = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  for (const e of edges) {
    const from = byId.get(e.fromNodeId)
    const to = byId.get(e.toNodeId)
    if (!from || !to) continue
    if (isEventOut(from, e.fromPort) && isEventIn(to, e.toPort)) {
      if (!eventOut.get(from.id)!.includes(to.id)) eventOut.get(from.id)!.push(to.id)
    } else {
      if (!dataParents.get(to.id)!.includes(from.id)) dataParents.get(to.id)!.push(from.id)
    }
  }

  const claimed = new Set<string>([root.id])
  const tracks: string[][] = []
  for (const head of eventOut.get(root.id) ?? []) {
    if (claimed.has(head)) continue
    const chain: string[] = []
    const q = [head]
    claimed.add(head)
    while (q.length) {
      const cur = q.shift()!
      chain.push(cur)
      for (const nxt of eventOut.get(cur) ?? []) {
        if (!claimed.has(nxt)) {
          claimed.add(nxt)
          q.push(nxt)
        }
      }
    }
    tracks.push(chain)
  }

  const feederOwner = new Map<string, number>()
  tracks.forEach((chain, tIdx) => {
    const visit = (id: string, seen: Set<string>) => {
      for (const p of dataParents.get(id) ?? []) {
        if (claimed.has(p) || seen.has(p)) continue
        seen.add(p)
        if (!feederOwner.has(p)) feederOwner.set(p, tIdx)
        visit(p, seen)
      }
    }
    for (const s of chain) visit(s, new Set([s]))
  })

  root.x = 80
  root.y = 60
  const rowY = 300
  let cursorX = 200
  tracks.forEach((chain, tIdx) => {
    const feeders = [...feederOwner.entries()].filter(([, idx]) => idx === tIdx).map(([id]) => id)
    if (feeders.length) {
      feeders.forEach((fId, i) => {
        const n = byId.get(fId)!
        n.x = cursorX
        n.y = rowY + i * 220
      })
      cursorX += 420
    }
    chain.forEach((sId, i) => {
      const n = byId.get(sId)!
      n.x = cursorX
      n.y = rowY + i * 440
    })
    cursorX += 460
  })

  const placed = new Set<string>([root.id, ...claimed, ...feederOwner.keys()])
  for (const n of nodes) {
    if (placed.has(n.id)) continue
    n.x = cursorX
    n.y = rowY
    cursorX += 440
  }
}

/** Detects whether a raw text block looks like a `.vfxrecipe` DSL document. */
export function looksLikeVfxRecipe(raw: string): boolean {
  const { text } = unwrapCodeFence(raw)
  return /^\s*\[(meta|nodes|wires|events)\]\s*$/m.test(text) && /\bvfx_root\b|\bparticle_emitter\b|\bshockwave_ring\b|\bbeam_bolt\b|\bsprite_flash\b|\bdecal_mark\b|\blight_glow\b|\bribbon_trail\b/.test(text)
}

/** Parses a flat sectioned `.vfxrecipe` text into a `VfxGraph` with structured errors & warnings. */
export function parseVfxRecipe(raw: string, registry: NodeLookup): VfxRecipeParseResult {
  const errors: VfxRecipeParseIssue[] = []
  const warnings: VfxRecipeParseIssue[] = []
  const { text, lineOffset } = unwrapCodeFence(raw)
  const lines = text.split('\n')

  const meta: VfxRecipeMeta = {
    id: '',
    name: 'Untitled VFX',
    category: 'spell',
    space: 'world',
    warmupMs: 0,
    atmosphere: false,
    description: '',
    tags: []
  }

  let section: 'none' | 'meta' | 'assets' | 'events' | 'nodes' | 'wires' = 'none'
  const assets: Record<string, string> = {}
  const customEvents: string[] = []
  const nodes: VfxGraphNode[] = []
  const nodesById = new Map<string, VfxGraphNode>()
  const positioned = new Set<string>()
  const rawWires: { line: number; fromNode: string; fromPort: string; toNode: string; toPort: string }[] = []

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1 + lineOffset
    const trimmed = lines[i].trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue

    const secMatch = /^\[([a-zA-Z0-9_-]+)\]$/.exec(trimmed)
    if (secMatch) {
      const s = secMatch[1].toLowerCase()
      if (s === 'meta' || s === 'assets' || s === 'events' || s === 'nodes' || s === 'wires') section = s
      else warnings.push({ line: lineNo, severity: 'warning', message: `Unknown section [${s}] ignored` })
      continue
    }

    if (section === 'assets') {
      const eq = trimmed.indexOf('=')
      if (eq <= 0) {
        warnings.push({ line: lineNo, severity: 'warning', message: `Expected "alias = file.png" or "alias = data:image/..." in [assets]` })
        continue
      }
      const alias = trimmed.slice(0, eq).trim()
      const ref = trimmed.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1')
      if (!alias || FORBIDDEN_KEYS.has(alias) || !ref) continue
      assets[alias] = ref
      continue
    }

    if (section === 'meta') {
      const eq = trimmed.indexOf('=')
      if (eq < 0) {
        warnings.push({ line: lineNo, severity: 'warning', message: `Expected key = value in [meta]` })
        continue
      }
      const key = trimmed.slice(0, eq).trim()
      const val = trimmed.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1')
      if (FORBIDDEN_KEYS.has(key)) continue
      if (key === 'id') meta.id = val
      else if (key === 'name') meta.name = val
      else if (key === 'category' && VALID_CATEGORIES.has(val)) meta.category = val as VfxCategory
      else if (key === 'space' && VALID_SPACES.has(val)) meta.space = val as VfxSpace
      else if (key === 'warmupMs') meta.warmupMs = Math.max(0, Math.round(parseNumber(val) ?? 0))
      else if (key === 'atmosphere') meta.atmosphere = val === 'true' || val === '1'
      else if (key === 'description') meta.description = val
      else if (key === 'tags') meta.tags = parseTagList(val)
      else if (key === 'order') {
        const ord = parseNumber(val)
        if (ord !== null) meta.order = ord
      }
      continue
    }

    if (section === 'events') {
      for (const name of trimmed.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)) {
        if (!customEvents.includes(name)) customEvents.push(name)
      }
      continue
    }

    if (section === 'nodes') {
      const colon = trimmed.indexOf(':')
      if (colon < 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "alias: node_kind ..." in [nodes]` })
        continue
      }
      const id = trimmed.slice(0, colon).trim()
      if (!id || FORBIDDEN_KEYS.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Invalid node alias "${id}"` })
        continue
      }
      if (nodesById.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Duplicate node alias "${id}"`, nodeId: id })
        continue
      }

      const tokens = tokenizeArgs(trimmed.slice(colon + 1))
      const kind = tokens.shift() ?? ''
      if (!kind) {
        errors.push({ line: lineNo, severity: 'error', message: `Missing node kind for "${id}"`, nodeId: id })
        continue
      }

      const def = registry.get(kind)
      if (!def) {
        warnings.push({ line: lineNo, severity: 'warning', message: `Unknown VFX node kind "${kind}" on "${id}"`, nodeId: id })
      }

      const params: Record<string, unknown> = {}
      let x = 0
      let y = 0

      // First pass: apply plain choice/param values so dynamic inputsFor(params) (e.g. shapeKind) resolves cleanly
      const deferredPairs: [string, string][] = []
      const baseParamFields = def ? nodeParamFields(def, params) : []
      const baseParamMap = new Map(baseParamFields.map((f) => [f.id, f]))

      for (const tok of tokens) {
        const eq = tok.indexOf('=')
        if (eq < 0) continue
        const k = tok.slice(0, eq).trim()
        const v = tok.slice(eq + 1)
        if (!k || FORBIDDEN_KEYS.has(k)) continue
        if (k === 'at') {
          const xy = parseVec2(v)
          if (xy) {
            x = xy[0]
            y = xy[1]
            positioned.add(id)
          }
          continue
        }
        if (baseParamMap.has(k)) {
          const field = baseParamMap.get(k)!
          params[k] = field.kind === 'boolean' ? v === 'true' || v === '1' : field.kind === 'number' ? (parseNumber(v) ?? field.default) : v
        } else {
          deferredPairs.push([k, v])
        }
      }

      // Second pass: resolve all inputs (including dynamic fieldsFor) & remaining params
      const inputs = def ? nodeInputs(def, params) : []
      const inputMap = new Map(inputs.map((inp) => [inp.id, inp]))
      const allParamFields = def ? nodeParamFields(def, params) : []
      const allParamMap = new Map(allParamFields.map((f) => [f.id, f]))

      for (const [k, v] of deferredPairs) {
        if (inputMap.has(k)) {
          const inp = inputMap.get(k)!
          params[inlineKey(k)] = parseTypedValue(inp.type.type, v)
        } else if (allParamMap.has(k)) {
          const field = allParamMap.get(k)!
          params[k] = field.kind === 'boolean' ? v === 'true' || v === '1' : field.kind === 'number' ? (parseNumber(v) ?? field.default) : v
        } else if (def) {
          // Try matching prefixed group inputs or params (e.g. startRadius -> params:startRadius, edge -> shape:edge)
          const suffixedIn = inputs.find((inp) => inp.id.endsWith(`:${k}`))
          const suffixedParam = !suffixedIn ? allParamFields.find((f) => f.id.endsWith(`:${k}`)) : undefined
          if (suffixedIn) {
            params[inlineKey(suffixedIn.id)] = parseTypedValue(suffixedIn.type.type, v)
          } else if (suffixedParam) {
            params[suffixedParam.id] =
              suffixedParam.kind === 'boolean' ? v === 'true' || v === '1' : suffixedParam.kind === 'number' ? (parseNumber(v) ?? suffixedParam.default) : v
          } else {
            warnings.push({ line: lineNo, severity: 'warning', message: `Unknown parameter "${k}" on "${id}" (${kind})`, nodeId: id })
          }
        } else {
          params[k] = v
        }
      }

      const node: VfxGraphNode = { id, kind, x, y, params }
      nodes.push(node)
      nodesById.set(id, node)
      continue
    }

    if (section === 'wires') {
      const m = /^([^\s.]+)\.([^\s-]+)\s*(?:->|→)\s*([^\s.]+)\.([^\s#]+)$/.exec(trimmed)
      if (!m) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "from.port -> to.port" in [wires]` })
        continue
      }
      rawWires.push({ line: lineNo, fromNode: m[1], fromPort: m[2], toNode: m[3], toPort: m[4] })
    }
  }

  // Auto-inject entry node if missing
  let rootNode = nodes.find((n) => registry.get(n.kind)?.isEntry)
  if (!rootNode) {
    const entryKind = registry.list?.().find((d) => d.isEntry)?.id
    if (entryKind) {
      rootNode = { id: 'root', kind: entryKind, x: 60, y: 80, params: {} }
      nodes.unshift(rootNode)
      nodesById.set('root', rootNode)
    }
  }
  if (rootNode && customEvents.length) {
    const existing = typeof rootNode.params.events === 'string' && rootNode.params.events ? rootNode.params.events.split(/[\s,]+/).filter(Boolean) : []
    rootNode.params.events = [...new Set([...existing, ...customEvents])].join(', ')
  }

  // Build edges, auto-creating variadic input ports (e.g. behavior1, behavior2, b3)
  const edges: GraphEdgeDoc[] = []
  for (const w of rawWires) {
    const fromNode = nodesById.get(w.fromNode)
    const toNode = nodesById.get(w.toNode)
    if (!fromNode) {
      errors.push({ line: w.line, severity: 'error', message: `Wire source node "${w.fromNode}" not found` })
      continue
    }
    if (!toNode) {
      errors.push({ line: w.line, severity: 'error', message: `Wire target node "${w.toNode}" not found` })
      continue
    }

    const fromDef = registry.get(fromNode.kind)
    const toDef = registry.get(toNode.kind)
    let fromPort = w.fromPort
    let toPort = w.toPort

    // Case-insensitive port normalization if needed
    if (fromDef) {
      const outs = nodeOutputs(fromDef, fromNode.params)
      if (!outs.some((o) => o.id === fromPort)) {
        const ci = outs.find((o) => o.id.toLowerCase() === fromPort.toLowerCase())
        if (ci) {
          warnings.push({ line: w.line, severity: 'warning', message: `Normalized port "${w.fromNode}.${fromPort}" to "${ci.id}"` })
          fromPort = ci.id
        }
      }
    }

    if (toDef) {
      const ins = nodeInputs(toDef, toNode.params)
      if (!ins.some((inp) => inp.id === toPort)) {
        const ci = ins.find((inp) => inp.id.toLowerCase() === toPort.toLowerCase())
        if (ci) {
          toPort = ci.id
        } else if (toDef.variadic) {
          const added = Array.isArray(toNode.params[ADDED_INPUTS_KEY]) ? [...(toNode.params[ADDED_INPUTS_KEY] as string[])] : []
          if (!added.includes(toPort)) {
            added.push(toPort)
            toNode.params[ADDED_INPUTS_KEY] = added
          }
        }
      }
    }

    edges.push({ id: `e${edges.length + 1}`, fromNodeId: fromNode.id, fromPort, toNodeId: toNode.id, toPort })
  }

  if (positioned.size < nodes.length) {
    autoLayoutVfxNodes(nodes, edges, registry)
  }

  if (!meta.id) {
    meta.id = meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'vfx_recipe'
  }

  if (errors.length) {
    return { recipe: null, errors, warnings }
  }

  const graph: VfxGraph = {
    id: meta.id,
    name: meta.name,
    category: meta.category,
    space: meta.space,
    ...(meta.warmupMs > 0 ? { warmupMs: meta.warmupMs } : {}),
    ...(meta.atmosphere ? { atmosphere: true } : {}),
    ...(meta.description ? { description: meta.description } : {}),
    ...(meta.tags.length ? { tags: meta.tags } : {}),
    nodes,
    edges,
    updatedAt: 0
  }

  return {
    recipe: { meta, graph, ...(Object.keys(assets).length ? { assets } : {}) },
    errors,
    warnings
  }
}

/** Formats a `VfxGraph` into a flat, sectioned `.vfxrecipe` string. */
export function formatVfxRecipe(graph: VfxGraph, registry: NodeLookup, opts: FormatVfxRecipeOptions = {}): string {
  const lines: string[] = ['# Seven VFX Recipe v1', '[meta]']
  const id = opts.meta?.id ?? graph.id
  const name = opts.meta?.name ?? graph.name
  const category = opts.meta?.category ?? graph.category ?? 'spell'
  const space = opts.meta?.space ?? graph.space ?? 'world'
  const warmupMs = opts.meta?.warmupMs ?? graph.warmupMs ?? 0
  const atmosphere = opts.meta?.atmosphere ?? graph.atmosphere ?? false
  const description = opts.meta?.description ?? graph.description ?? ''
  const order = opts.meta?.order
  const tags = formatTagList(opts.meta?.tags ?? graph.tags ?? [])

  if (id) lines.push(`id = ${id}`)
  if (name) lines.push(`name = ${name}`)
  if (tags) lines.push(`tags = ${tags}`)
  lines.push(`category = ${category}`)
  lines.push(`space = ${space}`)
  if (warmupMs > 0) lines.push(`warmupMs = ${warmupMs}`)
  if (atmosphere) lines.push(`atmosphere = true`)
  if (order !== undefined) lines.push(`order = ${order}`)
  if (description) lines.push(`description = ${description}`)

  // Collect custom events from entry node
  const root = graph.nodes.find((n) => registry.get(n.kind)?.isEntry)
  const customEvents =
    root && typeof root.params.events === 'string' && root.params.events.trim()
      ? root.params.events.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)
      : []
  if (customEvents.length) {
    lines.push('', '[events]')
    for (const ev of customEvents) lines.push(ev)
  }

  lines.push('', '[nodes]')
  for (const node of graph.nodes) {
    const def = registry.get(node.kind)
    const inputs = def ? nodeInputs(def, node.params) : []
    const inputMap = new Map(inputs.map((inp) => [inp.id, inp]))
    const parts: string[] = [`${node.id}: ${node.kind}`]

    if (opts.includePositions) {
      parts.push(`at=${Math.round(node.x)},${Math.round(node.y)}`)
    }

    const inlinePrefix = inlineKey('')
    for (const [key, val] of Object.entries(node.params)) {
      if (val === undefined || val === null || val === '') continue
      if (key === 'events' && def?.isEntry) continue
      if (key.startsWith(inlinePrefix)) {
        const portId = key.slice(inlinePrefix.length)
        const inp = inputMap.get(portId)
        const formatted = formatTypedValue(inp?.type.type ?? 'string', val)
        if (formatted !== null) parts.push(`${portId}=${formatted}`)
      } else if (!key.startsWith(EDITOR_KEY_PREFIX)) {
        parts.push(`${key}=${quoteIfNeeded(String(val))}`)
      }
    }
    lines.push(parts.join(' '))
  }

  lines.push('', '[wires]')
  for (const e of graph.edges) {
    lines.push(`${e.fromNodeId}.${e.fromPort} -> ${e.toNodeId}.${e.toPort}`)
  }

  return `${lines.join('\n')}\n`
}
