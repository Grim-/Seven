import { Sparkles, type LucideIcon } from 'lucide-react'
import type { PieceView } from '@shared/game/views'
import { toast } from '../../../store/toasts'
import { pieceViewRegistry, type OpenedPieceView, type PieceViewWhere } from './registry'
import { viewPresentationRegistry } from './ViewPresentation'

/** Icon for a `PieceView` from Play's view registry, falling back cleanly when unregistered. */
export function pieceViewIcon(view: PieceView): LucideIcon {
  return pieceViewRegistry.get(view.kind)?.icon ?? Sparkles
}

/**
 * Single entry point for opening any diegetic `PieceView` (from a piece or from a Map Object / `GameEntity` itself).
 * Checks the view's conditions, resolves its registered handler and presentation, and never renders blank.
 */
export function openPieceView(view: PieceView, where: PieceViewWhere, requestedPresentation?: string): void {
  const hostName = where.kind === 'object' ? where.object.name : where.name
  const hostImage = where.kind === 'object' ? (where.object.image || null) : (where.image ?? null)
  const allowed = view.check()
  if (allowed !== true) {
    toast.info(hostName, allowed)
    return
  }
  const entry = pieceViewRegistry.get(view.kind)
  if (!entry) {
    toast.info(hostName, `The "${view.kind}" view is not available on this surface.`)
    return
  }
  const candidates = requestedPresentation && view.presentations.includes(requestedPresentation)
    ? [requestedPresentation, ...view.presentations.filter((p) => p !== requestedPresentation)]
    : [...view.presentations]
  const presentation = candidates
    .map((id) => viewPresentationRegistry.get(id))
    .find((p) => Boolean(p && p.canPresent(entry)))
  if (!presentation) {
    toast.info(hostName, `The "${view.kind}" view cannot be presented here.`)
    return
  }
  const opened: OpenedPieceView = { view, where, hostName, hostImage }
  presentation.present(opened, entry)
}
