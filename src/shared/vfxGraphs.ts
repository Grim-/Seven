import { cleanEdges, cleanPlacedNodes, type GraphEdgeDoc, type PlacedNodeDoc } from './graphTypes'
import type { VfxCategory, VfxSpace } from './vfx/types'
import { cleanTagList } from './tags'

export type VfxGraphNode = PlacedNodeDoc

const VALID_CATEGORIES = new Set<string>(['weather', 'spell', 'combat', 'ambient', 'screen', 'prop'])
const VALID_SPACES = new Set<string>(['world', 'screen', 'projectile'])

/**
 * A VFX prefab as it is stored and edited: a graph of VFX nodes (`shared/vfx/nodes/`). Running it
 * (`runVfxGraph`) gives the `VfxPrefab` `VfxEngine` plays. Saved ones are vault entries (`vfx`).
 */
export interface VfxGraph {
  id: string
  name: string
  description?: string
  /** What it is (`impact`, `fire`, `ambient`); set by hand or copied from the recipe it was made from. */
  tags?: string[]
  /** Effect category for library browsing. */
  category?: VfxCategory
  /** Coordinate space: world, screen, or projectile. */
  space?: VfxSpace
  /** Pre-step simulation on spawn in ms (e.g. 2000ms for steady rain or torches). */
  warmupMs?: number
  /** A full-screen looping effect offered in the Atmosphere picker. */
  atmosphere?: boolean
  nodes: VfxGraphNode[]
  edges: GraphEdgeDoc[]
  /** Built-in (a recipe), not a saved one. */
  builtin?: boolean
  updatedAt: number
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Whether a stored value is a VFX graph (and not a prefab saved before prefabs were graphs). */
export const isVfxGraph = (raw: unknown): boolean => isObj(raw) && Array.isArray(raw.nodes) && Array.isArray(raw.edges)

/** A stored or imported VFX graph made safe to use, or null when it is not one. */
export function cleanVfxGraph(raw: unknown, fallbackId?: string): VfxGraph | null {
  if (!isObj(raw) || !isVfxGraph(raw)) return null
  const category = typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category) ? (raw.category as VfxCategory) : undefined
  const space = typeof raw.space === 'string' && VALID_SPACES.has(raw.space) ? (raw.space as VfxSpace) : undefined
  const warmupMs = typeof raw.warmupMs === 'number' && Number.isFinite(raw.warmupMs) && raw.warmupMs > 0 ? Math.round(raw.warmupMs) : undefined
  const tags = cleanTagList(raw.tags)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : (fallbackId ?? ''),
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'VFX Prefab',
    ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
    ...(tags.length ? { tags } : {}),
    ...(category ? { category } : {}),
    ...(space ? { space } : {}),
    ...(warmupMs !== undefined ? { warmupMs } : {}),
    ...(raw.atmosphere === true ? { atmosphere: true } : {}),
    nodes: cleanPlacedNodes(raw.nodes),
    edges: cleanEdges(raw.edges),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0
  }
}
