import { useMemo } from 'react'
import { Cpu, Film } from 'lucide-react'
import { BOARD_KINDS, type EditableBoardKind } from '@shared/boards/boardIdentity'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import type { Storyboard } from '@shared/game/storyboards'
import { leaveKey } from '../../store/unsaved'
import { BoardIcon } from '../boards/BoardBadge'
import { BoardPreview } from '../boards/BoardPreview'
import type { StudioNewEntries, StudioNewSource } from '../studio/studioTypes'
import { BOARD_DRAFT_WORK, closeBoardDraft, openBoardDraft } from './boardDraft'
import { PRESENTATION_LABEL, useLogicRecipes, useStoryRecipes, type BoardRecipeItem } from './storyboardEditor/starterMeta'

export interface BoardNewOptions {
  /** Shows the kind's landing page, where the recipe picked is open unsaved. */
  show: () => void
}

/** Runs `then` with no draft open, asking first when the one there has unsaved changes. */
export const leaveBoardDraft = (then?: () => void): void =>
  leaveKey(BOARD_DRAFT_WORK, () => {
    closeBoardDraft()
    then?.()
  })

type BuildRecipe = (id: string) => Storyboard | undefined

function RecipeBoardPreview({ id, build }: { id: string; build: BuildRecipe }) {
  const board = useMemo(() => build(id), [id, build])
  return board ? <BoardPreview board={board} /> : null
}

const buildStory: BuildRecipe = (id) => storyRecipeRegistry.get(id)?.build('', `preview_${id}`)
const buildLogic: BuildRecipe = (id) => logicRecipeRegistry.get(id)?.build('', `preview_${id}`)

function useBoardEntries(kind: EditableBoardKind, recipes: BoardRecipeItem[], build: BuildRecipe, opts: BoardNewOptions): StudioNewEntries {
  const cards = useMemo(
    () =>
      recipes.map((r) => ({
        id: r.id,
        name: r.label,
        description: r.hint,
        category: r.category,
        tags: r.tags,
        properties: r.properties,
        icon: <BoardIcon kind={kind} />,
        thumb: () => <RecipeBoardPreview id={r.id} build={build} />,
        badge: kind === 'logic' ? undefined : PRESENTATION_LABEL[r.presentation]
      })),
    [recipes, kind, build]
  )
  return {
    starts: [],
    recipes: cards,
    pickLabel: 'Open',
    create: (id) => {
      const recipe = recipes.find((r) => r.id === id)
      const board = build(id)
      if (!recipe || !board) return
      leaveBoardDraft(() => {
        openBoardDraft(kind, { ...board, boardKind: kind, presentation: recipe.presentation, targetWorldMode: 'running' })
        opts.show()
      })
    }
  }
}

export function storyNewSource(opts: BoardNewOptions): StudioNewSource {
  return {
    id: 'storyboard',
    label: BOARD_KINDS.storyboard.plural,
    icon: <Film className="h-4.5 w-4.5" />,
    useEntries: () => useBoardEntries('storyboard', useStoryRecipes(), buildStory, opts)
  }
}

export function logicNewSource(opts: BoardNewOptions): StudioNewSource {
  return {
    id: 'logic',
    label: BOARD_KINDS.logic.plural,
    icon: <Cpu className="h-4.5 w-4.5" />,
    useEntries: () => useBoardEntries('logic', useLogicRecipes(), buildLogic, opts)
  }
}

/** Storyboards and Logic Boards, in that order: the New picker for the `storyboard` kind. */
export function boardNewSources(opts: BoardNewOptions): StudioNewSource[] {
  return [storyNewSource(opts), logicNewSource(opts)]
}
