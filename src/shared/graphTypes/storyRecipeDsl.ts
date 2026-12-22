import type {
  StageSlotSide,
  StoryDialogueLine,
  StoryEdge,
  StoryNode,
  StoryNodeData,
  StoryNodeKind,
  StoryScrollChoice,
  Storyboard,
  StoryboardInputParam,
  StoryboardInputParamKind,
  StoryboardPresentation,
  StoryboardTriggerMode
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
import { cleanTagList, formatTagList, parseTagList } from '../tags'

export interface StoryRecipeMeta {
  id: string
  name: string
  description: string
  presentation: StoryboardPresentation
  trigger: StoryboardTriggerMode
  once: boolean
  tags: string[]
  entry?: string
  order?: number
}

export interface ParsedStoryRecipe {
  meta: StoryRecipeMeta
  board: Storyboard
}

export interface StoryRecipeParseIssue {
  line: number
  severity: 'error' | 'warning'
  message: string
  nodeId?: string
}

export interface StoryRecipeParseResult {
  recipe: ParsedStoryRecipe | null
  errors: StoryRecipeParseIssue[]
  warnings: StoryRecipeParseIssue[]
}

export interface FormatStoryRecipeOptions {
  /** Include `at=x,y` coordinates (false by default for compact agent-ready text). */
  includePositions?: boolean
  meta?: Partial<StoryRecipeMeta>
}

const VALID_PRESENTATIONS = new Set<string>(['stage', 'inline'])
const VALID_TRIGGERS = new Set<string>([
  'manual',
  'new_save',
  'enter_place',
  'enter_region',
  'voyage_segment',
  'arrive',
  'on_flag'
])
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
 * Parses a `.storyrecipe` text document into a standard `Storyboard` (`boardKind: 'storyboard'`).
 * Never throws on malformed input — returns structured line-numbered `errors` and `warnings`.
 */
export function parseStoryRecipe(raw: string, fallbackId = 'story_recipe'): StoryRecipeParseResult {
  const errors: StoryRecipeParseIssue[] = []
  const warnings: StoryRecipeParseIssue[] = []

  const { text, lineOffset } = unwrapCodeFence(raw)
  const lines = text.split('\n')

  const meta: StoryRecipeMeta = {
    id: fallbackId,
    name: fallbackId,
    description: '',
    presentation: 'stage',
    trigger: 'manual',
    once: false,
    tags: []
  }

  const inputs: StoryboardInputParam[] = []
  const nodes: (StoryNode & { explicitPos?: boolean })[] = []
  const nodeById = new Map<string, StoryNode & { explicitPos?: boolean }>()
  const edges: StoryEdge[] = []

  type Section = 'none' | 'meta' | 'inputs' | 'nodes' | 'edges'
  let section: Section = 'none'
  let currentNode: (StoryNode & { explicitPos?: boolean }) | null = null
  let edgeSeq = 1

  for (let i = 0; i < lines.length; i++) {
    const lineNo = lineOffset + i + 1
    const rawLine = lines[i]
    const isIndented = /^\s+/.test(rawLine)
    const clean = stripComment(rawLine).trim()
    if (!clean) continue

    if (clean.startsWith('[') && clean.endsWith(']')) {
      const name = clean.slice(1, -1).trim().toLowerCase()
      currentNode = null
      if (name === 'meta' || name === 'inputs' || name === 'nodes' || name === 'edges') {
        section = name
      } else {
        errors.push({ line: lineNo, severity: 'error', message: `Unknown section [${name}] in .storyrecipe` })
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
      else if (key === 'presentation') {
        if (VALID_PRESENTATIONS.has(val)) meta.presentation = val as StoryboardPresentation
        else warnings.push({ line: lineNo, severity: 'warning', message: `Unknown presentation "${val}"` })
      } else if (key === 'trigger') {
        if (VALID_TRIGGERS.has(val)) meta.trigger = val as StoryboardTriggerMode
        else warnings.push({ line: lineNo, severity: 'warning', message: `Unknown trigger "${val}"` })
      } else if (key === 'once') {
        meta.once = val === 'true' || val === '1'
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

    if (section === 'nodes') {
      // Indented narrative sub-lines (`line ...` or `choice ...`) belong to the current node
      if (isIndented && currentNode) {
        const tokens = tokenizeArgs(clean)
        const subKind = tokens[0]
        if (subKind === 'line') {
          const textVal = tokens[1] ?? ''
          const linesArr: StoryDialogueLine[] = Array.isArray(currentNode.data.lines)
            ? [...currentNode.data.lines]
            : []
          const lineEntry: StoryDialogueLine = {
            id: `l_${linesArr.length + 1}`,
            text: textVal
          }
          for (let t = 2; t < tokens.length; t++) {
            const kv = splitKeyValue(tokens[t])
            if (!kv) continue
            if (kv.forbidden) {
              errors.push({ line: lineNo, severity: 'error', message: `Forbidden key "${kv.key}" on line` })
              continue
            }
            if (kv.key === 'id' && kv.value) lineEntry.id = kv.value
            else if (kv.key === 'speaker') lineEntry.speakerName = kv.value
            else if (kv.key === 'sheet') lineEntry.speakerSheet = kv.value
            else if (kv.key === 'expr') lineEntry.speakerExpression = kv.value
            else if (kv.key === 'side') lineEntry.standeeSide = kv.value as StageSlotSide
            else if (kv.key === 'beatTitle') lineEntry.beatTitle = kv.value
            else if (kv.key === 'beatStart') lineEntry.beatStart = kv.value === 'true'
          }
          linesArr.push(lineEntry)
          currentNode.data.lines = linesArr
          if (!currentNode.data.text && textVal) currentNode.data.text = textVal
          continue
        }

        if (subKind === 'choice') {
          const choiceId = tokens[1]
          const label = tokens[2] ?? choiceId ?? 'Choice'
          if (!choiceId) {
            errors.push({ line: lineNo, severity: 'error', message: `Choice sub-line requires an id and label` })
            continue
          }
          const choicesArr: StoryScrollChoice[] = Array.isArray(currentNode.data.choices)
            ? [...currentNode.data.choices]
            : []
          const choice: StoryScrollChoice = { id: choiceId, label }
          for (let t = 3; t < tokens.length; t++) {
            const kv = splitKeyValue(tokens[t])
            if (!kv) continue
            if (kv.forbidden) {
              errors.push({ line: lineNo, severity: 'error', message: `Forbidden key "${kv.key}" on choice` })
              continue
            }
            if (kv.key === 'check') choice.checkId = kv.value
            else if (kv.key === 'dc') {
              const n = Number(kv.value)
              if (Number.isFinite(n)) choice.dc = n
            } else if (kv.key === 'chance') {
              const n = Number(kv.value)
              if (Number.isFinite(n)) choice.chancePercent = n
            } else if (kv.key === 'outcome') choice.outcomeText = kv.value
            else if (kv.key === 'flag') choice.requireFlag = kv.value
          }
          choicesArr.push(choice)
          currentNode.data.choices = choicesArr
          continue
        }

        warnings.push({
          line: lineNo,
          severity: 'warning',
          message: `Unknown indented sub-directive "${subKind}" under node "${currentNode.id}"`
        })
        continue
      }

      // Node header: `id: kind "Title" key=value ...`
      const colon = clean.indexOf(':')
      if (colon <= 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "id: kind ..." in [nodes]` })
        currentNode = null
        continue
      }
      const id = clean.slice(0, colon).trim()
      if (!id || FORBIDDEN_KEYS.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Invalid or forbidden node id "${id}"` })
        currentNode = null
        continue
      }
      if (nodeById.has(id)) {
        errors.push({ line: lineNo, severity: 'error', message: `Duplicate node id "${id}"`, nodeId: id })
        currentNode = null
        continue
      }

      const rest = clean.slice(colon + 1).trim()
      const tokens = tokenizeArgs(rest)
      if (tokens.length === 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Node "${id}" is missing its kind`, nodeId: id })
        currentNode = null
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
        ;(data as Record<string, unknown>)[kv.key] = parseScalar(kv.value)
      }

      const node: StoryNode & { explicitPos?: boolean } = { id, kind, title, x, y, data, explicitPos }
      nodes.push(node)
      nodeById.set(id, node)
      currentNode = node
      continue
    }

    if (section === 'edges') {
      const arrowIdx = clean.indexOf('->')
      if (arrowIdx <= 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Expected "from[.port] -> to" in [edges]` })
        continue
      }
      const left = clean.slice(0, arrowIdx).trim()
      const rightTokens = tokenizeArgs(clean.slice(arrowIdx + 2).trim())
      if (rightTokens.length === 0) {
        errors.push({ line: lineNo, severity: 'error', message: `Edge target is missing` })
        continue
      }
      const dot = left.indexOf('.')
      const fromNodeId = dot > 0 ? left.slice(0, dot).trim() : left
      const fromPort = dot > 0 ? left.slice(dot + 1).trim() : 'next'
      const toNodeId = rightTokens[0]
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
        ...(label ? { label } : {})
      })
      continue
    }

    errors.push({ line: lineNo, severity: 'error', message: `Content outside any [section] in .storyrecipe` })
  }

  if (nodes.length === 0) {
    errors.push({ line: 1, severity: 'error', message: `.storyrecipe must define at least one node in [nodes]` })
  }

  if (meta.entry && !nodeById.has(meta.entry)) {
    errors.push({ line: 1, severity: 'error', message: `Entry node "${meta.entry}" does not exist in [nodes]` })
  }

  if (errors.length > 0) {
    return { recipe: null, errors, warnings }
  }

  autoLayoutLayered(
    nodes,
    edges.map((e) => ({ from: e.fromNodeId, to: e.toNodeId }))
  )

  const finalNodes: StoryNode[] = nodes.map(({ explicitPos: _ep, ...n }) => n)
  const entryNodeId = meta.entry ?? finalNodes[0].id

  const board: Storyboard = {
    id: meta.id,
    worldId: '',
    boardKind: 'storyboard',
    title: meta.name,
    description: meta.description,
    ...(meta.tags.length > 0 ? { tags: meta.tags } : {}),
    presentation: meta.presentation,
    ...(inputs.length > 0 ? { inputs } : {}),
    trigger: { on: meta.trigger, once: meta.trigger === 'new_save' ? true : meta.once },
    entryNodeId,
    nodes: finalNodes,
    edges,
    updatedAt: 0
  }

  return { recipe: { meta, board }, errors, warnings }
}

/**
 * Formats a `Storyboard` into compact, human- and LLM-readable `.storyrecipe` text.
 */
export function formatStoryRecipe(board: Storyboard, opts?: FormatStoryRecipeOptions): string {
  const out: string[] = []
  const id = opts?.meta?.id ?? board.id
  const name = opts?.meta?.name ?? board.title
  const description = opts?.meta?.description ?? board.description ?? ''
  const presentation = opts?.meta?.presentation ?? board.presentation ?? 'stage'
  const trigger = opts?.meta?.trigger ?? board.trigger?.on ?? 'manual'
  const once = opts?.meta?.once ?? Boolean(board.trigger?.once)
  const tags = cleanTagList(opts?.meta?.tags ?? board.tags)
  const order = opts?.meta?.order

  out.push('[meta]')
  out.push(`id = ${quoteIfNeeded(id)}`)
  out.push(`name = ${quoteString(name)}`)
  if (presentation !== 'stage') out.push(`presentation = ${presentation}`)
  if (trigger !== 'manual') out.push(`trigger = ${trigger}`)
  if (once) out.push(`once = true`)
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

  out.push('')
  out.push('[nodes]')
  for (const node of board.nodes) {
    const parts: string[] = [`${node.id}: ${node.kind} ${quoteString(node.title)}`]
    if (opts?.includePositions) {
      parts.push(`at=${Math.round(node.x)},${Math.round(node.y)}`)
    }
    const data = (node.data ?? {}) as Record<string, unknown>
    const linesArr = Array.isArray(data.lines) ? (data.lines as StoryDialogueLine[]) : null
    const choicesArr = Array.isArray(data.choices) ? (data.choices as StoryScrollChoice[]) : null

    for (const [k, v] of Object.entries(data)) {
      if (k === 'lines' && linesArr) continue
      if (k === 'choices' && choicesArr) continue
      if (v === undefined) continue
      const formatted = formatScalar(v)
      if (formatted !== null) parts.push(`${k}=${formatted}`)
    }
    out.push(parts.join(' '))

    if (linesArr) {
      for (const ln of linesArr) {
        const lParts = [`  line ${quoteString(ln.text ?? '')}`]
        if (ln.id) lParts.push(`id=${quoteIfNeeded(ln.id)}`)
        if (ln.speakerName) lParts.push(`speaker=${quoteString(ln.speakerName)}`)
        if (ln.speakerSheet) lParts.push(`sheet=${quoteIfNeeded(ln.speakerSheet)}`)
        if (ln.speakerExpression) lParts.push(`expr=${quoteIfNeeded(ln.speakerExpression)}`)
        if (ln.standeeSide) lParts.push(`side=${ln.standeeSide}`)
        if (ln.beatStart) lParts.push(`beatStart=true`)
        if (ln.beatTitle) lParts.push(`beatTitle=${quoteString(ln.beatTitle)}`)
        out.push(lParts.join(' '))
      }
    }

    if (choicesArr) {
      for (const ch of choicesArr) {
        const cParts = [`  choice ${quoteIfNeeded(ch.id)} ${quoteString(ch.label)}`]
        if (ch.checkId) cParts.push(`check=${quoteIfNeeded(ch.checkId)}`)
        if (ch.dc !== undefined) cParts.push(`dc=${ch.dc}`)
        if (ch.chancePercent !== undefined) cParts.push(`chance=${ch.chancePercent}`)
        if (ch.outcomeText) cParts.push(`outcome=${quoteString(ch.outcomeText)}`)
        if (ch.requireFlag) cParts.push(`flag=${quoteIfNeeded(ch.requireFlag)}`)
        out.push(cParts.join(' '))
      }
    }
  }

  if (board.edges.length > 0) {
    out.push('')
    out.push('[edges]')
    for (const edge of board.edges) {
      const from = edge.fromPort && edge.fromPort !== 'next'
        ? `${edge.fromNodeId}.${edge.fromPort}`
        : edge.fromNodeId
      const suffix = edge.label ? ` ${quoteString(edge.label)}` : ''
      out.push(`${from} -> ${edge.toNodeId}${suffix}`)
    }
  }

  return out.join('\n') + '\n'
}
