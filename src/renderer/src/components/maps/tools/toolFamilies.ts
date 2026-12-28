import type { ToolFamily } from '../../canvasEditor/toolRegistry'

/** Map Studio's terrain brushes. */
export const TERRAIN_TOOLS: ToolFamily = { id: 'terrain', label: 'Terrain' }
/** Tools that put things on a map: props and spawners. */
export const PLACE_TOOLS: ToolFamily = { id: 'place', label: 'Place' }
/** World Studio's tools for putting people in a world. */
export const CAST_TOOLS: ToolFamily = { id: 'cast', label: 'Cast' }
/** World Studio's tools for places and regions. */
export const SPACE_TOOLS: ToolFamily = { id: 'space', label: 'Places & regions' }
/** World Studio's tools for links and triggers. */
export const LOGIC_TOOLS: ToolFamily = { id: 'logic', label: 'Logic' }
