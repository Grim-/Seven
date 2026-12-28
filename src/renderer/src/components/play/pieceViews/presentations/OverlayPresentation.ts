import type { OpenedPieceView, RegisteredPieceView } from '../registry'
import { registerViewPresentation, ViewPresentation } from '../ViewPresentation'

class OverlayPresentation extends ViewPresentation {
  readonly id = 'overlay'

  canPresent(entry: RegisteredPieceView): boolean {
    return typeof entry.open === 'function'
  }

  present(opened: OpenedPieceView, entry: RegisteredPieceView): void {
    entry.open?.(opened)
  }
}

registerViewPresentation(new OverlayPresentation(), 'builtin')
