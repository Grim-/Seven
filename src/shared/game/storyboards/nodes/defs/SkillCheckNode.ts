import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { CREATURE_TEMPLATES } from '../../../templateKinds'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec, StoryNodeData } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class SkillCheckNode extends ConditionNodeDef {
  readonly id = 'skill_check'
  readonly label = 'Dice / Skill Check'
  readonly subgroup = 'Checks & Flags'
  readonly stage = true
  readonly badge = 'ROLL'
  readonly description = 'Visual skill or d20 check against DC → Pass / Fail (optional Crit ports).'
  readonly icon = 'Dices'
  readonly order = 2502
  readonly defaultData = { checkId: 'perception', dc: 12, critBranches: false }
  readonly exports: ExportFields = { checkId: 'check', creatureId: CREATURE_TEMPLATES, creatureCheckId: 'check', actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'checkId', label: 'Skill / Check', kind: 'check' },
    { key: 'dc', label: 'Difficulty (DC)', kind: 'number' },
    { key: 'actorRef', label: 'Rolling Actor', kind: 'actor' },
    { key: 'creatureId', label: 'Opposing Creature', kind: 'monster' },
    { key: 'text', label: 'Prompt Caption', kind: 'textarea' },
    { key: 'passNote', label: 'Pass Outcome Note', kind: 'textarea' },
    { key: 'failNote', label: 'Fail Outcome Note', kind: 'textarea' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' }
  ]

  /** Pass / Fail, with Crit Pass and Crit Fail around them when `critBranches` is on. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const pass: BoardPortSpec = { id: 'pass', label: 'Pass', tone: 'ok' }
    const fail: BoardPortSpec = { id: 'fail', label: 'Fail', tone: 'alert' }
    if (!data.critBranches) return [pass, fail]
    return [{ id: 'crit_pass', label: 'Crit Pass (20)', tone: 'cyan' }, pass, fail, { id: 'crit_fail', label: 'Crit Fail (1)', tone: 'alert' }]
  }
}

registerBoardNode(new SkillCheckNode(), BUILTIN_BOARD_NODE_OWNER)
