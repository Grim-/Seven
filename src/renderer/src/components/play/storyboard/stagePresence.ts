import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { StageSlotActor } from '@shared/game/storyboards'

/** How long a character takes to step on or off the stage. */
export const STAGE_PRESENCE_MS = 380

/** Animation for a character who has just stepped on (or moved to) their slot. */
export const STAGE_ENTER_STYLE: CSSProperties = { animation: `stage-enter ${STAGE_PRESENCE_MS}ms ease-out` }

/** Animation for a character stepping off; holds the last frame until they are removed. */
export const STAGE_EXIT_STYLE: CSSProperties = { animation: `stage-exit ${STAGE_PRESENCE_MS}ms ease-in forwards`, pointerEvents: 'none' }

/**
 * Characters who just left the stage, kept for `STAGE_PRESENCE_MS` so they can be drawn walking off
 * (with `STAGE_EXIT_STYLE`) instead of vanishing. Anyone who comes back is dropped from the list at once.
 */
export function useLeavingActors(occupied: readonly StageSlotActor[]): StageSlotActor[] {
  const keys = occupied.map((a) => a.actorKey).join('|')
  const current = useRef(occupied)
  current.current = occupied
  const last = useRef<readonly StageSlotActor[]>(occupied)
  const timers = useRef<number[]>([])
  const [leaving, setLeaving] = useState<StageSlotActor[]>([])

  useEffect(() => {
    const occupiedNow = current.current
    const now = new Set(occupiedNow.map((a) => a.actorKey))
    const gone = last.current.filter((a) => !now.has(a.actorKey))
    last.current = occupiedNow
    setLeaving((cur) => {
      const kept = cur.filter((a) => !now.has(a.actorKey) && !gone.some((g) => g.actorKey === a.actorKey))
      return kept.length === cur.length && !gone.length ? cur : [...kept, ...gone]
    })
    if (!gone.length) return
    const goneKeys = new Set(gone.map((g) => g.actorKey))
    timers.current.push(
      window.setTimeout(() => setLeaving((cur) => cur.filter((a) => !goneKeys.has(a.actorKey))), STAGE_PRESENCE_MS)
    )
  }, [keys])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  return leaving
}
