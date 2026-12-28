import { useEscapeLayer } from '../../../lib/escape'
import { Button } from '../../ui'
import { CellLossesChip } from './cellTools'
import type { MapChangeReview } from './useMapChangeReview'

/** A proposed change's controls: what it is, the cells it replaces, what goes with them, Apply (Enter) and Drop (Escape). */
export function MapChangeReviewBar({ review, lossNote }: { review: MapChangeReview; lossNote: string }) {
  const { proposed, losses } = review
  useEscapeLayer(Boolean(proposed), review.drop)
  if (!proposed) return null
  return (
    <>
      <span className="truncate font-data text-[11px] font-semibold text-accent">{proposed.label}</span>
      <span className="font-data text-[11px] text-dim">
        {proposed.cells.removed.length} → {proposed.cells.made.length} cells
      </span>
      <CellLossesChip losses={losses} note={lossNote} />
      <Button size="sm" variant="primary" disabled={losses === null} onClick={review.apply} title="Put it on the map (Enter)">
        Apply
      </Button>
      <Button size="sm" variant="ghost" onClick={review.drop} title="Drop it (Escape)">
        Drop
      </Button>
    </>
  )
}
