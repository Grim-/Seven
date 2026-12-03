import type { ComponentType, ReactNode } from 'react'
import type { Catalog, GameEntity } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'

export type GameAct = (change: (entity: GameEntity) => true | string) => void

export interface ScreenProps {
  entity: GameEntity
  catalog: Catalog
  visitor: PlaceVisitor
  act: GameAct
  onClose?: () => void
  onAim?: (aim: { uid: string; label: string } | null) => void
}

export interface GameScreen {
  id: string
  label: string
  icon: ReactNode
  key: string
  order: number
  /** Tailored default floating panel dimensions (content-matched, never oversized). */
  defaultSize?: { w: number; h: number }
  /** Conditional visibility predicate — screen only appears for characters where this returns true. */
  when?: (entity: GameEntity, catalog: Catalog) => boolean
  /** Optional live badge count/text (e.g., pending class awakenings). */
  badge?: (entity: GameEntity, catalog: Catalog) => number | string | null
  Screen: ComponentType<ScreenProps>
}

const screens = new Map<string, GameScreen>()

export function registerGameScreen(screen: GameScreen): void {
  screens.set(screen.id, screen)
}

export function gameScreens(entity?: GameEntity | null, catalog?: Catalog | null): GameScreen[] {
  const all = [...screens.values()].sort((a, b) => a.order - b.order)
  if (!entity || !catalog) return all
  return all.filter((s) => (s.when ? s.when(entity, catalog) : true))
}

export function gameScreen(id: string): GameScreen | null {
  return screens.get(id) ?? null
}
