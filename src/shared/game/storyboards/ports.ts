import type { StoryNode, StoryPortSpec, Storyboard } from './types'

/**
 * Computes the typed output port sockets for any StoryNode.
 * Shared identically by the reusable Node Graph Editor AND the Storyboard Runner!
 */
export function storyNodeOutputPorts(node: StoryNode): StoryPortSpec[] {
  // Composites
  if (node.kind === 'sequence') {
    const n = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    return [
      ...Array.from({ length: n }, (_, i) => ({ id: `step_${i + 1}`, label: `Step ${i + 1}`, tone: 'cyan' as const })),
      { id: 'done', label: 'After All', tone: 'ok' }
    ]
  }
  if (node.kind === 'selector') {
    const n = Math.max(1, Math.min(12, node.data.branchCount ?? 2))
    return [
      ...Array.from({ length: n }, (_, i) => ({ id: `try_${i + 1}`, label: `Try ${i + 1}`, tone: 'cyan' as const })),
      { id: 'fallback', label: 'Fallback', tone: 'alert' }
    ]
  }
  if (node.kind === 'parallel') {
    const n = Math.max(1, Math.min(8, node.data.branchCount ?? 2))
    return [
      ...Array.from({ length: n }, (_, i) => ({ id: `branch_${i + 1}`, label: `Side ${i + 1}`, tone: 'cyan' as const })),
      { id: 'next', label: 'Continue', tone: 'ok' }
    ]
  }
  if (node.kind === 'switch_var') {
    const cases = node.data.cases ?? []
    return [
      ...cases.map((c, idx) => ({
        id: `case:${c.id}`,
        label: c.label.trim().slice(0, 20) || `Case ${idx + 1}`,
        tone: 'accent' as const
      })),
      { id: 'default', label: 'Default', tone: 'default' }
    ]
  }
  if (node.kind === 'random_branch' || node.kind === 'shuffle_bag') {
    const opts = node.data.options ?? []
    if (!opts.length) return [{ id: 'next', label: 'Next', tone: 'default' }]
    return opts.map((o, idx) => ({
      id: `opt:${o.id}`,
      label: node.kind === 'random_branch'
        ? `${o.label.trim().slice(0, 16) || `Opt ${idx + 1}`} (${Math.max(1, o.weight)}w)`
        : o.label.trim().slice(0, 20) || `Draw ${idx + 1}`,
      tone: 'cyan' as const
    }))
  }

  // Decorators
  if (node.kind === 'gate') {
    return [
      { id: 'pass', label: 'Pass', tone: 'ok' },
      { id: 'blocked', label: 'Blocked', tone: 'alert' }
    ]
  }
  if (node.kind === 'once') {
    return [
      { id: 'first', label: 'First Time', tone: 'ok' },
      { id: 'already', label: 'Already Ran', tone: 'default' }
    ]
  }
  if (node.kind === 'repeater') {
    return [
      { id: 'body', label: 'Loop Body', tone: 'cyan' },
      { id: 'done', label: 'After Loop', tone: 'ok' }
    ]
  }
  if (node.kind === 'chance') {
    const pct = Math.max(0, Math.min(100, node.data.percent ?? 50))
    return [
      { id: 'hit', label: `Hit (${pct}%)`, tone: 'ok' },
      { id: 'miss', label: `Miss (${100 - pct}%)`, tone: 'alert' }
    ]
  }
  if (node.kind === 'cooldown') {
    return [
      { id: 'ready', label: 'Ready', tone: 'ok' },
      { id: 'cooling', label: 'On Cooldown', tone: 'alert' }
    ]
  }
  if (node.kind === 'mood_scope') {
    return [
      { id: 'body', label: 'Inside Scope', tone: 'cyan' },
      { id: 'exit', label: 'On Exit', tone: 'default' }
    ]
  }

  // Conditions
  if (
    node.kind === 'branch' ||
    node.kind === 'compound_check' ||
    node.kind === 'has_component' ||
    node.kind === 'stat_check' ||
    node.kind === 'location_check' ||
    node.kind === 'time_weather_check' ||
    node.kind === 'faction_check' ||
    node.kind === 'actor_status_check'
  ) {
    return [
      { id: 'true', label: 'True', tone: 'ok' },
      { id: 'false', label: 'False', tone: 'alert' }
    ]
  }
  if (node.kind === 'skill_check') {
    if (node.data.critBranches) {
      return [
        { id: 'crit_pass', label: 'Crit Pass (20)', tone: 'cyan' },
        { id: 'pass', label: 'Pass', tone: 'ok' },
        { id: 'fail', label: 'Fail', tone: 'alert' },
        { id: 'crit_fail', label: 'Crit Fail (1)', tone: 'alert' }
      ]
    }
    return [
      { id: 'pass', label: 'Pass', tone: 'ok' },
      { id: 'fail', label: 'Fail', tone: 'alert' }
    ]
  }

  // Leafs
  if (node.kind === 'story_scroll') {
    const choices = node.data.choices ?? []
    if (!choices.length) return [{ id: 'next', label: 'Continue', tone: 'accent' }]
    const ports: StoryPortSpec[] = []
    choices.forEach((c, idx) => {
      const short = c.label.trim().slice(0, 22) || `Choice ${idx + 1}`
      if (c.checkId && (c.dc ?? 0) > 0) {
        ports.push({ id: `choice:${c.id}:pass`, label: `${short} · Pass`, tone: 'ok' })
        ports.push({ id: `choice:${c.id}:fail`, label: `${short} · Fail`, tone: 'alert' })
      } else {
        ports.push({ id: `choice:${c.id}`, label: short, tone: 'accent' })
      }
    })
    return ports
  }
  if (node.kind === 'meta_event') {
    return [{ id: 'next', label: 'After Scene', tone: 'cyan' }]
  }
  if (node.kind === 'chat_handoff') {
    return []
  }
  return [{ id: 'next', label: 'Next', tone: 'default' }]
}

export function nextNodeForPort(board: Storyboard, fromNodeId: string, fromPort: string): StoryNode | null {
  const edge = board.edges.find((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort)
  if (!edge) return null
  return board.nodes.find((n) => n.id === edge.toNodeId) ?? null
}
