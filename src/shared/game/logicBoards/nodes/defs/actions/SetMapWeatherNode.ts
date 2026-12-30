import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { boolOf, numOf, strOf } from '../../read'

class SetMapWeatherNode extends LogicNodeDef {
  readonly id = 'logic_set_map_weather'
  readonly label = 'Set Map Weather'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'CloudSnow'
  readonly tone = 'ok' as const
  readonly description = 'Gives a map its own weather and mood of light, kept until it is changed. Whole World sets it for every map without its own.'
  readonly order = 602
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { optional: true, hint: 'The map it changes; left out, the map this board runs on' }),
    dataIn('wholeWorld', 'Whole World', 'bool', { optional: true, default: numberValue('bool', [0]), hint: 'Sets the World’s weather in place of one map’s' }),
    dataIn('weather', 'Weather', 'weather', { common: true, section: 'Common', default: { kind: 'ref', refType: 'weather', id: 'snow' } }),
    dataIn('mood', 'Mood Light', 'mood', { optional: true, common: true, section: 'Common', default: { kind: 'ref', refType: 'mood', id: 'none' } }),
    dataIn('vfx', 'Visual Effect', 'vfxPrefab', { optional: true, section: 'Effect' }),
    dataIn('intensity', 'Intensity', 'float', { section: 'Effect', default: numberValue('float', [1]), span: { min: 0, max: 2, step: 0.1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const mood = strOf(io.input('mood'))
    tell(
      io,
      io.env.services.setMapWeather({
        targetMap: strOf(io.input('targetMap'), io.env.activeMapRef),
        wholeWorld: boolOf(io.input('wholeWorld')),
        weather: strOf(io.input('weather'), 'clear'),
        mood: mood === 'none' ? '' : mood,
        intensity: numOf(io.input('intensity'), 1),
        vfxPrefab: strOf(io.input('vfx'))
      })
    )
    io.fire('next')
  }
}

registerLogicNode(new SetMapWeatherNode(), 'builtin')
