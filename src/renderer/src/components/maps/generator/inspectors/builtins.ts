import { registerParamControl } from '../../../canvasEditor/paramControls'
import { BiomePicker } from '../biomes/BiomePicker'
import { MaterialPicker } from '../materials/MaterialPicker'
import { WangTerrainMapper } from '../WangTerrainMapper'
import { registerMapGenInspector } from './registry'
import '../GraphParamControl'
import '../MapRefParamControl'

export const MAP_MATERIAL_CONTROL = 'mapgen.material'
export const MAP_BIOME_CONTROL = 'mapgen.biome'
export { WANG_TERRAINS_INSPECTOR } from '@shared/mapGen/controls'
import { WANG_TERRAINS_INSPECTOR } from '@shared/mapGen/controls'

registerParamControl({ id: MAP_MATERIAL_CONTROL, component: MaterialPicker })
registerParamControl({ id: MAP_BIOME_CONTROL, component: BiomePicker })
registerMapGenInspector({ id: WANG_TERRAINS_INSPECTOR, component: WangTerrainMapper })
