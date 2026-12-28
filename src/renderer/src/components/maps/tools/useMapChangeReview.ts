import { useEffect, useRef, useState } from 'react'
import type { CellChange } from '@shared/game/cellEdits'
import type { CellLoss } from '@shared/game/cellLosses'
import type { HeldMap } from '@shared/mapLayers'
import { failed } from '../../../lib/notify'

/**
 * A change already made in the store (a graph applied a batch of chunks at a time), waiting to be kept: the cells it
 * replaced, the map as it was (`before`, read a chunk at a time, the replaced cells drawn from it), `put` to keep it as
 * one undo step and `leave` to take it back.
 */
export interface ProposedMapChange {
  label: string
  cells: CellChange
  before: HeldMap
  put(): void
  leave(): Promise<void>
  /** Lets go of what takes it back (the editor closed with it on the map: it stays). */
  forget(): void
}

/** A change shown on the map before it is kept (a generator's result, a stamp), with what goes with the cells it replaces; Apply keeps it, Drop takes it back. */
export function useMapChangeReview(lossesOf: (removed: string[]) => Promise<CellLoss[]>) {
  const [proposed, setProposed] = useState<ProposedMapChange | null>(null)
  const [losses, setLosses] = useState<{ of: ProposedMapChange; list: CellLoss[] } | null>(null)
  useEffect(() => {
    if (!proposed) return
    let current = true
    lossesOf(proposed.cells.removed).then((list) => {
      if (current) setLosses({ of: proposed, list })
    }, failed('Could not check what goes with the old cells'))
    return () => {
      current = false
    }
  }, [proposed])
  const shownLosses = proposed && losses?.of === proposed ? losses.list : null
  const state = useRef({ proposed, shownLosses })
  state.current = { proposed, shownLosses }
  useEffect(() => () => state.current.proposed?.forget(), [])

  /** Takes back the change shown, if any, and waits until it is. */
  const leave = async () => {
    const change = state.current.proposed
    if (!change) return
    state.current = { proposed: null, shownLosses: null }
    setProposed(null)
    await change.leave()
  }

  return {
    proposed,
    losses: shownLosses,
    /** Shows a change made in the store until it is kept or dropped (take back any shown before making it: `leave`). */
    propose: setProposed,
    leave,
    apply: () => {
      const { proposed: change, shownLosses: known } = state.current
      if (!change || known === null) return
      change.put()
      setProposed(null)
    },
    drop: () => {
      const label = state.current.proposed?.label
      leave().catch(failed(`Could not take back ${label}`))
    }
  }
}

export type MapChangeReview = ReturnType<typeof useMapChangeReview>
