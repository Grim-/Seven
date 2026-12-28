import { useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import type { Catalog, GameEntity } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'
import { ExtensionRegistry } from '@shared/extensions/registry'
import { keySpec, registerKeybinds, unregisterKeybinds, type KeybindSpec } from '../../../store/keybinds'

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
  /** The default key (a letter) that opens it; rebindable as the keybind `gameScreenKey(id)`. */
  key: string
  /** The default key that opens it full screen and puts it back; rebindable as the keybind `gameScreenFullKey(id)`. */
  fullScreenKey?: KeybindSpec
  order: number
  /** Tailored default floating panel dimensions (content-matched, never oversized). */
  defaultSize: { w: number; h: number }
  /** Conditional visibility predicate — screen only appears for characters where this returns true. */
  when?: (entity: GameEntity, catalog: Catalog) => boolean
  /** Optional live badge count/text (e.g., pending class awakenings). */
  badge?: (entity: GameEntity, catalog: Catalog) => number | string | null
  Screen: ComponentType<ScreenProps>
}

/** Every Play window, each from its own file in `defs/` or from a Module. */
export const gameScreenRegistry = new ExtensionRegistry<GameScreen>('play window')

/** Adds a Play window and its keys; the returned function takes both back. */
export function registerGameScreen(screen: GameScreen, ownerId: string | null = null): () => void {
  const drop = gameScreenRegistry.register(screen, ownerId)
  registerKeybinds([
    { id: gameScreenKey(screen.id), group: 'play', label: screen.label, hint: `Open or close ${screen.label} in Play.`, defaultSpec: keySpec(screen.key.toUpperCase()) },
    ...(screen.fullScreenKey
      ? [{ id: gameScreenFullKey(screen.id), group: 'play', label: `${screen.label} full screen`, hint: `Open ${screen.label} full screen in Play, or put it back.`, defaultSpec: screen.fullScreenKey }]
      : [])
  ])
  return () => {
    drop()
    unregisterKeybinds([gameScreenKey(screen.id), gameScreenFullKey(screen.id)])
  }
}

/** Takes back every Play window `ownerId` added, and their keys. */
export function unregisterGameScreensOf(ownerId: string): void {
  const ids = gameScreenRegistry.list().filter((s) => gameScreenRegistry.ownerOf(s.id) === ownerId).map((s) => s.id)
  unregisterKeybinds(ids.flatMap((id) => [gameScreenKey(id), gameScreenFullKey(id)]))
  gameScreenRegistry.unregisterByOwner(ownerId)
}

export function gameScreens(entity?: GameEntity | null, catalog?: Catalog | null): GameScreen[] {
  const all = [...gameScreenRegistry.list()]
  if (!entity || !catalog) return all
  return all.filter((s) => (s.when ? s.when(entity, catalog) : true))
}

/** The Play windows open to a character, kept current as Modules add and take back windows. */
export function useGameScreens(entity?: GameEntity | null, catalog?: Catalog | null): GameScreen[] {
  const all = useSyncExternalStore((fn) => gameScreenRegistry.subscribe(fn), () => gameScreenRegistry.list())
  return useMemo(() => (entity && catalog ? all.filter((s) => (s.when ? s.when(entity, catalog) : true)) : [...all]), [all, entity, catalog])
}

export function gameScreen(id: string): GameScreen | null {
  return gameScreenRegistry.get(id) ?? null
}

/** The keybind id of the key that opens a game screen. */
export function gameScreenKey(id: string): string {
  return `play.screen.${id}`
}

/** The keybind id of the key that opens a game screen full screen and puts it back. */
export function gameScreenFullKey(id: string): string {
  return `play.screen.${id}.full`
}
