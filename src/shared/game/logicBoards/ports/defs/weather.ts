import { refValue, registerRefType } from '../refType'

registerRefType({
  id: 'weather',
  label: 'Weather',
  tone: 'ok',
  family: 'World & Maps',
  order: 92,
  valueNode: { id: 'logic_weather_ref', subgroup: 'maps', icon: 'CloudRain', default: refValue('weather', 'snow') }
})
