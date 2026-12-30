import type { Storyboard } from '../../game/storyboards/types'
import { parseLogicRecipe, type LogicRecipeCategory } from '../../graphTypes/logicRecipeDsl'
import type { GraphProperty } from '../../graphTypes/properties'
import { unquoteMetaValue } from '../../graphTypes/recipeText'
import { parseTagList } from '../../tags'
import { ExtensionRegistry } from '../registry'

/**
 * A ready-made Logic Board recipe, either loaded from a `.logicrecipe` file in
 * `src/shared/game/logicBoards/recipes/builtin/` or registered by a Module / `<SEVEN_HOME>/extensions/`.
 *
 * Strictly separate from `storyRecipeRegistry` so Logic Boards can freely evolve
 * multi-port typed data/exec nodes without ever tangling with Storyboards.
 */
export abstract class LogicRecipeDef {
  abstract readonly id: string
  abstract readonly name: string
  readonly description?: string
  readonly category?: LogicRecipeCategory
  readonly dmCallable?: boolean
  readonly signals?: string[]
  /** What it is for and touches (`trap`, `piercing`); a board built from it starts with these. */
  readonly tags: readonly string[] = []
  /** Gallery position, low first. */
  readonly order?: number
  /** The settings its board has, for a gallery to show before it is built. */
  properties(): readonly GraphProperty[] {
    return []
  }

  abstract build(worldId: string, id?: string, title?: string): Storyboard
}

/** A `LogicRecipeDef` backed by a flat sectioned `.logicrecipe` DSL text file (parsed lazily on build). */
export class TextLogicRecipeDef extends LogicRecipeDef {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly category?: LogicRecipeCategory
  readonly dmCallable?: boolean
  readonly signals?: string[]
  readonly tags: readonly string[]
  readonly order?: number
  readonly source: string

  constructor(source: string, fallbackId: string) {
    super()
    this.source = source
    const meta = readLogicMetaHeader(source, fallbackId)
    this.id = meta.id
    this.name = meta.name
    this.description = meta.description
    this.category = meta.category
    this.dmCallable = meta.dmCallable
    this.signals = meta.signals
    this.tags = meta.tags ?? []
    this.order = meta.order
  }

  private parsedProperties: readonly GraphProperty[] | null = null

  /** Read from its text when first asked for; none when the text cannot be read (`build` says why). */
  override properties(): readonly GraphProperty[] {
    return (this.parsedProperties ??= parseLogicRecipe(this.source, this.id).recipe?.board.properties ?? [])
  }

  build(worldId: string, id?: string, title?: string): Storyboard {
    const res = parseLogicRecipe(this.source, this.id)
    if (!res.recipe) {
      throw new Error(`Invalid Logic Board recipe "${this.id}": ${res.errors.map((e) => `L${e.line}: ${e.message}`).join('; ')}`)
    }
    const board = res.recipe.board
    return {
      ...board,
      id: id ?? board.id,
      worldId,
      boardKind: 'logic',
      title: title?.trim() || board.title,
      updatedAt: Date.now()
    }
  }
}

function readLogicMetaHeader(source: string, fallbackId: string): {
  id: string
  name: string
  description?: string
  category?: LogicRecipeCategory
  dmCallable?: boolean
  signals?: string[]
  tags?: string[]
  order?: number
} {
  const out: ReturnType<typeof readLogicMetaHeader> = { id: fallbackId, name: fallbackId }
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
    const v = unquoteMetaValue(line.slice(eq + 1))
    if (k === 'id' && v) out.id = v
    else if (k === 'name' && v) out.name = v
    else if (k === 'description') out.description = v
    else if (k === 'category') out.category = v as LogicRecipeCategory
    else if (k === 'dmCallable') out.dmCallable = v === 'true' || v === '1'
    else if (k === 'signals') {
      const list = v.split(',').map((s) => s.trim()).filter(Boolean)
      if (list.length > 0) out.signals = list
    } else if (k === 'tags') {
      out.tags = parseTagList(v)
    } else if (k === 'order') {
      const n = Number(v)
      if (Number.isFinite(n)) out.order = n
    }
  }
  return out
}

export const logicRecipeRegistry = new ExtensionRegistry<LogicRecipeDef>('logicRecipes')

export function registerLogicRecipe(def: LogicRecipeDef, owner?: string): () => void {
  return logicRecipeRegistry.register(def, owner)
}
