import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { entityIdOf } from '../../read'

class CharacterInfoNode extends LogicNodeDef {
  readonly id = 'logic_get_entity_info'
  readonly label = 'Character Info'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Info'
  readonly tone = 'accent' as const
  readonly description = 'Read a character or object’s Name, Position, Health, and Max Health.'
  readonly order = 304
  readonly inputs = [dataIn('target', 'Character', 'entity', { wireOnly: true, hint: 'Who to read details from' })]
  readonly outputs = [
    dataOut('name', 'Name', 'string'),
    dataOut('position', 'Position', 'vec2'),
    dataOut('hp', 'Health', 'float'),
    dataOut('maxHp', 'Max Health', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const info = io.env.services.getEntityInfo(id)
    return {
      name: { kind: 'string', value: info.name },
      position: numberValue('vec2', [info.position[0], info.position[1]]),
      hp: numberValue('float', [info.hp]),
      maxHp: numberValue('float', [info.maxHp])
    }
  }
}

registerLogicNode(new CharacterInfoNode(), 'builtin')
