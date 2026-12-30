import { useMemo } from 'react'
import type { EditableBoardKind } from '@shared/boards/boardIdentity'
import type { StoryboardPresentation } from '@shared/game/storyboards'
import type { GraphProperty } from '@shared/graphTypes'
import { storyRecipeRegistry, type StoryRecipeDef } from '@shared/extensions/storyboards/recipes'
import { logicRecipeRegistry, type LogicRecipeDef } from '@shared/extensions/logicBoards/recipes'
import '@shared/game/storyboards/recipes'
import '@shared/game/logicBoards/recipes'
import { useExtensions } from '../../../lib/useExtensions'

export interface BoardRecipeItem {
  id: string
  boardKind: EditableBoardKind
  label: string
  hint: string
  presentation: StoryboardPresentation
  category?: string
  tags: readonly string[]
  properties?: readonly GraphProperty[]
  order: number
}

function toStoryItem(def: StoryRecipeDef): BoardRecipeItem {
  return {
    id: def.id,
    boardKind: 'storyboard',
    label: def.name,
    hint: def.description ?? '',
    presentation: def.presentation ?? 'stage',
    tags: def.tags,
    order: def.order ?? 50
  }
}

function toLogicItem(def: LogicRecipeDef): BoardRecipeItem {
  return {
    id: def.id,
    boardKind: 'logic',
    label: def.name,
    hint: def.description ?? '',
    presentation: 'inline',
    category: def.category,
    tags: def.tags,
    properties: def.properties(),
    order: def.order ?? 50
  }
}

const byOrder = (a: BoardRecipeItem, b: BoardRecipeItem) => a.order - b.order || a.label.localeCompare(b.label)

/** Live list of registered `.storyrecipe` presets (built-ins + Modules + `<SEVEN_HOME>/extensions/`). */
export function useStoryRecipes(opts?: { includeWorldOpening?: boolean }): BoardRecipeItem[] {
  const defs = useExtensions(storyRecipeRegistry)
  const includeWorldOpening = Boolean(opts?.includeWorldOpening)
  return useMemo(
    () =>
      defs
        .filter((d) => includeWorldOpening || d.id !== 'world_opening')
        .map(toStoryItem)
        .sort(byOrder),
    [defs, includeWorldOpening]
  )
}

/** Live list of registered `.logicrecipe` presets (built-ins + Modules + `<SEVEN_HOME>/extensions/`). */
export function useLogicRecipes(): BoardRecipeItem[] {
  const defs = useExtensions(logicRecipeRegistry)
  return useMemo(() => defs.map(toLogicItem).sort(byOrder), [defs])
}

export const PRESENTATION_LABEL: Record<StoryboardPresentation, string> = {
  stage: 'Full Stage',
  inline: 'Inline Card'
}
