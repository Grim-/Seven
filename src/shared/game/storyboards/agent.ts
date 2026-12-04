import { STORY_NODE_BY_KIND } from './catalog'
import type { StoryEdge, StoryNode, Storyboard } from './types'
import { resolveNarrationBeats, resolveSceneLines, resolveVarOps } from './vars'

/**
 * Extracts all variables/flags read or written by a Storyboard graph so agents & editors
 * can see every input and output variable at a glance.
 */
export function extractStoryboardVars(board: Storyboard): { reads: string[]; writes: string[] } {
  const reads = new Set<string>()
  const writes = new Set<string>()
  const scanTemplate = (text?: string) => {
    if (!text) return
    const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      if (m[1]) reads.add(m[1])
    }
  }

  for (const n of board.nodes) {
    const d = n.data
    scanTemplate(n.title)
    scanTemplate(d.text)
    scanTemplate(d.caption)
    scanTemplate(d.subtitle)
    scanTemplate(d.openingPrompt)
    scanTemplate(d.directorNote)
    scanTemplate(d.boardMessage)
    for (const b of d.beats ?? []) scanTemplate(b.text)
    for (const l of d.lines ?? []) {
      scanTemplate(l.speakerName)
      scanTemplate(l.text)
    }
    for (const c of d.choices ?? []) {
      scanTemplate(c.label)
      scanTemplate(c.outcomeText)
      if (c.requireFlag) reads.add(c.requireFlag)
    }
    if (d.flag?.trim()) reads.add(d.flag.trim())
    if (d.whileFlag?.trim()) reads.add(d.whileFlag.trim())
    for (const r of d.rules ?? []) {
      if (r.flag.trim()) reads.add(r.flag.trim())
    }
    if (n.kind === 'player_input' || n.kind === 'card_draw') {
      if (d.varName?.trim()) writes.add(d.varName.trim())
    }
    if (n.kind === 'set_var') {
      for (const op of resolveVarOps(d)) {
        if (op.varName.trim()) writes.add(op.varName.trim())
        scanTemplate(op.varValue)
      }
    }
    if (n.kind === 'once' && d.onceKey?.trim()) writes.add(d.onceKey.trim())
    if (n.kind === 'unlock_knowledge' && d.knowledgeKey?.trim()) writes.add(`knowledge_${d.knowledgeKey.trim()}`)
  }

  return { reads: [...reads].sort(), writes: [...writes].sort() }
}

/**
 * Produces a rich, self-describing agent specification for any `@storyboard:<id>` entry:
 * purpose, presentation, tags, input/output variables, full edge-connected graph walkthrough,
 * and invocation instructions (`run_storyboard`).
 */
export function describeStoryboardForAgent(board: Storyboard): string {
  const { reads, writes } = extractStoryboardVars(board)
  const nodeById = new Map(board.nodes.map((n) => [n.id, n]))
  const edgesByFrom = new Map<string, StoryEdge[]>()
  for (const e of board.edges) {
    const list = edgesByFrom.get(e.fromNodeId) ?? []
    list.push(e)
    edgesByFrom.set(e.fromNodeId, list)
  }

  const lines: string[] = [`# Storyboard: ${board.title} (\`@storyboard:${board.id}\`)`]
  lines.push(
    board.description?.trim()
      ? `**Purpose:** ${board.description.trim()}`
      : '**Purpose:** Interactive branching storyboard graph (no author description provided yet).'
  )
  const metaBits = [
    `Presentation: ${board.presentation === 'inline' ? 'Inline Chat Card' : 'Illustrated Stage'}`,
    `Nodes: ${board.nodes.length}`,
    ...(board.tags?.length ? [`Tags: ${board.tags.map((tg) => `#${tg}`).join(' ')}`] : [])
  ]
  lines.push(metaBits.join(' · '))

  if (reads.length || writes.length) {
    lines.push('')
    lines.push('## Variables')
    if (reads.length) lines.push(`- **Inputs / Read:** ${reads.map((v) => `\`{{${v}}}\``).join(', ')}`)
    if (writes.length) lines.push(`- **Outputs / Written:** ${writes.map((v) => `\`{{${v}}}\``).join(', ')}`)
  }

  lines.push('')
  lines.push('## Graph Flow')
  const visited = new Set<string>()
  const ordered: StoryNode[] = []
  const queue: string[] = []
  if (board.entryNodeId && nodeById.has(board.entryNodeId)) queue.push(board.entryNodeId)
  while (queue.length) {
    const id = queue.shift()!
    if (visited.has(id)) continue
    visited.add(id)
    const node = nodeById.get(id)
    if (!node) continue
    ordered.push(node)
    for (const e of edgesByFrom.get(id) ?? []) {
      if (!visited.has(e.toNodeId)) queue.push(e.toNodeId)
    }
  }
  for (const n of board.nodes) {
    if (!visited.has(n.id)) ordered.push(n)
  }

  for (const n of ordered) {
    const meta = STORY_NODE_BY_KIND[n.kind]
    const entryTag = n.id === board.entryNodeId ? ' ★ENTRY' : ''
    const d = n.data
    let detail = ''
    if (n.kind === 'scene_line') {
      const script = resolveSceneLines(d)
      detail = `${script.length} dialogue line(s): ${script.slice(0, 2).map((l) => `${l.speakerName || 'Speaker'}: "${l.text.slice(0, 60)}"`).join(' / ')}`
    } else if (n.kind === 'narration') {
      const beats = resolveNarrationBeats(d)
      detail = `${beats.length} beat(s): "${(beats[0]?.text ?? '').slice(0, 100)}"`
    } else if (n.kind === 'story_scroll') {
      const ch = (d.choices ?? []).map((c) => `${c.label}${c.checkId ? ` (${c.checkId} DC ${c.dc ?? 12})` : ''}`).join(' | ')
      detail = `"${(d.text || '').slice(0, 90)}" · Choices: ${ch || 'Continue'}`
    } else if (n.kind === 'skill_check') {
      detail = `Roll ${d.checkId || 'd20'} vs DC ${d.dc ?? 12}`
    } else if (n.kind === 'player_input') {
      detail = `Ask (${d.inputMode ?? 'choices'}) → \`${d.varName || 'answer'}\`: "${(d.text || '').slice(0, 80)}"`
    } else if (n.kind === 'set_var') {
      detail = resolveVarOps(d).map((o) => `${o.varName} ${o.varOp} ${o.varValue}`).join(', ')
    } else if (n.kind === 'sub_storyboard') {
      const argPairs = Object.entries(d.subInputs ?? {}).map(([k, v]) => `${k}=${v}`)
      const overrideCount = Object.values(d.nodeOverrides ?? {}).reduce((s, obj) => s + Object.keys(obj).length, 0)
      detail = `Calls sub-graph \`@storyboard:${d.storyboardId || '?'}\`${argPairs.length ? ` (${argPairs.join(', ')})` : ''}${overrideCount ? ` + ${overrideCount} field override(s)` : ''}`
    } else if (n.kind === 'chat_handoff') {
      detail = d.openingPrompt ? `Returns directive: "${d.openingPrompt.slice(0, 100)}"` : 'Returns Chronicle & vars to caller'
    } else if (d.text || d.caption) {
      detail = `"${(d.text || d.caption || '').slice(0, 90)}"`
    }

    const outs = (edgesByFrom.get(n.id) ?? []).map((e) => {
      const tgt = nodeById.get(e.toNodeId)
      return `[${e.fromPort}] → ${tgt ? tgt.title : e.toNodeId}`
    })
    lines.push(`- **${n.title}** \`[${meta.badge}]\`${entryTag}${detail ? ` — ${detail}` : ''}${outs.length ? `  \n  ↳ ${outs.join(' · ')}` : ''}`)
  }

  lines.push('')
  const allInputKeys = [...new Set([...(board.inputs ?? []).map((p) => p.key), ...reads])]
  lines.push(
    `> **How to run:** Call \`run_storyboard\` with \`storyboard: "${board.id}"\`${allInputKeys.length ? ` (optional initial \`vars\`: ${allInputKeys.slice(0, 6).join(', ')})` : ''} to run this interactively for the user and receive back their Chronicle, choices, rolls, and resulting variables.`
  )
  return lines.join('\n')
}
