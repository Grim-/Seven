import { foreignTexts } from './agent'
import type { StageProp } from './stageElements'
import type { StoryNode, Storyboard } from './types'
import { interpolateStoryVars, resolveVarOps } from './vars'

export type StoryRunVars = Record<string, string | number | boolean>

/** One variable a picked output writes. */
export interface StoryOutputWrite {
  key: string
  value: string
}

/** What a single output of a node sends when it fires, and which variable it lands in. */
export interface StoryOutputSpec {
  /** Raw value (text, `@kind:id`, or `{{var}}`), before interpolation. */
  value: string
  /** The output's own variable, if it names one. */
  outVar?: string
}

/** Strips `:pass` / `:fail` off a rolled output port. */
function baseId(rest: string): string {
  return rest.replace(/:(pass|fail)$/, '')
}

function allProps(node: StoryNode): StageProp[] {
  return [...(node.data.props ?? []), ...(node.data.lines ?? []).flatMap((l) => l.props ?? [])]
}

/** The data an output port of `node` carries: the picked choice, clicked prop, or selected option. */
export function storyOutputForPort(node: StoryNode, port: string): StoryOutputSpec | null {
  if (port.startsWith('choice:')) {
    const id = baseId(port.slice('choice:'.length))
    const c = node.data.choices?.find((x) => x.id === id)
    return c ? { value: c.outValue?.trim() || c.label, ...(c.outVar ? { outVar: c.outVar } : {}) } : null
  }
  if (port.startsWith('prop:')) {
    const id = baseId(port.slice('prop:'.length))
    const p = allProps(node).find((x) => x.id === id)
    if (!p) return null
    const inter = p.interaction
    return {
      value: inter?.outValue?.trim() || p.label?.trim() || inter?.hoverCaption?.trim() || p.text?.trim() || p.id,
      ...(inter?.outVar ? { outVar: inter.outVar } : {})
    }
  }
  if (port.startsWith('pick:')) {
    const id = port.slice('pick:'.length)
    const o = node.data.selectOptions?.find((x) => x.id === id)
    if (o) return { value: o.value?.trim() || o.label }
    // An entry from the gallery's generated Kind list answers with its own link: `pick:@kind:id`.
    return id.startsWith('@') ? { value: id } : null
  }
  return null
}

/** The variables written when `node` is left through `port`: the output's own variable and the node's picked-choice variable. */
export function portOutputWrites(node: StoryNode, port: string, vars: StoryRunVars): StoryOutputWrite[] {
  const spec = storyOutputForPort(node, port)
  if (!spec) return []
  const value = interpolateStoryVars(spec.value, vars)
  const keys = [spec.outVar?.trim(), node.data.choiceVar?.trim()].filter((k): k is string => Boolean(k))
  return [...new Set(keys)].map((key) => ({ key, value }))
}

/** One node that writes a variable, and how. */
export interface StoryVarSetter {
  nodeId: string
  nodeTitle: string
  via: string
}

export interface StoryVarUse {
  name: string
  setters: StoryVarSetter[]
  readers: { nodeId: string; nodeTitle: string }[]
  /** Declared as a board input. */
  input?: boolean
}

const TEMPLATE_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g

/** Every variable on a board: who sets it (node + output) and who reads it as `{{var}}` or a flag. */
export function collectStoryboardVariables(board: Storyboard): StoryVarUse[] {
  const byName = new Map<string, StoryVarUse>()
  const use = (name: string): StoryVarUse | null => {
    const k = name.trim()
    if (!k) return null
    let u = byName.get(k)
    if (!u) {
      u = { name: k, setters: [], readers: [] }
      byName.set(k, u)
    }
    return u
  }
  const set = (name: string | undefined, node: StoryNode, via: string) => {
    if (!name) return
    use(name)?.setters.push({ nodeId: node.id, nodeTitle: node.title, via })
  }
  const read = (name: string | undefined, node: StoryNode) => {
    if (!name) return
    const u = use(name)
    if (u && !u.readers.some((r) => r.nodeId === node.id)) u.readers.push({ nodeId: node.id, nodeTitle: node.title })
  }

  for (const p of board.inputs ?? []) {
    const u = use(p.key)
    if (u) u.input = true
  }

  for (const n of board.nodes) {
    const foreign = foreignTexts(n)
    if (foreign) {
      for (const text of [n.title, ...foreign]) for (const m of text.matchAll(TEMPLATE_RE)) read(m[1], n)
      continue
    }
    const d = n.data
    if (n.kind === 'set_var') for (const op of resolveVarOps(d)) set(op.varName, n, `Set Variables (${op.varOp})`)
    if (n.kind === 'player_input') set(d.varName, n, 'Player input')
    if (n.kind === 'card_draw') set(d.varName, n, 'Drawn card')
    if ((n.kind === 'scene_line' && d.allowDmImprov) || (n.kind === 'story_scroll' && d.allowDmImprov !== false)) {
      set(d.varName?.trim() || 'own_words', n, 'Custom response')
    }
    if ((n.kind === 'character_setup' || n.kind === 'character_creator') && d.assignTarget === 'variable') {
      const vk = d.targetVarName?.trim() || 'chosen_character'
      set(vk, n, 'Chosen character')
      set(`${vk}.name`, n, 'Chosen character name')
      set(`${vk}.sheet`, n, 'Chosen character sheet')
    }
    if (n.kind === 'agent_turn') {
      set(d.outputVar?.trim() || 'agent_reply', n, 'Agent reply')
      set(d.outputSheetVar?.trim() || 'created_sheet', n, 'Agent-created sheet')
      for (const f of d.wantFields ?? []) set(f.key, n, `Agent field "${f.label || f.key}"`)
    }
    if (n.kind === 'once') set(d.onceKey, n, 'Once key')
    if (n.kind === 'unlock_knowledge' && d.knowledgeKey?.trim()) set(`knowledge_${d.knowledgeKey.trim()}`, n, 'Knowledge unlocked')
    if (d.choiceVar) set(d.choiceVar, n, n.kind === 'option_select' ? 'Gallery pick' : 'Picked choice')
    for (const c of d.choices ?? []) set(c.outVar, n, `Choice "${c.label}"`)
    for (const p of allProps(n)) {
      if (p.interaction?.mode === 'branch') set(p.interaction.outVar, n, `Clickable "${p.label || p.id}"`)
    }

    const json = JSON.stringify(d)
    for (const m of json.matchAll(TEMPLATE_RE)) read(m[1], n)
    for (const m of n.title.matchAll(TEMPLATE_RE)) read(m[1], n)
    read(d.flag?.trim(), n)
    read(d.whileFlag?.trim(), n)
    for (const r of d.rules ?? []) read(r.flag.trim(), n)
    for (const c of d.choices ?? []) read(c.requireFlag?.trim(), n)
    for (const p of allProps(n)) {
      read(p.requireFlag?.trim(), n)
      read(p.hiddenIfFlag?.trim(), n)
    }
  }

  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}
