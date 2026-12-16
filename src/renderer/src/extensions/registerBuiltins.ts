// Auto-discover all built-in drop-in editor extensions at build time (zero central switch/import lists!)
const brushDefs = import.meta.glob('../../../shared/extensions/brushes/defs/*.ts', { eager: true })
const tilesetDefs = import.meta.glob('../../../shared/extensions/tilesets/defs/*.ts', { eager: true })
const mapToolDefs = import.meta.glob('../components/maps/tools/defs/*.ts', { eager: true })
const storyNodeDefs = import.meta.glob('../../../shared/game/storyboards/defs/*.ts', { eager: true })
import '@shared/mapGen'
import './mapGenHost'
import '../components/maps/generator/GraphParamControl'
import '../components/maps/generator/MapRefParamControl'
import '../vfx/behaviors'
import '../vfx/shapes'
import '../vfx/motion'
import '../vfx/layers'
import '../vfx/impacts/registry'
import '../vfx/VfxTextureCache'

void brushDefs
void tilesetDefs
void mapToolDefs
void storyNodeDefs
