import type { StoryNode } from '@shared/game/storyboards'

export function dynamicAddOutputLabel(node: StoryNode): string | undefined {
  const cur = node.data.branchCount ?? 2
  if (node.kind === 'sequence') return cur < 12 ? 'Add step' : undefined
  if (node.kind === 'selector') return cur < 12 ? 'Add fallback' : undefined
  if (node.kind === 'parallel') return cur < 8 ? 'Add side' : undefined
  if (node.kind === 'switch_var') return 'Add case'
  if (node.kind === 'random_branch') return 'Add branch'
  if (node.kind === 'shuffle_bag') return 'Add path'
  if (node.kind === 'story_scroll') return 'Add choice'
  return undefined
}

export function buildDynamicOutputAddition(
  node: StoryNode
): { dataPatch: Partial<StoryNode['data']>; newPortId: string } | null {
  const d = node.data
  if (node.kind === 'sequence') {
    const next = Math.min(12, Math.max(1, d.branchCount ?? 2) + 1)
    if (next === (d.branchCount ?? 2)) return null
    return { dataPatch: { branchCount: next }, newPortId: `step_${next}` }
  }
  if (node.kind === 'selector') {
    const next = Math.min(12, Math.max(1, d.branchCount ?? 2) + 1)
    if (next === (d.branchCount ?? 2)) return null
    return { dataPatch: { branchCount: next }, newPortId: `try_${next}` }
  }
  if (node.kind === 'parallel') {
    const next = Math.min(8, Math.max(1, d.branchCount ?? 2) + 1)
    if (next === (d.branchCount ?? 2)) return null
    return { dataPatch: { branchCount: next }, newPortId: `branch_${next}` }
  }
  if (node.kind === 'switch_var') {
    const cases = d.cases ?? []
    const id = `c_${Date.now().toString(36)}`
    return {
      dataPatch: { cases: [...cases, { id, label: `Case ${cases.length + 1}`, op: 'eq', value: '' }] },
      newPortId: `case:${id}`
    }
  }
  if (node.kind === 'random_branch' || node.kind === 'shuffle_bag') {
    const opts = d.options ?? []
    const id = `o_${Date.now().toString(36)}`
    return {
      dataPatch: {
        options: [
          ...opts,
          { id, label: `${node.kind === 'random_branch' ? 'Branch' : 'Path'} ${opts.length + 1}`, weight: node.kind === 'random_branch' ? 10 : 1 }
        ]
      },
      newPortId: `opt:${id}`
    }
  }
  if (node.kind === 'story_scroll') {
    const choices = d.choices ?? []
    const id = `c_${Date.now().toString(36)}`
    return {
      dataPatch: { choices: [...choices, { id, label: `Choice ${choices.length + 1}` }] },
      newPortId: `choice:${id}`
    }
  }
  return null
}

export function buildDynamicOutputRemoval(
  node: StoryNode,
  portId: string
): { dataPatch: Partial<StoryNode['data']>; prunedPorts: string[] } | null {
  const d = node.data
  if (node.kind === 'sequence' || node.kind === 'selector' || node.kind === 'parallel') {
    const cur = Math.max(1, d.branchCount ?? 2)
    if (cur <= 1) return null
    const prefix = node.kind === 'sequence' ? 'step_' : node.kind === 'selector' ? 'try_' : 'branch_'
    if (portId !== `${prefix}${cur}`) return null
    return { dataPatch: { branchCount: cur - 1 }, prunedPorts: [portId] }
  }
  if (node.kind === 'switch_var' && portId.startsWith('case:')) {
    const caseId = portId.slice(5)
    return {
      dataPatch: { cases: (d.cases ?? []).filter((c) => c.id !== caseId) },
      prunedPorts: [portId]
    }
  }
  if ((node.kind === 'random_branch' || node.kind === 'shuffle_bag') && portId.startsWith('opt:')) {
    const optId = portId.slice(4)
    return {
      dataPatch: { options: (d.options ?? []).filter((o) => o.id !== optId) },
      prunedPorts: [portId]
    }
  }
  if (node.kind === 'story_scroll' && portId.startsWith('choice:')) {
    const raw = portId.slice(7)
    const choiceId = raw.replace(/:(pass|fail)$/, '')
    return {
      dataPatch: { choices: (d.choices ?? []).filter((c) => c.id !== choiceId) },
      prunedPorts: [`choice:${choiceId}`, `choice:${choiceId}:pass`, `choice:${choiceId}:fail`]
    }
  }
  return null
}

export function isPortRemovable(node: StoryNode, portId: string): boolean {
  if (node.kind === 'sequence' || node.kind === 'selector' || node.kind === 'parallel') {
    const cur = Math.max(1, node.data.branchCount ?? 2)
    if (cur <= 1) return false
    const prefix = node.kind === 'sequence' ? 'step_' : node.kind === 'selector' ? 'try_' : 'branch_'
    return portId === `${prefix}${cur}`
  }
  if (node.kind === 'switch_var') return portId.startsWith('case:')
  if (node.kind === 'random_branch' || node.kind === 'shuffle_bag') return portId.startsWith('opt:')
  if (node.kind === 'story_scroll') return portId.startsWith('choice:') && !portId.endsWith(':fail')
  return false
}
