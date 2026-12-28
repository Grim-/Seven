import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class SetMapWeatherNode extends LogicNodeDef {
  readonly id = 'logic_set_map_weather'
  readonly label = 'Set Map Weather'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'CloudSnow'
  readonly tone = 'ok' as const
  readonly description = 'Mutates the weather and atmosphere on the wired Target Map (e.g. turn the Active Map snowy/frosty).'
  readonly order = 602
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('weather', 'Weather', 'weather', { common: true, section: 'Common', default: { kind: 'ref', refType: 'weather', id: 'snow' } }),
    dataIn('mood', 'Mood Light', 'mood', { optional: true, common: true, section: 'Common', default: { kind: 'ref', refType: 'mood', id: 'none' } }),
    dataIn('vfx', 'Visual Effect', 'vfxPrefab', { optional: true, section: 'Effect' }),
    dataIn('intensity', 'Intensity', 'float', { section: 'Effect', default: numberValue('float', [1]), span: { min: 0, max: 2, step: 0.1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const weather = strOf(io.input('weather'), 'clear')
    const rawMood = strOf(io.input('mood'))
    const mood = rawMood === 'none' ? '' : rawMood
    const vfx = strOf(io.input('vfx'))
    const intensity = numOf(io.input('intensity'), 1)
    io.note(io.env.services.setMapWeather(targetMap, weather, mood, intensity, vfx || undefined), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new SetMapWeatherNode(), 'builtin')
