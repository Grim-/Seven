import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { boolOf, strOf } from '../../read'

class ToggleMapLayerNode extends LogicNodeDef {
  readonly id = 'logic_toggle_map_layer'
  readonly label = 'Toggle Map Layer'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Layers'
  readonly tone = 'ok' as const
  readonly description = 'Show or hide a named layer (secret door, bridge, fog) on the wired Target Map.'
  readonly order = 603
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('layerId', 'Layer ID', 'string', { default: { kind: 'string', value: 'secret_door' } }),
    dataIn('visible', 'Visible', 'bool', { default: numberValue('bool', [1]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const layerId = strOf(io.input('layerId'))
    const visible = boolOf(io.input('visible'), true)
    io.note(io.env.services.toggleMapLayer(targetMap, layerId, visible), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new ToggleMapLayerNode(), 'builtin')
