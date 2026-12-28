import type { ChunkGrid } from 'agent_map_gen'
import { ExtensionRegistry, type RegisteredExtension } from '../registry'
import type { GridArea, MapValue } from '../../graphTypes'

export interface MapGeneratorFieldSpec {
  id: string
  group: string
  label: string
  /** One of the settings people change most: shown first, on the node's Common tab. */
  common?: boolean
  kind?: 'toggle' | 'weights'
  items?: readonly { id: string; label: string }[]
  step?: number
  min?: number
  max?: number
  description?: string
}

/**
 * Modular Map Generator Archetype descriptor so both built-in `agent_map_gen` shapers/dungeons
 * AND third-party Seven Modules (`module.json` -> `editorExtensions.mapGenerators`) can register
 * custom map generator styles that appear automatically as visual cards in the Generator Studio.
 */
export interface MapGeneratorArchetype extends RegisteredExtension {
  readonly id: string
  readonly kind: 'overworld' | 'dungeon'
  readonly label: string
  readonly description: string
  readonly tags?: string[]
  readonly order?: number
  readonly fields: MapGeneratorFieldSpec[]
  readonly defaultConfig: Record<string, unknown>
  /**
   * Lays a map `width` × `height` out once (whatever it needs from all of it gathered a chunk at a time over `grid`,
   * holding only what it keeps), and gives `over(area)`: the Map over an area of it, drawn from that layout.
   */
  plan: (opts: { width: number; height: number; seed: string | number; config: Record<string, unknown>; grid: ChunkGrid }) => Promise<{ over(area: GridArea): MapValue }>
}

export const mapGeneratorRegistry = new ExtensionRegistry<MapGeneratorArchetype>('mapGenerators')

/** Resolves a stored archetype id, accepting both full registry ids (`overworld:stamped`) and bare shaper ids (`stamped`). */
export function resolveMapGenerator(
  id: string,
  kind: MapGeneratorArchetype['kind']
): MapGeneratorArchetype | undefined {
  const hit = mapGeneratorRegistry.get(id) ?? mapGeneratorRegistry.get(`${kind}:${id}`)
  return hit && hit.kind === kind ? hit : undefined
}

export function registerMapGenerator(archetype: MapGeneratorArchetype, ownerId?: string | null): () => void {
  return mapGeneratorRegistry.register(archetype, ownerId ?? null)
}
