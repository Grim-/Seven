import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { normalizeTag } from '../../../../../tags'
import { strOf } from '../../read'

class HasTagNode extends LogicNodeDef {
  readonly id = 'logic_has_tag'
  readonly label = 'Has Tag'
  readonly groupId = 'info'
  readonly subgroupId = 'tags'
  readonly icon = 'Tags'
  readonly tone = 'accent' as const
  readonly description =
    'Runs Yes or No by whether the wired thing carries Tag: a character or creature (its own tags and those its traits, classes and buffs grant), an Item, Ability, Buff, Trait, Class or World. Has gives the same answer as a Bool.'
  readonly order = 313
  readonly inputs = [
    execIn(),
    dataIn('thing', 'Thing', 'tagged', { wireOnly: true, hint: 'Wire a character, Item, Ability, World…' }),
    dataIn('tag', 'Tag', 'string', { default: { kind: 'string', value: '' }, hint: 'undead' })
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('has', 'Has', 'bool')]

  private check(io: LogicNodeIO): boolean {
    const thing = io.input('thing')
    const tag = normalizeTag(strOf(io.input('tag')))
    if (!thing || !tag) return false
    const tags = io.env.services.tagsOf(thing)
    if (!tags) io.issue('Has Tag: this kind of thing has no tags')
    return Boolean(tags?.some((t) => normalizeTag(t) === tag))
  }

  execute(io: LogicNodeIO): void {
    const has = this.check(io)
    io.note(`Has Tag → ${has ? 'Yes' : 'No'}`, has ? 'pass' : 'fail')
    io.fire(has ? 'yes' : 'no', { has: numberValue('bool', [has ? 1 : 0]) })
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { has: numberValue('bool', [this.check(io) ? 1 : 0]) }
  }
}

registerLogicNode(new HasTagNode(), 'builtin')
