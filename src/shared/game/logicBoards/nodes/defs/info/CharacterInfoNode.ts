import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { entityIdOf, entityValue } from '../../read'

class CharacterInfoNode extends LogicNodeDef {
  readonly id = 'logic_get_entity_info'
  readonly label = 'Character Info'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Info'
  readonly tone = 'accent' as const
  readonly description = 'Read a character or object’s Name, Map, Position in tiles, Health and Max Health. What it doesn’t have, such as a lever’s health, is left empty.'
  readonly order = 304
  readonly inputs = [dataIn('target', 'Character', 'entity', { wireOnly: true, hint: 'Who to read details from' })]
  readonly outputs = [
    dataOut('name', 'Name', 'string'),
    dataOut('map', 'Map', 'mapRef', 'The map it is on'),
    dataOut('position', 'Position', 'vec2', 'The tile it is on'),
    dataOut('hp', 'Health', 'float'),
    dataOut('maxHp', 'Max Health', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const { name, map, position, hp, maxHp } = entityValue(io, id)
    if (name === undefined) {
      io.issue(id ? `Character Info: there is no "${id}" in play` : 'Character Info: nothing is wired into Character')
      return {}
    }
    return {
      name: { kind: 'string', value: name },
      ...(map ? { map: { kind: 'ref', refType: 'mapRef', id: map } } : {}),
      ...(position ?{ position: numberValue('vec2', [...position]) } : {}),
      ...(hp !== undefined ? { hp: numberValue('float', [hp]) } : {}),
      ...(maxHp !== undefined ? { maxHp: numberValue('float', [maxHp]) } : {})
    }
  }
}

registerLogicNode(new CharacterInfoNode(), 'builtin')
