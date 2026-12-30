import type {
  StoryEdge,
  StoryNode,
  StoryNodeData,
  StoryNodeKind,
  Storyboard,
  StoryboardInputParam,
  StoryboardInputParamKind
} from '../game/storyboards/types'
import {
  FORBIDDEN_KEYS,
  autoLayoutLayered,
  formatScalar,
  parseScalar,
  quoteIfNeeded,
  quoteString,
  splitKeyValue,
  stripComment,
  tokenizeArgs,
  unquoteMetaValue,
  unwrapCodeFence
} from './recipeText'
import { formatGraphProperty, parseGraphProperty } from './mapRecipeDsl'
import { cleanGraphProperties, PROPERTY_PARAM } from './properties'
import { cleanTagList, formatTagList, parseTagList } from '../tags'

const LOGIC_RECIPE_CATEGORIES = ['mechanics', 'events', 'hazards', 'story', 'people', 'travel', 'automation', 'blocks'] as const
export type LogicRecipeCategory = (typeof LOGIC_RECIPE_CATEGORIES)[number]

export interface LogicRecipeMeta {
  id: string
  name: string
  description: string
  category: LogicRecipeCategory
  dmCallable: boolean
  signals: string[]
  tags: string[]
  entry?: string
  order?: number
}

export interface ParsedLogicRecipe {
  meta: LogicRecipeMeta
  board: Storyboard
}

export interface LogicRecipeParseIssue {
  line: number
  severity: 'error' | 'warning'
  message: string
  nodeId?: string
}

export interface LogicRecipeParseResult {
  recipe: ParsedLogicRecipe | null
  errors: LogicRecipeParseIssue[]
  warnings: LogicRecipeParseIssue[]
}

export interface FormatLogicRecipeOptions {
  /** Include `at=x,y` coordinates (false by default for compact agent-ready text). */
  includePositions?: boolean
  meta?: Partial<LogicRecipeMeta>
}

const VALID_CATEGORIES = new Set<string>(LOGIC_RECIPE_CATEGORIES)
const VALID_INPUT_KINDS = new Set<string>([
  'text',
  'number',
  'boolean',
  'art',
  'actor',
  'item',
  'place',
  'region',
  'faction'
])

/**
 * Parses a `.logicrecipe` text document into a Logic Board (`boardKind: 'logic'`).
 * Natively supports explicit port-to-port wiring (`from.outPort -> to.inPort`),
 * World Signals (`signals = ...`), typed `[inputs]`, `[properties]` (with `property=<id>` on a bound Value node), and `dmCallable`.
 * Never throws on malformed input — returns structured line-numbered `errors` and `warnings`.
 */
export function parseLogicRecipe(raw: string, fallbackId = 'logic_recipe'): LogicRecipeParseResult {
  const errors: LogicRecipeParseIssue[] = []
  const warnings: LogicRecipeParseIssue[] = []

  const { text, lineOffset } = unwrapCodeFence(raw)
  const lines = text.split('\n')

  const meta: LogicRecipeMeta = {
    id: fallbackId,
    name: fallbackId,
    description: '',
    category: 'mechanics',
    dmCallable: false,
    signals: [],
    tags: []
  }

  const inputs: StoryboardInputParam[] = []
  const nodes: (StoryNode & { explicitPos?: boolean })[] = []
  const nodeById = new Map<string, StoryNode & { explicitPos?: boolean }>()
  const edges: StoryEdge[] = []

  const parsedProperties: unknown[] = []

  type Section = 'none' | 'meta' | 'inputs' | 'properties' | 'nodes' | 'edges'
  let section: Section = 'none'
  let edgeSeq = 1

  for (let i = 0; i < lines.length; i++) {
    const lineNo = lineOffset + i + 1
    const clean = stripComment(lines[i]).trim()
    if (!clean) continue

    if (clean.startsWith('[') && clean.endsWith(']')) {
      const name = clean.slice(1, -1).trim().toLowerCase()
      if (name === 'meta' || name === 'inputs' || name === 'properties' || name === 'nodes' || name === 'edges') {
        section = name
      } else {
        errors.push({ line: lineNo, severity: 'error', message: `Unknown section [${name}] in .logicrecipe` })
        section = 'none'
      }
      continue
    }

    if (section === 'meta') {
      const eq = clean.indexOf('=')
      if (eq <= 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "key = value" in [meta]` })
        continue
      }
      const key = clean.slice(0, eq).trim()
      if (FORBIDDEN_KEYS.has(key)) {
        errors.push({ line: lineNo, severity: 'error', message: `Forbidden key "${key}" in [meta]` })
        continue
      }
      const val = unquoteMetaValue(clean.slice(eq + 1))
      if (key === 'id' && val) meta.id = val
      else if (key === 'name' && val) meta.name = val
      else if (key === 'description') meta.description = val
      else if (key === 'category') {
        if (VALID_CATEGORIES.has(val)) meta.category = val as LogicRecipeCategory
        else warnings.push({ line: lineNo, severity: 'warning', message: `Unknown category "${val}"` })
      } else if (key === 'dmCallable') {
        meta.dmCallable = val === 'true' || val === '1'
      } else if (key === 'signals') {
        meta.signals = val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      } else if (key === 'tags') {
        meta.tags = parseTagList(val)
      } else if (key === 'entry' && val) {
        meta.entry = val
      } else if (key === 'order') {
        const n = Number(val)
        if (Number.isFinite(n)) meta.order = n
      } else {
        warnings.push({ line: lineNo, severity: 'warning', message: `Unknown [meta] key "${key}"` })
      }
      continue
    }

    if (section === 'inputs') {
      const tokens = tokenizeArgs(clean)
      if (tokens.length === 0) continue
      const key = tokens[0]
      if (FORBIDDEN_KEYS.has(key)) {
        errors.push({ line: lineNo, severity: 'error', message: `Forbidden input key "${key}"` })
        continue
      }
      let kind: StoryboardInputParamKind = 'text'
      let label = key
      let defaultValue: string | undefined
      for (let t = 1; t < tokens.length; t++) {
        const kv = splitKeyValue(tokens[t])
        if (!kv) {
          warnings.push({ line: lineNo, severity: 'warning', message: `Ignoring unexpected token "${tokens[t]}" in [inputs]` })
          continue
        }
        if (kv.forbidden) {
          errors.push({ line: lineNo, severity: 'error', message: `Forbidden key "${kv.key}" in [inputs]` })
          continue
        }
        if (kv.key === 'kind') {
          if (VALID_INPUT_KINDS.has(kv.value)) kind = kv.value as StoryboardInputParamKind
          else warnings.push({ line: lineNo, severity: 'warning', message: `Unknown input kind "${kv.value}"` })
        } else if (kv.key === 'label') {
          label = kv.value
        } else if (kv.key === 'default') {
          defaultValue = kv.value
        }
      }
      inputs.push({ key, label, kind, ...(defaultValue !== undefined ? { defaultValue } : {}) })
      continue
    }

    if (section === 'properties') {
      try {
        parsedProperties.push(parseGraphProperty(clean))
      } catch (err) {
        errors.push({ line: lineNo, severity: 'error', message: err instanceof Error ? err.message : 'Invalid property.' })
      }
      continue
    }

    if (section === 'nodes') {
      const colon = clean.indexOf(':')
      if (colon <= 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "id: kind ..." in [nodes]` })
        continue
      }
      const id = clean.slice(0, colon).trim()
      if (!id || FORBIDDEN_KEYS.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Invalid or forbidden node id "${id}"` })
        continue
      }
      if (nodeById.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Duplicate node id "${id}"`, nodeId: id })
        continue
      }

      const rest = clean.slice(colon + 1).trim()
      const tokens = tokenizeArgs(rest)
      if (tokens.length === 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Node "${id}" is missing its kind`, nodeId: id })
        continue
      }

      const kind = tokens[0] as StoryNodeKind
      let title: string = kind
      let argStart = 1
      if (tokens.length > 1 && !tokens[1].includes('=')) {
        title = tokens[1]
        argStart = 2
      }

      const data: StoryNodeData = {}
      let x = 0
      let y = 0
      let explicitPos = false

      for (let t = argStart; t < tokens.length; t++) {
        const kv = splitKeyValue(tokens[t])
        if (!kv) {
          warnings.push({ line: lineNo, severity: 'warning', message: `Ignoring unexpected token "${tokens[t]}" on node "${id}"`, nodeId: id })
          continue
        }
        if (kv.forbidden) {
          errors.push({ line: lineNo, severity: 'error', message: `Forbidden property "${kv.key}" on node "${id}"`, nodeId: id })
          continue
        }
        if (kv.key === 'at') {
          const parts = kv.value.split(',')
          const px = Number(parts[0])
          const py = Number(parts[1])
          if (parts.length === 2 && Number.isFinite(px) && Number.isFinite(py)) {
            x = px
            y = py
            explicitPos = true
          } else {
            warnings.push({ line: lineNo, severity: 'warning', message: `Invalid coordinates at=${kv.value} on node "${id}"`, nodeId: id })
          }
          continue
        }
        const key = kv.key === 'property' ? PROPERTY_PARAM : kv.key.startsWith('in:') ? `inline:${kv.key.slice(3)}` : kv.key
        ;(data as Record<string, unknown>)[key] = parseScalar(kv.value)
      }

      const node: StoryNode & { explicitPos?: boolean } = { id, kind, title, x, y, data, explicitPos }
      nodes.push(node)
      nodeById.set(id, node)
      continue
    }

    if (section === 'edges') {
      const arrowIdx = clean.indexOf('->')
      if (arrowIdx <= 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "from[.outPort] -> to[.inPort]" in [edges]` })
        continue
      }
      const left = clean.slice(0, arrowIdx).trim()
      const rightTokens = tokenizeArgs(clean.slice(arrowIdx + 2).trim())
      if (rightTokens.length === 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Edge target is missing` })
        continue
      }

      const leftDot = left.indexOf('.')
      const fromNodeId = leftDot > 0 ? left.slice(0, leftDot).trim() : left
      const fromPort = leftDot > 0 ? left.slice(leftDot + 1).trim() : 'next'

      const rightRef = rightTokens[0]
      const rightDot = rightRef.indexOf('.')
      const toNodeId = rightDot > 0 ? rightRef.slice(0, rightDot).trim() : rightRef
      const toPort = rightDot > 0 ? rightRef.slice(rightDot + 1).trim() : undefined
      const label = rightTokens[1]

      if (!nodeById.has(fromNodeId)) {
        errors.push({ line: lineNo, severity: 'error', message: `Edge references unknown source node "${fromNodeId}"` })
        continue
      }
      if (!nodeById.has(toNodeId)) {
        errors.push({ line: lineNo, severity: 'error', message: `Edge references unknown target node "${toNodeId}"` })
        continue
      }

      edges.push({
        id: `e${edgeSeq++}`,
        fromNodeId,
        fromPort: fromPort || 'next',
        toNodeId,
        ...(toPort && toPort !== 'in' ? { toPort } : {}),
        ...(label ? { label } : {})
      })
      continue
    }

    errors.push({ line: lineNo, severity: 'error', message: `Content outside any [section] in .logicrecipe` })
  }

  if (nodes.length === 0) {
    errors.push({ line: 1, severity: 'error', message: `.logicrecipe must define at least one node in [nodes]` })
  }

  if (meta.entry && !nodeById.has(meta.entry)) {
    errors.push({ line: 1, severity: 'error', message: `Entry node "${meta.entry}" does not exist in [nodes]` })
  }

  if (errors.length > 0) {
    return { recipe: null, errors, warnings }
  }

  autoLayoutLayered(
    nodes,
    edges.map((e) => ({ from: e.fromNodeId, to: e.toNodeId })),
    { startX: 80, startY: 80, colGap: 460, rowGap: 280 }
  )

  const finalNodes: StoryNode[] = nodes.map(({ explicitPos: _ep, ...n }) => n)
  const entryNodeId = meta.entry ?? finalNodes[0].id
  const properties = cleanGraphProperties(parsedProperties)

  const board: Storyboard = {
    id: meta.id,
    worldId: '',
    boardKind: 'logic',
    ...(meta.dmCallable ? { dmCallable: true } : {}),
    title: meta.name,
    description: meta.description,
    ...(meta.tags.length > 0 ? { tags: meta.tags } : {}),
    presentation: 'inline',
    ...(inputs.length > 0 ? { inputs } : {}),
    ...(properties.length > 0 ? { properties } : {}),
    trigger: {
      on: 'manual',
      once: false,
      ...(meta.signals.length > 0 ? { signals: meta.signals } : {})
    },
    entryNodeId,
    nodes: finalNodes,
    edges,
    updatedAt: 0
  }

  return { recipe: { meta, board }, errors, warnings }
}

/**
 * Formats a Logic Board (`boardKind: 'logic'`) into compact, multi-port-ready `.logicrecipe` text.
 */
export function formatLogicRecipe(board: Storyboard, opts?: FormatLogicRecipeOptions): string {
  const out: string[] = []
  const id = opts?.meta?.id ?? board.id
  const name = opts?.meta?.name ?? board.title
  const description = opts?.meta?.description ?? board.description ?? ''
  const category = opts?.meta?.category ?? 'mechanics'
  const dmCallable = opts?.meta?.dmCallable ?? Boolean(board.dmCallable)
  const signals = opts?.meta?.signals ?? board.trigger?.signals ?? []
  const tags = cleanTagList(opts?.meta?.tags ?? board.tags)
  const order = opts?.meta?.order

  out.push('[meta]')
  out.push(`id = ${quoteIfNeeded(id)}`)
  out.push(`name = ${quoteString(name)}`)
  out.push(`category = ${category}`)
  if (dmCallable) out.push(`dmCallable = true`)
  if (signals.length > 0) out.push(`signals = ${quoteIfNeeded(signals.join(', '))}`)
  if (tags.length > 0) out.push(`tags = ${quoteIfNeeded(formatTagList(tags))}`)
  if (board.entryNodeId && board.nodes[0] && board.entryNodeId !== board.nodes[0].id) {
    out.push(`entry = ${quoteIfNeeded(board.entryNodeId)}`)
  }
  if (description) out.push(`description = ${quoteString(description)}`)
  if (order !== undefined) out.push(`order = ${order}`)

  if (board.inputs && board.inputs.length > 0) {
    out.push('')
    out.push('[inputs]')
    for (const inp of board.inputs) {
      const parts = [inp.key, `kind=${inp.kind}`]
      if (inp.label && inp.label !== inp.key) parts.push(`label=${quoteString(inp.label)}`)
      if (inp.defaultValue !== undefined && inp.defaultValue !== '') {
        parts.push(`default=${quoteString(inp.defaultValue)}`)
      }
      out.push(parts.join(' '))
    }
  }

  if (board.properties?.length) out.push('', '[properties]', ...board.properties.map(formatGraphProperty))

  out.push('')
  out.push('[nodes]')
  for (const node of board.nodes) {
    const parts: string[] = [`${node.id}: ${node.kind} ${quoteString(node.title)}`]
    if (opts?.includePositions) {
      parts.push(`at=${Math.round(node.x)},${Math.round(node.y)}`)
    }
    const data = (node.data ?? {}) as Record<string, unknown>
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue
      const formatted = formatScalar(v)
      const outKey = k === PROPERTY_PARAM ? 'property' : k.startsWith('inline:') ? `in:${k.slice(7)}` : k
      if (formatted !== null) parts.push(`${outKey}=${formatted}`)
    }
    out.push(parts.join(' '))
  }

  if (board.edges.length > 0) {
    out.push('')
    out.push('[edges]')
    for (const edge of board.edges) {
      const from = edge.fromPort && edge.fromPort !== 'next'
        ? `${edge.fromNodeId}.${edge.fromPort}`
        : edge.fromNodeId
      const to = edge.toPort && edge.toPort !== 'in'
        ? `${edge.toNodeId}.${edge.toPort}`
        : edge.toNodeId
      const suffix = edge.label ? ` ${quoteString(edge.label)}` : ''
      out.push(`${from} -> ${to}${suffix}`)
    }
  }

  return out.join('\n') + '\n'
}
