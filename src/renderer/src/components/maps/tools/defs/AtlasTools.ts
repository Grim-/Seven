import { CanvasTool, registerCanvasTool } from '../../../canvasEditor/toolRegistry'

class AtlasSimpleTool extends CanvasTool {
  readonly domain = 'world-atlas' as const
  readonly id: string
  readonly label: string
  readonly icon: string
  readonly group: string
  readonly mode: 'modal' | 'armed'
  readonly shortcut?: string
  readonly description?: string
  readonly order: number

  constructor(cfg: {
    id: string
    label: string
    icon: string
    group: string
    mode: 'modal' | 'armed'
    shortcut?: string
    description?: string
    order: number
  }) {
    super()
    this.id = cfg.id
    this.label = cfg.label
    this.icon = cfg.icon
    this.group = cfg.group
    this.mode = cfg.mode
    this.shortcut = cfg.shortcut
    this.description = cfg.description
    this.order = cfg.order
  }
}

const ATLAS_TOOL_DEFS = [
  { id: 'select', label: 'Select', icon: 'MousePointer2', group: 'nav', mode: 'modal' as const, shortcut: 'V', description: 'Select, move, and inspect map elements.', order: 10 },
  { id: 'region', label: 'Region', icon: 'Compass', group: 'space', mode: 'armed' as const, shortcut: 'R', description: 'Drop or paint a Land/Water Voronoi Region.', order: 20 },
  { id: 'place', label: 'Place', icon: 'MapPin', group: 'space', mode: 'armed' as const, shortcut: 'P', description: 'Place a location or entrance directly on the map.', order: 30 },
  { id: 'prop', label: 'Prop', icon: 'Box', group: 'place', mode: 'armed' as const, shortcut: 'O', description: 'Place an interactive prop on the map.', order: 40 },
  { id: 'spawner', label: 'Spawner', icon: 'Skull', group: 'place', mode: 'armed' as const, shortcut: 'M', description: 'Drop a creature spawner marker on the map.', order: 50 },
  { id: 'trigger', label: 'Trigger', icon: 'Zap', group: 'logic', mode: 'armed' as const, shortcut: 'T', description: 'Place a spatial Trigger Zone.', order: 60 },
  { id: 'link', label: 'Link', icon: 'Cable', group: 'logic', mode: 'armed' as const, shortcut: 'L', description: 'Wire a source prop or trigger to a destination.', order: 70 },
  { id: 'stamp', label: 'Stamp', icon: 'Stamp', group: 'cast', mode: 'armed' as const, shortcut: 'S', description: 'Stamp NPCs or Bestiary tokens onto the map.', order: 80 },
  { id: 'character', label: 'Character', icon: 'UserPlus', group: 'cast', mode: 'armed' as const, shortcut: 'C', description: 'Station a character sheet on the map.', order: 90 }
]

for (const cfg of ATLAS_TOOL_DEFS) {
  registerCanvasTool(new AtlasSimpleTool(cfg))
}
