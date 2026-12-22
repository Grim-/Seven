import type { GraphEdgeDoc } from '../../graphTypes'
import { parseVfxRecipe } from '../../graphTypes/vfxRecipeDsl'
import type { VfxGraph, VfxGraphNode } from '../../vfxGraphs'
import type { VfxCategory, VfxSpace } from '../../vfx/types'
import { parseTagList } from '../../tags'
import { ExtensionRegistry } from '../registry'
import { vfxNodeRegistry } from './nodes'

/**
 * A ready-made VFX prefab, either loaded from a `.vfxrecipe` file in `src/shared/vfx/recipes/builtin/`
 * or registered programmatically by a Module / `<SEVEN_HOME>/extensions/` script.
 */
export abstract class VfxRecipeDef {
  abstract readonly id: string
  abstract readonly name: string
  readonly category?: VfxCategory
  readonly space?: VfxSpace
  readonly warmupMs?: number
  readonly description?: string
  /** What it is (`impact`, `fire`); an effect made from it starts with these. */
  readonly tags: readonly string[] = []
  /** Library position, low first. */
  readonly order?: number
  /** A full-screen looping effect offered in the Atmosphere picker. */
  readonly atmosphere?: boolean
  abstract nodes(): VfxGraphNode[]
  abstract edges(): GraphEdgeDoc[]

  /** The recipe's graph, carrying the recipe's own metadata. */
  build(): VfxGraph {
    return {
      id: this.id,
      name: this.name,
      ...(this.category ? { category: this.category } : {}),
      ...(this.space ? { space: this.space } : {}),
      ...(this.warmupMs ? { warmupMs: this.warmupMs } : {}),
      ...(this.description ? { description: this.description } : {}),
      ...(this.tags.length ? { tags: [...this.tags] } : {}),
      ...(this.atmosphere ? { atmosphere: true } : {}),
      nodes: this.nodes(),
      edges: this.edges(),
      builtin: true,
      updatedAt: 0
    }
  }
}

/** A `VfxRecipeDef` backed by a flat sectioned `.vfxrecipe` DSL text file (parsed lazily on build). */
export class TextVfxRecipeDef extends VfxRecipeDef {
  readonly id: string
  readonly name: string
  readonly category?: VfxCategory
  readonly space?: VfxSpace
  readonly warmupMs?: number
  readonly description?: string
  readonly tags: readonly string[]
  readonly order?: number
  readonly atmosphere?: boolean
  readonly source: string

  constructor(source: string, fallbackId: string) {
    super()
    this.source = source
    // Extract lightweight [meta] header upfront for registry sorting/display without requiring full node registry yet
    const meta = readMetaHeader(source, fallbackId)
    this.id = meta.id
    this.name = meta.name
    this.category = meta.category
    this.space = meta.space
    this.warmupMs = meta.warmupMs
    this.description = meta.description
    this.tags = meta.tags ?? []
    this.order = meta.order
    this.atmosphere = meta.atmosphere
  }

  private parsed(): VfxGraph {
    const res = parseVfxRecipe(this.source, vfxNodeRegistry)
    if (!res.recipe) {
      throw new Error(`Invalid built-in VFX recipe "${this.id}": ${res.errors.map((e) => e.message).join('; ')}`)
    }
    return { ...res.recipe.graph, id: this.id, builtin: true }
  }

  nodes(): VfxGraphNode[] {
    return this.parsed().nodes
  }

  edges(): GraphEdgeDoc[] {
    return this.parsed().edges
  }

  override build(): VfxGraph {
    return this.parsed()
  }
}

function readMetaHeader(source: string, fallbackId: string): {
  id: string
  name: string
  category?: VfxCategory
  space?: VfxSpace
  warmupMs?: number
  description?: string
  tags?: string[]
  order?: number
  atmosphere?: boolean
} {
  const out: ReturnType<typeof readMetaHeader> = { id: fallbackId, name: fallbackId }
  let inMeta = false
  for (const rawLine of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('[')) {
      inMeta = line.toLowerCase() === '[meta]'
      continue
    }
    if (!inMeta) continue
    const eq = line.indexOf('=')
    if (eq < 0) continue
    const k = line.slice(0, eq).trim()
    const v = line.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1')
    if (k === 'id' && v) out.id = v
    else if (k === 'name' && v) out.name = v
    else if (k === 'category') out.category = v as VfxCategory
    else if (k === 'space') out.space = v as VfxSpace
    else if (k === 'warmupMs') out.warmupMs = Number(v) || 0
    else if (k === 'description') out.description = v
    else if (k === 'tags') out.tags = parseTagList(v)
    else if (k === 'order') out.order = Number(v)
    else if (k === 'atmosphere') out.atmosphere = v === 'true' || v === '1'
  }
  return out
}

export const vfxRecipeRegistry = new ExtensionRegistry<VfxRecipeDef>('vfxRecipes')

export function registerVfxRecipe(def: VfxRecipeDef, ownerId?: string | null): () => void {
  return vfxRecipeRegistry.register(def, ownerId ?? null)
}

/** The built-in or Module recipe with this id, as a graph. */
export const builtinVfxGraph = (id: string | null | undefined): VfxGraph | null => {
  const key = String(id ?? '').trim()
  return key ? (vfxRecipeRegistry.get(key)?.build() ?? null) : null
}
