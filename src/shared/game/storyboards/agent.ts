import { tagLine } from '../../tags'
import { referencesIn } from '../../text'
import { isMissingNode, resolveStoryNodeMeta, STORY_NODE_BY_KIND } from './catalog'
import { storyboardEntryNodeId } from './ports'
import type { StoryEdge, StoryNode, Storyboard } from './types'
import { resolveSceneLines, resolveVarOps } from './vars'

/** The texts set on a node that is not one of Seven's own (a Module's, or one that is missing), whose settings may be of any shape; null for Seven's own. */
export const foreignTexts = (node: StoryNode): string[] | null =>
  STORY_NODE_BY_KIND[node.kind] ? null : Object.values(node.data as Record<string, unknown>).filter((v): v is string => typeof v === 'string')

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
    const foreign = foreignTexts(n)
    if (foreign) {
      foreign.forEach(scanTemplate)
      continue
    }
    scanTemplate(d.text)
    scanTemplate(d.caption)
    scanTemplate(d.subtitle)
    scanTemplate(d.openingPrompt)
    scanTemplate(d.directorNote)
    scanTemplate(d.boardMessage)
    scanTemplate(d.passNote)
    scanTemplate(d.failNote)
    for (const l of d.lines ?? []) {
      scanTemplate(l.speakerName)
      scanTemplate(l.text)
      for (const p of l.props ?? []) {
        scanTemplate(p.text)
        scanTemplate(p.interaction?.hoverCaption)
        scanTemplate(p.interaction?.actionText)
        if (p.requireFlag) reads.add(p.requireFlag)
        if (p.hiddenIfFlag) reads.add(p.hiddenIfFlag)
      }
    }
    for (const p of d.props ?? []) {
      scanTemplate(p.text)
      scanTemplate(p.interaction?.hoverCaption)
      scanTemplate(p.interaction?.actionText)
      if (p.requireFlag) reads.add(p.requireFlag)
      if (p.hiddenIfFlag) reads.add(p.hiddenIfFlag)
    }
    for (const c of d.choices ?? []) {
      scanTemplate(c.label)
      scanTemplate(c.outcomeText)
      scanTemplate(c.failOutcomeText)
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
    if ((n.kind === 'scene_line' && d.allowDmImprov) || (n.kind === 'story_scroll' && d.allowDmImprov !== false)) {
      writes.add(d.varName?.trim() || 'own_words')
    }
    if (n.kind === 'set_var') {
      for (const op of resolveVarOps(d)) {
        if (op.varName.trim()) writes.add(op.varName.trim())
        scanTemplate(op.varValue)
      }
    }
    if (d.choiceVar?.trim()) writes.add(d.choiceVar.trim())
    for (const c of d.choices ?? []) if (c.outVar?.trim()) writes.add(c.outVar.trim())
    for (const p of d.props ?? []) if (p.interaction?.outVar?.trim()) writes.add(p.interaction.outVar.trim())
    scanTemplate(d.agentPrompt)
    scanTemplate(d.openingMessage)
    if (n.kind === 'once' && d.onceKey?.trim()) writes.add(d.onceKey.trim())
    if (n.kind === 'unlock_knowledge' && d.knowledgeKey?.trim()) writes.add(`knowledge_${d.knowledgeKey.trim()}`)
  }

  return { reads: [...reads].sort(), writes: [...writes].sort() }
}

/**
 * Extracts canonical Seven entity links (`@sheet:...`, `@place:...`, `@region:...`,
 * `@item:...`, `@faction:...`, `@monster:...`, `@world:...`) referenced anywhere in a Storyboard.
 */
export function extractStoryboardEntityRefs(board: Storyboard): string[] {
  const refs = new Set<string>()
  const addTyped = (kind: string, id?: string) => {
    const clean = id?.trim()
    if (!clean || clean.startsWith('{{')) return
    if (clean.startsWith('@')) {
      if (clean.includes(':')) refs.add(clean)
      return
    }
    refs.add(`@${kind}:${clean}`)
  }
  const scanText = (text?: string) => {
    if (!text) return
    for (const r of referencesIn(text)) refs.add(`@${r.kind}:${r.ref}`)
  }

  if (board.targetWorldId) addTyped('world', board.targetWorldId)
  scanText(board.description)

  for (const n of board.nodes) {
    const d = n.data
    const foreign = foreignTexts(n)
    if (foreign) {
      foreign.forEach(scanText)
      continue
    }
    addTyped('sheet', d.speakerSheet)
    addTyped('sheet', d.speakerRef)
    addTyped('sheet', d.actorRef)
    addTyped('place', d.placeKey)
    addTyped('region', d.regionKey)
    addTyped('item', d.itemId)
    addTyped('faction', d.factionId)
    addTyped('monster', d.monsterId)
    addTyped('world', d.targetWorldId)
    for (const s of d.presetSheets ?? []) addTyped('sheet', s)
    for (const c of d.cast ?? []) addTyped('sheet', c.sheetId)
    for (const l of d.lines ?? []) {
      addTyped('sheet', l.speakerSheet)
      scanText(l.text)
    }
    for (const m of d.mutations ?? []) {
      if ('npcId' in m && m.npcId) addTyped('sheet', m.npcId)
      if ('placeKey' in m && m.placeKey) addTyped('place', m.placeKey)
      if ('regionKey' in m && m.regionKey) addTyped('region', m.regionKey)
      if ('factionId' in m && m.factionId) addTyped('faction', m.factionId)
      if ('itemId' in m && m.itemId) addTyped('item', m.itemId)
    }
    for (const r of d.attachRefs ?? []) {
      if (r.trim().startsWith('@')) refs.add(r.trim())
    }
    scanText(d.text)
    scanText(d.caption)
    scanText(d.openingPrompt)
    scanText(d.directorNote)
    scanText(d.boardMessage)
  }

  return [...refs].sort()
}

/**
 * Produces a rich, self-describing agent specification for any `@storyboard:<id>` entry:
 * purpose, presentation, tags, input/output variables, full edge-connected graph walkthrough,
 * and invocation instructions (`run_storyboard`).
 */
export function describeStoryboardForAgent(board: Storyboard): string {
  const { reads, writes } = extractStoryboardVars(board)
  const entityRefs = extractStoryboardEntityRefs(board)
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
    ...(board.tags?.length ? [tagLine(board.tags)] : [])
  ]
  lines.push(metaBits.join(' · '))

  if (reads.length || writes.length) {
    lines.push('')
    lines.push('## Variables')
    if (reads.length) lines.push(`- **Inputs / Read:** ${reads.map((v) => `\`{{${v}}}\``).join(', ')}`)
    if (writes.length) lines.push(`- **Outputs / Written:** ${writes.map((v) => `\`{{${v}}}\``).join(', ')}`)
  }

  if (entityRefs.length) {
    lines.push('')
    lines.push('## Referenced Entities')
    lines.push(entityRefs.join(' · '))
  }

  lines.push('')
  lines.push('## Graph Flow')
  const visited = new Set<string>()
  const ordered: StoryNode[] = []
  const queue: string[] = []
  const entryId = storyboardEntryNodeId(board)
  if (entryId && nodeById.has(entryId)) queue.push(entryId)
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
    const badge = resolveStoryNodeMeta(n.kind)?.badge ?? (isMissingNode(n.kind) ? `MISSING ${n.kind}` : n.kind)
    const entryTag = n.id === entryId ? ' ★ENTRY' : ''
    const d = n.data
    let detail = ''
    if (n.kind === 'scene_line') {
      const script = resolveSceneLines(d)
      detail = `${script.length} dialogue line(s): ${script.slice(0, 2).map((l) => `${l.speakerName || 'Speaker'}: "${l.text.slice(0, 60)}"`).join(' / ')}`
    } else if (n.kind === 'story_scroll') {
      const ch = (d.choices ?? [])
        .map((c) => {
          const roll = c.checkId
            ? ` (${c.checkId} DC ${c.dc ?? 12})`
            : c.chancePercent
              ? ` (${c.chancePercent}% chance)`
              : ''
          return `${c.label}${roll}`
        })
        .join(' | ')
      detail = `"${(d.text || '').slice(0, 90)}" · Choices: ${ch || 'Continue'}`
    } else if (n.kind === 'skill_check') {
      const target =
        d.againstMode === 'creature' && d.creatureId
          ? `vs ${d.creatureId}${d.creatureCheckId ? ` (${d.creatureCheckId})` : ''}`
          : `vs DC ${d.dc ?? 12}`
      detail = `Roll ${d.checkId || 'd20'} ${target}`
    } else if (n.kind === 'open_shop') {
      const stockInfo = d.shopTableId ? `table ${d.shopTableId}` : `${(d.shopStock ?? []).length} item(s)`
      detail = `Open shop (${stockInfo}, buy ×${d.buyRate ?? 1}, sell ×${d.sellRate ?? 0.5})`
    } else if (n.kind === 'travel_map') {
      const dest = [d.targetWorldId ? `world ${d.targetWorldId}` : '', d.mapId ? `map ${d.mapId}` : '', d.placeKey ? `place ${d.placeKey}` : '']
        .filter(Boolean)
        .join(' / ')
      detail = `Travel to ${dest || 'destination'}`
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
    } else if ((d.text || d.caption) && typeof (d.text || d.caption) === 'string') {
      detail = `"${(d.text || d.caption || '').slice(0, 90)}"`
    }

    const outs = (edgesByFrom.get(n.id) ?? []).map((e) => {
      const tgt = nodeById.get(e.toNodeId)
      return `[${e.fromPort}] → ${tgt ? tgt.title : e.toNodeId}`
    })
    lines.push(`- **${n.title}** \`[${badge}]\`${entryTag}${detail ? ` — ${detail}` : ''}${outs.length ? `  \n  ↳ ${outs.join(' · ')}` : ''}`)
  }

  lines.push('')
  const allInputKeys = [...new Set([...(board.inputs ?? []).map((p) => p.key), ...reads])]
  lines.push(
    `> **How to run:** Call \`run_storyboard\` with \`storyboard: "${board.id}"\`${allInputKeys.length ? ` (optional initial \`vars\`: ${allInputKeys.slice(0, 6).join(', ')})` : ''} to run this interactively for the user and receive back their Chronicle, choices, rolls, and resulting variables.`
  )
  return lines.join('\n')
}
