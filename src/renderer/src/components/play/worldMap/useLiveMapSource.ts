import { useMemo } from 'react'
import type { PlaceVisitor } from '@shared/maps'
import { useGameState } from '../state/gameStateStore'
import type { WorldMapSource } from './WorldMapSource'

/** The world map of the game in play, for `visitor`: their own token is the one on the stage. */
export function useLiveMapSource(visitor: PlaceVisitor, placed: { map: string; id: string } | null = null): WorldMapSource {
  const world = useGameState((s) => s.world) ?? ''
  const tokens = useGameState((s) => s.tokens)
  const me = tokens.find((t) => t.visitor.sheet === visitor.sheet) ?? null
  const placedMap = placed?.map ?? ''
  const placedId = placed?.id ?? ''
  return useMemo(
    () => ({ world, reader: visitor.sheet, save: null, me, placed: placedMap && placedId ? { map: placedMap, id: placedId } : null }),
    [world, visitor.sheet, me, placedMap, placedId]
  )
}
