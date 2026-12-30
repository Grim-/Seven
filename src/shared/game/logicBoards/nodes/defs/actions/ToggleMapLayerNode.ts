import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { boolOf, strOf } from '../../read'

class ToggleMapLayerNode extends LogicNodeDef {
  readonly id = 'logic_toggle_map_layer'
  readonly label = 'Toggle Map Layer'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Layers'
  readonly tone = 'ok' as const
  readonly description = 'Shows or hides one layer of a map: a secret door, a bridge, fog.'
  readonly order = 603
  readonly pieces = ['world.setMapLayer']
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { hint: 'For a layer given by its id alone; one that is picked brings its map' }),
    dataIn('layerId', 'Layer', 'string', {
      default: { kind: 'string', value: '' },
      setting: { kind: 'mapLayer', default: '', description: 'Which layer of a world map.' }
    }),
    dataIn('visible', 'Visible', 'bool', { default: numberValue('bool', [1]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const layerId = strOf(io.input('layerId'))
    const visible = boolOf(io.input('visible'), true)
    if (layerId) tell(io, io.env.services.toggleMapLayer(targetMap, layerId, visible))
    else io.issue(`${this.label} has no Layer picked`)
    io.fire('next')
  }
}

registerLogicNode(new ToggleMapLayerNode(), 'builtin')
