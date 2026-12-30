import type { ReactNode } from 'react'
import type { GraphProperty } from '@shared/graphTypes'
import type { MenuItem } from '../ui'

/** One recipe a studio can start something new from. */
export interface StudioRecipe {
  id: string
  name: string
  description?: string
  category?: string
  tags: readonly string[]
  /** Its graph's properties; the card lists the exposed ones. */
  properties?: readonly GraphProperty[]
  badge?: string
  thumb?: (live: boolean) => ReactNode
  icon?: ReactNode
}

/** A way to start something new that is not a recipe (blank grid, artwork). */
export interface StudioStart {
  id: string
  name: string
  description: string
  icon: ReactNode
  badge?: string
  create: () => Promise<unknown> | void
}

/** What a New picker shows and does for one studio; built by `StudioNewSource.useEntries`. */
export interface StudioNewEntries {
  starts: StudioStart[]
  recipes: StudioRecipe[]
  options?: ReactNode
  /** What picking a recipe does, in its menu; "Create" when not given. */
  pickLabel?: string
  create: (recipeId: string) => Promise<unknown> | void
  recipeMenu?: (recipe: StudioRecipe) => MenuItem[]
}

/** A studio's New action. `useEntries` is a hook, called inside the picker and the landing page. */
export interface StudioNewSource {
  id: string
  label: string
  icon: ReactNode
  useEntries: () => StudioNewEntries
}

/** One saved thing on a studio's landing page. */
export interface StudioItem {
  id: string
  name: string
  description?: string
  tags: readonly string[]
  /** Its graph's properties; the card lists the exposed ones. */
  properties?: readonly GraphProperty[]
  facts?: ReactNode
  thumb?: (live: boolean) => ReactNode
  icon?: ReactNode
}

/** Card actions a studio adds to the standard Open / Rename / Edit tags / Duplicate / Delete. */
export interface StudioItemActions {
  menu: MenuItem[]
  quick?: MenuItem[]
}
