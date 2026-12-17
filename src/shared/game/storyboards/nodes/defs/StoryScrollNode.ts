import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { CHOICES_EXPORTS, STAGE_EXPORTS, type ExportFields } from '../../exports'
import { interactivePropPorts } from '../../stageElements'
import type { ExposableFieldSpec, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class StoryScrollNode extends StoryNodeDef {
  readonly id = 'story_scroll'
  readonly label = 'Story Scroll'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Scenes & Prose'
  readonly stage = true
  readonly badge = 'SCROLL'
  readonly description = 'Illustrated multi-choice book page with per-choice skill checks & gates.'
  readonly tone = 'accent'
  readonly icon = 'ScrollText'
  readonly order = 3003
  readonly defaultData = { subtitle: 'Scene', text: '', allowDmImprov: true, choices: [{ id: 'c1', label: 'Continue' }] }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, choices: CHOICES_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'subtitle', label: 'Eyebrow Header', kind: 'text' },
    { key: 'text', label: 'Scene Prose', kind: 'textarea' },
    { key: 'image', label: 'Scene Backdrop', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' }
  ]

  /** One port per choice (Pass / Fail pair when it rolls), the branching stage props, then Custom Response unless DM improv is off. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const choices = data.choices ?? []
    const propPorts = interactivePropPorts(data.props, data.lines?.map((l) => l.props))
    if (!choices.length && !propPorts.length) return [{ id: 'next', label: 'Continue', tone: 'accent' }]
    const ports: BoardPortSpec[] = []
    choices.forEach((c, idx) => {
      const short = c.label.trim().slice(0, 22) || `Choice ${idx + 1}`
      const hasRoll = Boolean((c.checkId && (c.dc ?? 0) > 0) || (c.chancePercent && c.chancePercent > 0))
      if (hasRoll) {
        ports.push({ id: `choice:${c.id}:pass`, label: `${short} · Pass`, tone: 'ok' })
        ports.push({ id: `choice:${c.id}:fail`, label: `${short} · Fail`, tone: 'alert' })
      } else {
        ports.push({ id: `choice:${c.id}`, label: short, tone: 'accent' })
      }
    })
    ports.push(...propPorts)
    if (data.allowDmImprov !== false) ports.push({ id: 'improv', label: 'Custom Response', tone: 'cyan' })
    return ports
  }

  addOutputLabel(): string | undefined {
    return 'Add choice'
  }

  addOutput(data: StoryNodeData): { dataPatch: Record<string, unknown>; newPortId: string } | null {
    const choices = data.choices ?? []
    const id = `c_${Date.now().toString(36)}`
    return {
      dataPatch: { choices: [...choices, { id, label: `Choice ${choices.length + 1}` }] },
      newPortId: `choice:${id}`
    }
  }

  /** Removes the whole choice, with its plain and Pass / Fail ports. */
  removeOutput(data: StoryNodeData, portId: string): { dataPatch: Record<string, unknown>; prunedPorts: string[] } | null {
    if (!portId.startsWith('choice:')) return null
    const choiceId = portId.slice(7).replace(/:(pass|fail)$/, '')
    return {
      dataPatch: { choices: (data.choices ?? []).filter((c) => c.id !== choiceId) },
      prunedPorts: [`choice:${choiceId}`, `choice:${choiceId}:pass`, `choice:${choiceId}:fail`]
    }
  }

  canRemoveOutput(_data: StoryNodeData, portId: string): boolean {
    return portId.startsWith('choice:') && !portId.endsWith(':fail')
  }
}

registerBoardNode(new StoryScrollNode(), BUILTIN_BOARD_NODE_OWNER)
