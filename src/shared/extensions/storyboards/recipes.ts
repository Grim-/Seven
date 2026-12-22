import type { Storyboard, StoryboardPresentation, StoryboardTriggerMode } from '../../game/storyboards/types'
import { parseStoryRecipe } from '../../graphTypes/storyRecipeDsl'
import { unquoteMetaValue } from '../../graphTypes/recipeText'
import { parseTagList } from '../../tags'
import { ExtensionRegistry } from '../registry'
import { declareRecipeFiles } from '../recipeFiles'

/**
 * A ready-made Storyboard recipe, either loaded from a `.storyrecipe` file in
 * `src/shared/game/storyboards/recipes/builtin/` or registered by a Module / `<SEVEN_HOME>/extensions/`.
 *
 * Strictly scoped to Storyboards (`boardKind: 'storyboard'`). Logic Board recipes live in their own
 * separate `logicRecipeRegistry`.
 */
export abstract class StoryRecipeDef {
  abstract readonly id: string
  abstract readonly name: string
  readonly description?: string
  readonly presentation?: StoryboardPresentation
  readonly trigger?: StoryboardTriggerMode
  /** What it is for (`prelude`, `choice`); a board built from it starts with these. */
  readonly tags: readonly string[] = []
  /** Gallery position, low first. */
  readonly order?: number

  abstract build(worldId: string, id?: string, title?: string): Storyboard
}

/** A `StoryRecipeDef` backed by a flat sectioned `.storyrecipe` DSL text file (parsed lazily on build). */
export class TextStoryRecipeDef extends StoryRecipeDef {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly presentation?: StoryboardPresentation
  readonly trigger?: StoryboardTriggerMode
  readonly tags: readonly string[]
  readonly order?: number
  readonly source: string

  constructor(source: string, fallbackId: string) {
    super()
    this.source = source
    const meta = readStoryMetaHeader(source, fallbackId)
    this.id = meta.id
    this.name = meta.name
    this.description = meta.description
    this.presentation = meta.presentation
    this.trigger = meta.trigger
    this.tags = meta.tags ?? []
    this.order = meta.order
  }

  build(worldId: string, id?: string, title?: string): Storyboard {
    const res = parseStoryRecipe(this.source, this.id)
    if (!res.recipe) {
      throw new Error(`Invalid Storyboard recipe "${this.id}": ${res.errors.map((e) => `L${e.line}: ${e.message}`).join('; ')}`)
    }
    const board = res.recipe.board
    return {
      ...board,
      id: id ?? board.id,
      worldId,
      boardKind: 'storyboard',
      title: title?.trim() || board.title,
      updatedAt: Date.now()
    }
  }
}

function readStoryMetaHeader(source: string, fallbackId: string): {
  id: string
  name: string
  description?: string
  presentation?: StoryboardPresentation
  trigger?: StoryboardTriggerMode
  tags?: string[]
  order?: number
} {
  const out: ReturnType<typeof readStoryMetaHeader> = { id: fallbackId, name: fallbackId }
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
    else if (k === 'presentation') out.presentation = v as StoryboardPresentation
    else if (k === 'trigger') out.trigger = v as StoryboardTriggerMode
    else if (k === 'tags') out.tags = parseTagList(v)
    else if (k === 'order') {
      const n = Number(v)
      if (Number.isFinite(n)) out.order = n
    }
  }
  return out
}

export const storyRecipeRegistry = new ExtensionRegistry<StoryRecipeDef>('storyRecipes')

export function registerStoryRecipe(def: StoryRecipeDef, owner?: string): () => void {
  return storyRecipeRegistry.register(def, owner)
}

declareRecipeFiles({ kind: 'storyRecipes', suffix: '.storyrecipe', what: 'Story recipe', registry: storyRecipeRegistry, read: (code, id) => new TextStoryRecipeDef(code, id) })
